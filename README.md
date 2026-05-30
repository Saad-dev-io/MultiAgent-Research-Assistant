# Multi-Agent Research Assistant

**📺 [Watch the App Demonstration Video](https://drive.google.com/file/d/1mWYPFgi-hr-CrrGj2GkdHf6Ug1X-q3Qy/view?usp=sharing)**

A production-grade, full-stack multi-agent research assistant powered by **LangGraph** that orchestrates 4 specialized AI agents to research, validate, and synthesize business intelligence about any company.

![Architecture](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square) ![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-FF6B35?style=flat-square) ![React](https://img.shields.io/badge/Frontend-React%20+%20Vite-61DAFB?style=flat-square) ![MCP](https://img.shields.io/badge/Search-Tavily%20MCP-8B5CF6?style=flat-square)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React + Vite)                      │
│  ┌─────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Sidebar │  │ Chat Window  │  │Agent Timeline│  │ Clarification│  │
│  │         │  │              │  │  (Pipeline)  │  │    Modal     │  │
│  └─────────┘  └──────────────┘  └──────────────┘  └──────────────┘  │
│                         ↕ SSE (Server-Sent Events)                   │
├─────────────────────────────────────────────────────────────────────┤
│                       BACKEND (FastAPI + LangGraph)                  │
│                                                                      │
│  START → [Clarity Agent] → [Research Agent] → [Validator] → [Synthesis] → END
│               │ interrupt       ↑    │            │    │                │
│               └→ User ─────────┘    │            │    │                │
│                                     └── < 6 ────→┘    │                │
│                                          confidence    └── loop (max 3)│
│                                                                        │
│  Search Tool: Tavily MCP Server (npx tavily-mcp@latest)               │
│  LLM: google/gemini-2.5-flash via OpenRouter                          │
└────────────────────────────────────────────────────────────────────────┘
```

## Features

### Agent Pipeline
- **Clarity Agent** — Evaluates query precision, extracts company names, triggers human-in-the-loop clarification via LangGraph `interrupt()` when queries are ambiguous
- **Research Agent** — Executes concurrent web searches via Tavily MCP server, synthesizes findings, assigns confidence scores (0–10)
- **Validator Agent** — Quality gate that evaluates research completeness; retries up to 3 times if findings are insufficient
- **Synthesis Agent** — Produces polished markdown reports with structured sections, using full conversation history for follow-up context

### Core Capabilities
- **Multi-Turn Conversation** — Full conversation history preserved across queries; handles follow-ups like "What about their competitors?"
- **Human-in-the-Loop** — LangGraph `interrupt()` + `Command(resume=)` pattern for clarification prompts
- **Real-Time Streaming** — SSE-based streaming shows live agent progress in the UI
- **Agent Pipeline Visualizer** — Animated horizontal timeline showing each agent's status (idle → active → complete)
- **Conditional Routing** — Dynamic graph routing based on confidence scores and validation results

### UI Highlights
- Premium dark-mode design with glassmorphism effects
- Real-time agent pipeline visualization with animated transitions
- Markdown rendering for structured research responses
- Copy-to-clipboard, auto-scrolling, typing indicators
- Responsive design with collapsible sidebar
- Clarification modal with keyboard focus trap

---

## Quick Start

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** (for Tavily MCP server subprocess)
- **OpenRouter API Key** (free tier available at [openrouter.ai](https://openrouter.ai))
- **Tavily API Key** (free tier available at [tavily.com](https://tavily.com))

### 1. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
venv\Scripts\activate  # Windows
# source venv/bin/activate  # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Configure environment
copy .env.example .env  # Windows
# cp .env.example .env  # macOS/Linux

# Edit .env with your API keys:
# OPENROUTER_API_KEY=your_key_here
# TAVILY_API_KEY=your_key_here

# Start the server
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```

The frontend will be available at `http://localhost:5173` and will connect to the backend at `http://localhost:8000`.

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/chat` | Send a message; returns SSE stream of agent updates |
| `POST` | `/api/chat/resume` | Resume after clarification interrupt |
| `GET` | `/api/conversations` | List all conversation threads |
| `GET` | `/api/conversations/{id}` | Get conversation history |
| `DELETE` | `/api/conversations/{id}` | Delete a conversation |
| `GET` | `/health` | Health check |

### SSE Event Types

| Event | Data | Description |
|-------|------|-------------|
| `agent_start` | `{agent, status, thread_id}` | Agent began processing |
| `agent_complete` | `{agent, status, ...details}` | Agent finished |
| `interrupt` | `{question, thread_id}` | Clarification needed |
| `message` | `{content, thread_id}` | Final synthesized response |
| `error` | `{message}` | Error occurred |
| `done` | `{}` | Stream complete |

---

## Project Structure

```
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app + SSE endpoints
│   │   ├── config.py            # Environment config + LLM factory
│   │   ├── models.py            # Pydantic request/response models
│   │   ├── state.py             # LangGraph AgentState schema
│   │   ├── graph.py             # StateGraph builder + conditional routing
│   │   ├── agents/
│   │   │   ├── clarity.py       # Query clarity evaluation + interrupt
│   │   │   ├── research.py      # Tavily MCP search + synthesis
│   │   │   ├── validator.py     # Research quality validation
│   │   │   └── synthesis.py     # Final response generation
│   │   └── tools/
│   │       └── tavily_mcp.py    # Tavily MCP server integration
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Main app shell
│   │   ├── App.css              # Design system + global styles
│   │   ├── api/client.js        # SSE-based API client
│   │   ├── hooks/useChat.js     # Chat state management hook
│   │   └── components/
│   │       ├── ChatWindow.jsx   # Chat area + welcome screen
│   │       ├── MessageBubble.jsx# Message display + markdown
│   │       ├── InputBar.jsx     # Message input
│   │       ├── AgentTimeline.jsx# Agent pipeline visualizer
│   │       ├── Sidebar.jsx      # Conversation history
│   │       └── ClarificationModal.jsx # Human-in-the-loop UI
│   └── package.json
├── ai_prompts.md                # AI prompts documentation
└── README.md
```

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Backend | FastAPI | Async REST API + SSE streaming |
| Orchestration | LangGraph StateGraph | Multi-agent workflow with conditional routing |
| LLM | Gemini 2.5 Flash (via OpenRouter) | Agent reasoning and synthesis |
| Search | Tavily MCP Server | Live web search via Model Context Protocol |
| Checkpointer | MemorySaver | State persistence for interrupts + resume |
| Frontend | React + Vite | Responsive SPA with real-time updates |
| Styling | Vanilla CSS | Premium dark-mode design system |

---

## License

This project was created as a take-home assignment. All rights reserved.
