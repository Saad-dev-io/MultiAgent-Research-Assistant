"""
Clarity Agent — the first node in the research graph.

Responsibilities:
1. Analyse whether the user's query is clear and specific enough to act on.
2. Extract the company name when one is mentioned.
3. If the query is too vague, trigger a ``langgraph.types.interrupt``
   so the graph pauses and the user is prompted for clarification.
"""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timezone

from langchain_core.messages import HumanMessage
from langgraph.types import interrupt

from app.config import get_llm
from app.state import AgentState

logger = logging.getLogger(__name__)



_SYSTEM_PROMPT = """\
You are the **Clarity Agent** in a multi-agent research assistant.

Your job is to evaluate the user's query and decide whether it contains
enough information to proceed with company research.

INPUT
-----
- The user's latest message and optionally prior conversation history.

RULES
-----
1. If a **company name** is clearly identifiable and the user's intent is
   understandable, set clarity_status to "clear".
2. If the query is vague, missing a company name, or ambiguous, set
   clarity_status to "needs_clarification" and write a concise, friendly
   clarification question.
3. When the conversation already has prior context that makes the new
   message clear (e.g. a follow-up like "what about their revenue?"),
   treat it as "clear" and reuse the previously-identified company name
   from the conversation history.

OUTPUT FORMAT — you **must** reply with valid JSON only:
{
  "clarity_status": "clear" | "needs_clarification",
  "company_name": "<extracted company name or empty string>",
  "clarification_question": "<question for the user or empty string>"
}
"""




async def clarity_agent(state: AgentState) -> dict:
    """Evaluate query clarity and extract company name."""
    logger.info("Clarity Agent started")
    started_at = datetime.now(timezone.utc).isoformat()

    llm = get_llm(temperature=0.1)

    # Build the conversation context for the LLM
    messages = [{"role": "system", "content": _SYSTEM_PROMPT}]
    # Include recent conversation history (last 10 messages) for context
    history: list = state.get("messages", [])
    for msg in history[-10:]:
        role = "user" if isinstance(msg, HumanMessage) else "assistant"
        messages.append({"role": role, "content": msg.content})

    try:
        response = await llm.ainvoke(messages)
        raw_text: str = response.content.strip()
        parsed = _parse_json(raw_text)
    except Exception as exc:
        logger.exception("Clarity Agent LLM call failed: %s", exc)
        # Default to "clear" so the pipeline doesn't stall on LLM errors
        parsed = {
            "clarity_status": "clear",
            "company_name": "",
            "clarification_question": "",
        }

    clarity_status: str = parsed.get("clarity_status", "clear")
    company_name: str = parsed.get("company_name", "")
    clarification_question: str = parsed.get("clarification_question", "")

    # Build the trace entry
    trace_entry = {
        "agent": "clarity",
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "clarity_status": clarity_status,
        "company_name": company_name,
    }

    agent_trace = list(state.get("agent_trace", []))
    agent_trace.append(trace_entry)

    # Interrupt if clarification is needed
    if clarity_status == "needs_clarification":
        logger.info("Clarity Agent requesting clarification: %s", clarification_question)
        # Persist the partial state update BEFORE interrupting so the
        # checkpoint captures what we know so far.
        partial_update = {
            "clarity_status": clarity_status,
            "company_name": company_name,
            "clarification_question": clarification_question,
            "current_agent": "clarity",
            "agent_trace": agent_trace,
        }
        # interrupt() pauses the graph and sends the value to the client.
        # When the user resumes, execution continues *after* this call.
        user_answer = interrupt(clarification_question)

        # Execution resumes here after the user responds
        # The user's clarification is returned by interrupt().
        logger.info("Clarity Agent resumed with clarification: %s", user_answer)

        # Re-evaluate with the new information
        resumed_trace = {
            "agent": "clarity",
            "started_at": datetime.now(timezone.utc).isoformat(),
            "finished_at": datetime.now(timezone.utc).isoformat(),
            "action": "resumed_after_clarification",
            "user_clarification": user_answer.content if isinstance(user_answer, HumanMessage) else str(user_answer),
        }
        agent_trace.append(resumed_trace)

        # Use the clarification to re-run clarity check
        resumed_messages = messages + [
            {"role": "assistant", "content": raw_text},
            {"role": "user", "content": user_answer.content if isinstance(user_answer, HumanMessage) else str(user_answer)},
        ]
        try:
            resumed_response = await llm.ainvoke(resumed_messages)
            resumed_parsed = _parse_json(resumed_response.content.strip())
            company_name = resumed_parsed.get("company_name", company_name) or company_name
            clarity_status = "clear"  # After clarification, proceed
        except Exception:
            clarity_status = "clear"  # Proceed anyway

        return {
            "clarity_status": "clear",
            "company_name": company_name,
            "clarification_question": "",
            "current_agent": "clarity",
            "agent_trace": agent_trace,
            "query": user_answer.content if isinstance(user_answer, HumanMessage) else str(user_answer),
            "messages": [user_answer] if isinstance(user_answer, HumanMessage) else [HumanMessage(content=str(user_answer), additional_kwargs={"timestamp": datetime.now(timezone.utc).isoformat()})],
        }

    logger.info(
        "Clarity Agent: query is clear. Company=%s", company_name or "(none)"
    )
    return {
        "clarity_status": clarity_status,
        "company_name": company_name,
        "clarification_question": "",
        "current_agent": "clarity",
        "agent_trace": agent_trace,
    }




def _parse_json(text: str) -> dict:
    """Extract a JSON object from potentially messy LLM output."""
    # Attempt 1: direct parse
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Attempt 2: strip markdown code fences
    cleaned = re.sub(r"```(?:json)?\s*", "", text)
    cleaned = cleaned.replace("```", "").strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Attempt 3: regex for the first { … } block
    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            pass

    logger.warning("Failed to parse JSON from LLM output: %s", text[:200])
    return {}
