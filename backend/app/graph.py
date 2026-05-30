"""
LangGraph graph definition for the multi-agent research pipeline.
"""

from __future__ import annotations

import logging

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph

from app.agents.clarity import clarity_agent
from app.agents.research import research_agent
from app.agents.synthesis import synthesis_agent
from app.agents.validator import validator_agent
from app.state import AgentState

logger = logging.getLogger(__name__)


checkpointer = MemorySaver()




def _route_after_clarity(state: AgentState) -> str:
    """Decide the next node after the Clarity Agent.

    If the query was clear (or became clear after an interrupt/resume
    cycle), proceed to research.  Otherwise the interrupt mechanism
    has already paused the graph — this branch should not normally be
    reached with 'needs_clarification' because ``interrupt()`` suspends
    execution before returning from the node.  We keep this guard as
    a safety net.
    """
    if state.get("clarity_status") == "clear":
        return "research_agent"
    # Fallback: the interrupt should have fired, but if somehow we
    # reach here, still try research to avoid a dead end.
    logger.warning(
        "_route_after_clarity: unexpected clarity_status=%s — routing to research",
        state.get("clarity_status"),
    )
    return "research_agent"


def _route_after_research(state: AgentState) -> str:
    """Decide whether to skip validation or send to the Validator.

    A confidence score ≥ 6 is considered good enough to go straight
    to synthesis.
    """
    confidence = state.get("confidence_score", 0.0)
    if confidence >= 6.0:
        logger.info("High confidence (%.1f) — skipping validator", confidence)
        return "synthesis_agent"
    logger.info("Low confidence (%.1f) — sending to validator", confidence)
    return "validator_agent"


def _route_after_validator(state: AgentState) -> str:
    """Decide whether to retry research or proceed to synthesis.

    - If the validator says *sufficient* → synthesis.
    - If attempts ≥ 3 → synthesis (avoid infinite loops).
    - Otherwise → back to research for another round.
    """
    result = state.get("validation_result", "sufficient")
    attempts = state.get("validation_attempts", 0)

    if result == "sufficient":
        return "synthesis_agent"
    if attempts >= 3:
        logger.warning("Max validation attempts reached — forcing synthesis")
        return "synthesis_agent"
    return "research_agent"




def _build_graph() -> StateGraph:
    """Construct (but do not compile) the research pipeline graph."""
    graph = StateGraph(AgentState)

    # Add nodes
    graph.add_node("clarity_agent", clarity_agent)
    graph.add_node("research_agent", research_agent)
    graph.add_node("validator_agent", validator_agent)
    graph.add_node("synthesis_agent", synthesis_agent)

    # Entry point
    graph.set_entry_point("clarity_agent")

    # Edges
    graph.add_conditional_edges(
        "clarity_agent",
        _route_after_clarity,
        {
            "research_agent": "research_agent",
        },
    )

    graph.add_conditional_edges(
        "research_agent",
        _route_after_research,
        {
            "synthesis_agent": "synthesis_agent",
            "validator_agent": "validator_agent",
        },
    )

    graph.add_conditional_edges(
        "validator_agent",
        _route_after_validator,
        {
            "synthesis_agent": "synthesis_agent",
            "research_agent": "research_agent",
        },
    )

    # Synthesis is always the terminal node
    graph.add_edge("synthesis_agent", END)

    return graph




compiled_graph = _build_graph().compile(checkpointer=checkpointer)

logger.info("Research pipeline graph compiled successfully")
