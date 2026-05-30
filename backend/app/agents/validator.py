"""
Validator Agent — quality gate between Research and Synthesis.

Responsibilities:
1. Evaluate the research findings against the user's original question.
2. Decide whether the findings are *sufficient* or *insufficient*.
3. Increment the ``validation_attempts`` counter so the graph can
   enforce a maximum retry limit (3 attempts).
"""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timezone

from app.config import get_llm
from app.state import AgentState

logger = logging.getLogger(__name__)



_SYSTEM_PROMPT = """\
You are the **Validator Agent** in a multi-agent research assistant.

You receive the user's original question and the research findings
produced so far.  Your job is to decide whether the findings are
**sufficient** to generate a high-quality, comprehensive answer.

EVALUATION CRITERIA
-------------------
1. **Relevance** — Do the findings directly address the user's question?
2. **Completeness** — Are there obvious gaps (e.g. missing financials,
   no recent news, no competitive context)?
3. **Accuracy signals** — Are there cited sources?  Do the facts look
   consistent?
4. **Depth** — Is the information detailed enough for a professional
   research response?

OUTPUT FORMAT — you **must** reply with valid JSON only:
{
  "validation_result": "sufficient" | "insufficient",
  "reasoning": "<brief explanation of your decision>"
}
"""




async def validator_agent(state: AgentState) -> dict:
    """Evaluate research quality and decide if another round is needed."""
    logger.info("Validator Agent started")
    started_at = datetime.now(timezone.utc).isoformat()

    user_query: str = state.get("query", "")
    company_name: str = state.get("company_name", "")
    findings: str = state.get("research_findings", "")
    confidence: float = state.get("confidence_score", 0.0)
    attempts: int = state.get("validation_attempts", 0) + 1

    llm = get_llm(temperature=0.1)

    eval_messages = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                f"USER QUERY: {user_query}\n"
                f"COMPANY: {company_name}\n"
                f"CONFIDENCE SCORE FROM RESEARCHER: {confidence}/10\n"
                f"VALIDATION ATTEMPT: {attempts}/3\n\n"
                f"RESEARCH FINDINGS:\n{findings[:8000]}"
            ),
        },
    ]

    try:
        response = await llm.ainvoke(eval_messages)
        parsed = _parse_json(response.content.strip())
    except Exception as exc:
        logger.exception("Validator Agent LLM call failed: %s", exc)
        # On LLM failure, be lenient and pass the data through
        parsed = {
            "validation_result": "sufficient",
            "reasoning": f"Validation LLM error ({exc}); passing through.",
        }

    result: str = parsed.get("validation_result", "sufficient")
    reasoning: str = parsed.get("reasoning", "")

    trace_entry = {
        "agent": "validator",
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "validation_result": result,
        "reasoning": reasoning,
        "attempt": attempts,
    }

    agent_trace = list(state.get("agent_trace", []))
    agent_trace.append(trace_entry)

    logger.info(
        "Validator Agent: result=%s, attempt=%d, reason=%s",
        result,
        attempts,
        reasoning[:120],
    )

    return {
        "validation_result": result,
        "validation_attempts": attempts,
        "current_agent": "validator",
        "agent_trace": agent_trace,
    }




def _parse_json(text: str) -> dict:
    """Extract a JSON object from potentially messy LLM output."""
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    cleaned = re.sub(r"```(?:json)?\s*", "", text).replace("```", "").strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            pass

    logger.warning("Validator Agent: JSON parse failed: %s", text[:200])
    return {}
