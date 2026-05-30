"""
Pydantic request / response models for the REST API layer.

These models enforce strict validation on incoming requests and provide
clean, typed shapes for outgoing JSON responses.
"""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    """Payload for starting a new research conversation turn.

    Attributes
    ----------
    message:
        The user's natural-language query.
    thread_id:
        Optional existing thread ID to continue a conversation.
        When omitted the server generates a new UUID-v4 thread.
    """

    message: str = Field(
        ...,
        min_length=1,
        description="The user's research query or follow-up message.",
    )
    thread_id: Optional[str] = Field(
        default=None,
        description="Existing thread ID; omit to start a new conversation.",
    )


class ResumeRequest(BaseModel):
    """Payload for resuming an interrupted graph (e.g. after a clarification).

    Attributes
    ----------
    thread_id:
        The thread that was interrupted.
    clarification:
        The user's answer to the clarification question.
    """

    thread_id: str = Field(
        ...,
        description="Thread ID of the interrupted conversation.",
    )
    clarification: str = Field(
        ...,
        min_length=1,
        description="The user's clarification response.",
    )


# ---------------------------------------------------------------------------
# Response / informational models
# ---------------------------------------------------------------------------

class ConversationInfo(BaseModel):
    """Lightweight metadata about a stored conversation.

    Attributes
    ----------
    thread_id:
        Unique conversation identifier.
    title:
        Short title derived from the first user message.
    created_at:
        ISO-8601 timestamp of when the conversation was started.
    last_message:
        Preview of the most recent message in the thread.
    """

    thread_id: str
    title: str
    created_at: str
    last_message: str
