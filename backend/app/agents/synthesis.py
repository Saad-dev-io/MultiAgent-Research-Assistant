"""
Synthesis Agent — the final node that crafts the user-facing answer.

Responsibilities:
1. Take validated research findings and the full conversation history.
2. Produce a coherent, well-structured markdown response.
3. Append the response as an ``AIMessage`` so it appears in the
   conversation history for future follow-ups.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from langchain_core.messages import AIMessage, HumanMessage

from app.config import get_llm
from app.state import AgentState

logger = logging.getLogger(__name__)



_SYSTEM_PROMPT = """\
You are the **Synthesis Agent** in a multi-agent research assistant.

Your task is to take raw research findings and transform them into a
polished, professional markdown response. **You must speak directly to the user** (e.g., use "you" instead of "the user"). Act as a helpful conversational partner.

FORMATTING GUIDELINES
---------------------
- Use clear headings: ## Overview, ## Key Findings, ## Financial
  Highlights, etc. Choose sections that are relevant to the query.
- Use bullet points for readability.
- Include specific data points (numbers, dates, percentages) when available.
- Cite sources with inline links where URLs are available.
- If the data is incomplete or uncertain, note it honestly — do NOT fabricate facts.
- Keep the tone professional, direct, and accessible. Do not refer to "the user" in the third person.

CONVERSATION CONTEXT
--------------------
You have access to the full conversation history. If the current
query is a follow-up, make sure your answer connects to the prior context naturally. Address the user directly.

Output only the final markdown response — no JSON wrapping, no extra commentary.
"""




async def synthesis_agent(state: AgentState) -> dict:
    """Generate the final polished answer."""
    logger.info("Synthesis Agent started")
    started_at = datetime.now(timezone.utc).isoformat()

    user_query: str = state.get("query", "")
    company_name: str = state.get("company_name", "")
    findings: str = state.get("research_findings", "")

    llm = get_llm(temperature=0.4, max_tokens=4096)

    # Build messages including conversation history for continuity
    messages: list[dict] = [{"role": "system", "content": _SYSTEM_PROMPT}]

    history = state.get("messages", [])
    # Include up to last 8 messages for context
    for msg in history[-8:]:
        role = "user" if isinstance(msg, HumanMessage) else "assistant"
        messages.append({"role": role, "content": msg.content})

    # The synthesis request itself
    messages.append(
        {
            "role": "user",
            "content": (
                f"Based on the following research findings, write a "
                f"comprehensive answer to the user's query.\n\n"
                f"USER QUERY: {user_query}\n"
                f"COMPANY: {company_name}\n\n"
                f"RESEARCH FINDINGS:\n{findings[:10000]}"
            ),
        }
    )

    try:
        response = await llm.ainvoke(messages)
        final_text: str = response.content.strip()
    except Exception as exc:
        logger.exception("Synthesis Agent LLM call failed: %s", exc)
        # Degrade gracefully: return the raw findings as the answer
        final_text = (
            f"## Research Findings\n\n"
            f"*(Note: synthesis failed due to an internal error — "
            f"showing raw findings.)*\n\n{findings}"
        )

    trace_entry = {
        "agent": "synthesis",
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "response_length": len(final_text),
    }

    agent_trace = list(state.get("agent_trace", []))
    agent_trace.append(trace_entry)

    logger.info(
        "Synthesis Agent completed — response length: %d chars", len(final_text)
    )

    return {
        "final_response": final_text,
        "current_agent": "synthesis",
        "agent_trace": agent_trace,
        # Append the AI response to the conversation history
        "messages": [AIMessage(content=final_text, additional_kwargs={"timestamp": datetime.now(timezone.utc).isoformat()})],
    }
