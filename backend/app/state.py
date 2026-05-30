"""
LangGraph shared state schema for the multi-agent research pipeline.
"""

from __future__ import annotations

from typing import Annotated, TypedDict

from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages


class AgentState(TypedDict):
    """Shared state that flows through every node in the research graph."""

    messages: Annotated[list[BaseMessage], add_messages]
    query: str
    company_name: str
    clarity_status: str
    clarification_question: str
    research_findings: str
    confidence_score: float
    validation_result: str
    validation_attempts: int
    final_response: str
    current_agent: str
    agent_trace: list
