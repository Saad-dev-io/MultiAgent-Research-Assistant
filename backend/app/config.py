"""
Configuration module for the Multi-Agent Research Assistant.

Loads environment variables from a .env file and exposes application-wide
constants and factory functions for the LLM client.
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from langchain_openai import ChatOpenAI


_env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_env_path)


OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
TAVILY_API_KEY: str = os.getenv("TAVILY_API_KEY", "")


MODEL_NAME: str = "google/gemini-2.5-flash"
OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"



def get_llm(
    temperature: float = 0.3,
    max_tokens: int = 4096,
) -> ChatOpenAI:
    """Return a ``ChatOpenAI`` instance pointed at OpenRouter.

    Parameters
    ----------
    temperature:
        Sampling temperature (0 = deterministic, 1 = creative).
    max_tokens:
        Maximum tokens in the completion.

    Returns
    -------
    ChatOpenAI
        A fully-configured LangChain chat model backed by OpenRouter.

    Raises
    ------
    ValueError
        If ``OPENROUTER_API_KEY`` is not set.
    """
    if not OPENROUTER_API_KEY:
        raise ValueError(
            "OPENROUTER_API_KEY is not set. "
            "Please create a .env file in the backend/ directory with your key."
        )

    return ChatOpenAI(
        model=MODEL_NAME,
        openai_api_key=OPENROUTER_API_KEY,
        openai_api_base=OPENROUTER_BASE_URL,
        temperature=temperature,
        max_tokens=max_tokens,
        # OpenRouter-specific headers sent with every request
        default_headers={
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "Multi-Agent Research Assistant",
        },
    )
