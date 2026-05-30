"""
FastAPI application — REST API and SSE streaming for the research assistant.
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, AsyncGenerator

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.types import Command

from app.graph import checkpointer, compiled_graph
from app.models import ChatRequest, ConversationInfo, ResumeRequest


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
)
logger = logging.getLogger(__name__)


app = FastAPI(
    title="Multi-Agent Research Assistant API",
    version="1.0.0",
    description=(
        "A LangGraph-powered research assistant that orchestrates multiple "
        "AI agents to perform intelligent company research with live web data."
    ),
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Maps thread_id → metadata dict. In production you'd use a database.
_conversation_store: dict[str, dict[str, str]] = {}




def _sse(event: str, data: Any) -> str:
    """Format a single Server-Sent Event frame."""
    payload = json.dumps(data, default=str, ensure_ascii=False)
    return f"event: {event}\ndata: {payload}\n\n"




# Map of LangGraph node names → human-friendly agent labels
_AGENT_LABELS: dict[str, str] = {
    "clarity_agent": "clarity",
    "research_agent": "research",
    "validator_agent": "validator",
    "synthesis_agent": "synthesis",
}


async def _stream_graph_events(
    input_data: dict | None,
    config: dict,
    *,
    resume_value: Any = None,
) -> AsyncGenerator[str, None]:
    """Run the graph and yield SSE events for each node update."""
    try:
        # Decide how to invoke the graph
        if resume_value is not None:
            # Resuming from interrupt
            stream = compiled_graph.astream(
                Command(resume=resume_value),
                config,
                stream_mode="updates",
            )
        else:
            stream = compiled_graph.astream(
                input_data,
                config,
                stream_mode="updates",
            )

        async for chunk in stream:
            # chunk is a dict: {node_name: partial_state_update}
            # or it may contain __interrupt__ for an interrupt event.

            # Check for interrupt
            if "__interrupt__" in chunk:
                interrupts = chunk["__interrupt__"]
                # interrupts is a list/tuple of Interrupt objects
                for intr in interrupts:
                    question = getattr(intr, "value", str(intr))
                    yield _sse("interrupt", {
                        "question": str(question),
                        "thread_id": config["configurable"]["thread_id"],
                    })
                # After an interrupt the stream ends
                yield _sse("done", {})
                return

            # Normal node update
            for node_name, node_output in chunk.items():
                if node_name.startswith("__"):
                    # Internal LangGraph keys (e.g. __end__)
                    continue

                agent_label = _AGENT_LABELS.get(node_name, node_name)

                # Emit agent_start
                yield _sse("agent_start", {
                    "agent": agent_label,
                    "status": "running",
                    "thread_id": config["configurable"]["thread_id"],
                })

                # Emit agent_complete with a summary of what changed
                summary: dict[str, Any] = {"agent": agent_label, "status": "complete"}

                if isinstance(node_output, dict):
                    # Include selected fields in the summary
                    if "clarity_status" in node_output:
                        summary["clarity_status"] = node_output["clarity_status"]
                    if "company_name" in node_output:
                        summary["company_name"] = node_output["company_name"]
                    if "confidence_score" in node_output:
                        summary["confidence_score"] = node_output["confidence_score"]
                    if "validation_result" in node_output:
                        summary["validation_result"] = node_output["validation_result"]
                    if "validation_attempts" in node_output:
                        summary["validation_attempts"] = node_output["validation_attempts"]

                    # If the synthesis agent ran, emit the final message
                    if "final_response" in node_output:
                        yield _sse("agent_complete", summary)
                        yield _sse("message", {
                            "content": node_output["final_response"],
                            "thread_id": config["configurable"]["thread_id"],
                        })
                        continue

                yield _sse("agent_complete", summary)

        # Stream finished normally
        yield _sse("done", {})

    except Exception as exc:
        logger.exception("Graph streaming error: %s", exc)
        yield _sse("error", {"message": str(exc)})
        yield _sse("done", {})




@app.post("/api/chat")
async def chat(request: ChatRequest):
    """Start a new conversation turn or continue an existing thread."""
    thread_id = request.thread_id or str(uuid.uuid4())
    user_message = request.message.strip()

    logger.info("POST /api/chat — thread=%s, msg=%s", thread_id, user_message[:80])

    # Update conversation store
    now_iso = datetime.now(timezone.utc).isoformat()
    if thread_id not in _conversation_store:
        _conversation_store[thread_id] = {
            "title": user_message[:80],
            "created_at": now_iso,
            "last_message": user_message[:120],
        }
    else:
        _conversation_store[thread_id]["last_message"] = user_message[:120]

    # Build the initial state / input for the graph
    input_data: dict[str, Any] = {
        "messages": [HumanMessage(content=user_message, additional_kwargs={"timestamp": now_iso})],
        "query": user_message,
        "company_name": "",
        "clarity_status": "",
        "clarification_question": "",
        "research_findings": "",
        "confidence_score": 0.0,
        "validation_result": "",
        "validation_attempts": 0,
        "final_response": "",
        "current_agent": "",
        "agent_trace": [],
    }

    config = {"configurable": {"thread_id": thread_id}}

    return StreamingResponse(
        _stream_graph_events(input_data, config),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "X-Thread-Id": thread_id,
        },
    )


@app.post("/api/chat/resume")
async def resume_chat(request: ResumeRequest):
    """Resume an interrupted conversation."""
    thread_id = request.thread_id
    clarification = request.clarification.strip()

    logger.info(
        "POST /api/chat/resume — thread=%s, clarification=%s",
        thread_id,
        clarification[:80],
    )

    if thread_id not in _conversation_store:
        # Even if not in our store, the checkpointer might have it.
        _conversation_store[thread_id] = {
            "title": "(resumed)",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "last_message": clarification[:120],
        }
    else:
        _conversation_store[thread_id]["last_message"] = clarification[:120]

    config = {"configurable": {"thread_id": thread_id}}

    return StreamingResponse(
        _stream_graph_events(None, config, resume_value=clarification),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "X-Thread-Id": thread_id,
        },
    )


@app.get("/api/conversations", response_model=list[ConversationInfo])
async def list_conversations():
    """Return lightweight metadata for all stored conversations."""
    conversations: list[ConversationInfo] = []
    for tid, meta in _conversation_store.items():
        conversations.append(
            ConversationInfo(
                thread_id=tid,
                title=meta.get("title", ""),
                created_at=meta.get("created_at", ""),
                last_message=meta.get("last_message", ""),
            )
        )
    # Most recent first
    conversations.sort(key=lambda c: c.created_at, reverse=True)
    return conversations


@app.get("/api/conversations/{thread_id}")
async def get_conversation(thread_id: str):
    """Retrieve the full message history for a given thread.

    Uses the LangGraph checkpointer to pull persisted state.
    """
    config = {"configurable": {"thread_id": thread_id}}

    try:
        state = await compiled_graph.aget_state(config)
    except Exception as exc:
        logger.exception("Failed to fetch state for thread %s: %s", thread_id, exc)
        raise HTTPException(status_code=500, detail=str(exc))

    if state is None or state.values is None:
        raise HTTPException(status_code=404, detail="Conversation not found")

    values: dict = state.values
    messages = values.get("messages", [])

    serialised_messages: list[dict] = []
    for msg in messages:
        serialised_messages.append(
            {
                "role": "user" if isinstance(msg, HumanMessage) else "assistant",
                "content": msg.content,
                "timestamp": msg.additional_kwargs.get("timestamp"),
            }
        )

    return {
        "thread_id": thread_id,
        "messages": serialised_messages,
        "company_name": values.get("company_name", ""),
        "agent_trace": values.get("agent_trace", []),
    }


@app.delete("/api/conversations/{thread_id}")
async def delete_conversation(thread_id: str):
    """Remove a conversation from the in-memory store.

    Note: this does *not* purge the LangGraph checkpointer — the
    state will still exist there until the server restarts (MemorySaver
    is ephemeral).
    """
    if thread_id in _conversation_store:
        del _conversation_store[thread_id]
        return {"status": "deleted", "thread_id": thread_id}
    raise HTTPException(status_code=404, detail="Conversation not found")




@app.get("/health")
async def health():
    """Simple liveness probe."""
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}




if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info",
    )
