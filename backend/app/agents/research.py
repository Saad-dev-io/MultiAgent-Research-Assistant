"""
Research Agent — the heavy-lifter that fetches live data from the web.

Responsibilities:
1. Construct multiple targeted search queries from the user's question,
   the identified company name, and conversation history.
2. Execute each query via the Tavily MCP search tool.
3. Use the LLM to synthesise raw search results into structured findings
   and assign a confidence score (0–10).
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from datetime import datetime, timezone

from langchain_core.messages import HumanMessage

from app.config import get_llm
from app.state import AgentState
from app.tools.tavily_mcp import search_with_tavily

logger = logging.getLogger(__name__)



_SYNTHESIS_PROMPT = """\
You are the **Research Agent** in a multi-agent research assistant.

You have been given RAW search results from multiple web queries about a
company or topic.  Your job is to:

1. **Synthesise** the results into a coherent, well-structured set of
   research findings grouped by theme (e.g. financials, news, strategy).
2. Remove duplicate information.
3. Cite sources where possible (include URLs if present in the data).
4. Assign a **confidence_score** from 0 to 10:
   - 0–3: very little relevant data found
   - 4–6: partial data, some gaps
   - 7–10: comprehensive, high-quality data

OUTPUT FORMAT — you **must** reply with valid JSON only:
{
  "research_findings": "<your synthesised findings in markdown>",
  "confidence_score": <number 0-10>
}
"""



def _build_search_queries(
    user_query: str,
    company_name: str,
    is_retry: bool = False,
) -> list[str]:
    """Generate a list of search queries to cover multiple angles.

    On a retry (after validation failure) we include extra queries to
    fill potential gaps.
    """
    queries: list[str] = []

    base = company_name or user_query

    # Always search the original query verbatim
    queries.append(user_query)

    if company_name:
        queries.append(f"{company_name} latest news {datetime.now().year}")
        queries.append(f"{company_name} financial performance revenue earnings")
        queries.append(f"{company_name} recent developments strategy")

        if is_retry:
            # Deeper queries on retry
            queries.append(f"{company_name} competitors market position")
            queries.append(f"{company_name} CEO leadership management")
            queries.append(f"{company_name} products services overview")
    else:
        # No company name — broader topical search
        queries.append(f"{user_query} latest information {datetime.now().year}")
        if is_retry:
            queries.append(f"{user_query} detailed analysis")

    return queries




async def research_agent(state: AgentState) -> dict:
    """Execute web searches and synthesise findings."""
    logger.info("Research Agent started")
    started_at = datetime.now(timezone.utc).isoformat()

    user_query: str = state.get("query", "")
    company_name: str = state.get("company_name", "")
    is_retry = state.get("validation_attempts", 0) > 0

    # Step 1: build & execute search queries concurrently
    queries = _build_search_queries(user_query, company_name, is_retry=is_retry)
    logger.info("Research Agent running %d search queries", len(queries))

    search_tasks = [search_with_tavily(q) for q in queries]
    raw_results: list[str] = await asyncio.gather(*search_tasks, return_exceptions=True)

    # Combine results, skipping errors
    combined_parts: list[str] = []
    for query, result in zip(queries, raw_results):
        if isinstance(result, Exception):
            logger.warning("Search failed for '%s': %s", query, result)
            combined_parts.append(f"### Query: {query}\n[Search error: {result}]")
        else:
            combined_parts.append(f"### Query: {query}\n{result}")

    combined_text = "\n\n---\n\n".join(combined_parts)

    # Truncate to ~12 000 chars to stay within context window limits
    if len(combined_text) > 12_000:
        combined_text = combined_text[:12_000] + "\n... [results truncated]"

    # Step 2: LLM synthesis
    llm = get_llm(temperature=0.2, max_tokens=4096)
    synthesis_messages = [
        {"role": "system", "content": _SYNTHESIS_PROMPT},
        {
            "role": "user",
            "content": (
                f"USER QUERY: {user_query}\n"
                f"COMPANY: {company_name}\n\n"
                f"RAW SEARCH RESULTS:\n{combined_text}"
            ),
        },
    ]

    try:
        response = await llm.ainvoke(synthesis_messages)
        parsed = _parse_json(response.content.strip())
    except Exception as exc:
        logger.exception("Research Agent synthesis LLM call failed: %s", exc)
        parsed = {
            "research_findings": combined_text,
            "confidence_score": 3.0,
        }

    findings: str = parsed.get("research_findings", combined_text)
    confidence: float = float(parsed.get("confidence_score", 3.0))

    # Clamp confidence score
    confidence = max(0.0, min(10.0, confidence))

    trace_entry = {
        "agent": "research",
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "queries_run": queries,
        "confidence_score": confidence,
        "is_retry": is_retry,
    }

    agent_trace = list(state.get("agent_trace", []))
    agent_trace.append(trace_entry)

    logger.info(
        "Research Agent completed — confidence=%.1f, findings_len=%d",
        confidence,
        len(findings),
    )

    return {
        "research_findings": findings,
        "confidence_score": confidence,
        "current_agent": "research",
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

    logger.warning("Research Agent: JSON parse failed: %s", text[:200])
    return {}
