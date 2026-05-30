"""
Tavily MCP (Model Context Protocol) integration.

Connects to the Tavily search service via an MCP subprocess server
(``npx tavily-mcp@latest``) using ``langchain-mcp-adapters``.

Public API
----------
search_with_tavily(query)
    One-shot convenience function that spins up the MCP session, runs the
    search, and returns the results as a plain string.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

from langchain_mcp_adapters.tools import load_mcp_tools
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from app.config import TAVILY_API_KEY

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# MCP server parameters — Tavily is launched as a local subprocess
# ---------------------------------------------------------------------------

def _get_server_params() -> StdioServerParameters:
    """Build the ``StdioServerParameters`` for the Tavily MCP server.

    The subprocess inherits the current environment with ``TAVILY_API_KEY``
    injected so the MCP server can authenticate with Tavily.
    """
    env = {**os.environ, "TAVILY_API_KEY": TAVILY_API_KEY}

    return StdioServerParameters(
        command="npx",
        args=["tavily-mcp@latest"],
        env=env,
    )


# ---------------------------------------------------------------------------
# Public helper
# ---------------------------------------------------------------------------

async def search_with_tavily(query: str) -> str:
    """Run a single Tavily web search and return results as text.

    This function opens a **fresh** MCP session for each call so that
    there is no long-lived subprocess to manage.  For the volume of
    requests this assistant handles (a handful per conversation) the
    overhead is negligible.

    Parameters
    ----------
    query:
        Natural-language search query to send to Tavily.

    Returns
    -------
    str
        The search results formatted as a string.  On failure an
        error description is returned instead so the caller can
        degrade gracefully.
    """
    if not TAVILY_API_KEY:
        return "[Error] TAVILY_API_KEY is not configured. Cannot perform web search."

    server_params = _get_server_params()

    try:
        # stdio_client is an async context manager that starts the subprocess
        async with stdio_client(server_params) as (read_stream, write_stream):
            async with ClientSession(read_stream, write_stream) as session:
                # Initialise the MCP session (required handshake)
                await session.initialize()

                # Discover tools exposed by the Tavily MCP server
                tools = await load_mcp_tools(session)

                if not tools:
                    logger.warning("Tavily MCP server exposed no tools.")
                    return "[Error] No tools available from Tavily MCP server."

                # The Tavily MCP server typically exposes a tool called
                # "tavily-search" or "tavily_search".  We try the first
                # available tool if the exact name doesn't match.
                search_tool = None
                for tool in tools:
                    tool_name_lower = tool.name.lower().replace("-", "_")
                    if "search" in tool_name_lower:
                        search_tool = tool
                        break

                # Fallback: just use the first tool the server offers
                if search_tool is None:
                    search_tool = tools[0]
                    logger.info(
                        "No explicit 'search' tool found; using first tool: %s",
                        search_tool.name,
                    )

                logger.info(
                    "Invoking Tavily tool '%s' with query: %s",
                    search_tool.name,
                    query[:120],
                )

                # Invoke the tool — ainvoke expects a dict of parameters
                result: Any = await search_tool.ainvoke({"query": query})

                # Normalise the result to a string
                return _format_result(result)

    except FileNotFoundError:
        msg = (
            "[Error] 'npx' command not found. "
            "Please install Node.js and npm to use Tavily MCP."
        )
        logger.error(msg)
        return msg

    except Exception as exc:  # noqa: BLE001 — broad catch is intentional
        msg = f"[Error] Tavily MCP search failed: {exc}"
        logger.exception(msg)
        return msg


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _format_result(result: Any) -> str:
    """Convert an MCP tool result into a readable string.

    The MCP tool may return a plain string, a dict, a list of dicts,
    or a LangChain ``ToolMessage`` — we handle all variants.
    """
    if isinstance(result, str):
        return result

    if isinstance(result, dict):
        return json.dumps(result, indent=2, ensure_ascii=False)

    if isinstance(result, list):
        parts: list[str] = []
        for item in result:
            if isinstance(item, dict):
                parts.append(json.dumps(item, indent=2, ensure_ascii=False))
            else:
                parts.append(str(item))
        return "\n---\n".join(parts)

    # Fallback — could be a LangChain content wrapper
    if hasattr(result, "content"):
        return str(result.content)

    return str(result)
