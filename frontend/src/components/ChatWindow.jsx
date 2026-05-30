/**
 * ChatWindow.jsx — Main Chat Area
 * Renders the welcome screen (with suggested queries), message list,
 * agent timeline, typing indicator, error banner, input bar, and clarification modal.
 */

import { useRef, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import InputBar from './InputBar';
import AgentTimeline from './AgentTimeline';
import ClarificationModal from './ClarificationModal';
import './ChatWindow.css';

/** User-friendly error messages */
function formatError(errorStr) {
  const str = String(errorStr).toLowerCase();
  if (str.includes('429') || str.includes('rate limit')) {
    return "The AI service is busy. Please try again in a few seconds.";
  }
  if (str.includes('failed to fetch') || str.includes('network')) {
    return "Can't reach the server. Make sure the backend is running on port 8000.";
  }
  if (str.includes('timeout')) {
    return "The request took too long. Try a more specific question.";
  }
  return errorStr;
}

/** Suggested queries shown on the welcome screen */
const SUGGESTIONS = [
  {
    text: "Tell me about Tesla's recent financial performance",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
  },
  {
    text: 'What are the latest developments at OpenAI?',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
  {
    text: "Analyze Microsoft's competitive position",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
  },
  {
    text: 'What is Apple working on in AI?',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    ),
  },
];

export default function ChatWindow({
  messages,
  isLoading,
  activeAgent,
  agentTrace,
  clarification,
  error,
  onSend,
  onSubmitClarification,
  onRetry,
  onStop,
}) {
  /* ── Auto-scroll to bottom on new messages ── */
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, agentTrace]);

  /** Whether the chat is "active" (has messages or is loading) */
  const hasMessages = messages.length > 0;

  return (
    <div className="chat-window">
      {/* ── Header ── */}
      <div className="chat-header">
        <span className="chat-header-title">
          {/* Sparkle icon */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
          Synapse Research
        </span>
        <div className="chat-header-status">
          <span className={`status-dot ${isLoading ? '' : 'idle'}`} />
          {isLoading ? 'Processing...' : 'Ready'}
        </div>
      </div>

      {/* ── Agent Timeline (visible when agents are active) ── */}
      {agentTrace.length > 0 && (
        <AgentTimeline
          agentTrace={agentTrace}
          activeAgent={activeAgent}
        />
      )}

      {/* ── Message area or welcome screen ── */}
      {hasMessages ? (
        <div className="chat-messages" ref={messagesContainerRef}>
          <div className="chat-messages-inner">
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} />
            ))}

            {/* Typing indicator while loading */}
            {isLoading && (
              <div className="typing-indicator">
                <div className="typing-avatar">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2a8 8 0 0 0-8 8c0 3 1.5 5.5 4 7v3h8v-3c2.5-1.5 4-4 4-7a8 8 0 0 0-8-8z" />
                  </svg>
                </div>
                <div className="typing-dots">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </div>
              </div>
            )}

            {/* Scroll anchor */}
            <div ref={messagesEndRef} />
          </div>
        </div>
      ) : (
        /* ── Welcome screen ── */
        <div className="welcome-screen">
          <div className="welcome-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a8 8 0 0 0-8 8c0 3 1.5 5.5 4 7v3h8v-3c2.5-1.5 4-4 4-7a8 8 0 0 0-8-8z" />
              <line x1="10" y1="22" x2="14" y2="22" />
              <circle cx="10" cy="10" r="1" fill="currentColor" />
              <circle cx="14" cy="10" r="1" fill="currentColor" />
            </svg>
          </div>

          <h1 className="welcome-title">Synapse AI</h1>
          <p className="welcome-description">
            Your multi-agent research assistant. Ask about any company, and our
            AI agents will research, validate, and synthesize comprehensive insights for you.
          </p>

          <div className="welcome-suggestions">
            {SUGGESTIONS.map((suggestion, index) => (
              <button
                key={index}
                className="suggestion-card"
                onClick={() => onSend(suggestion.text)}
              >
                <div className="suggestion-icon">{suggestion.icon}</div>
                <span className="suggestion-text">{suggestion.text}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Error banner ── */}
      {error && (
        <div className="chat-error">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div className="chat-error-content">
            <span className="chat-error-message">{formatError(error)}</span>
            {onRetry && (
              <button className="chat-error-retry" onClick={onRetry}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <polyline points="3 3 3 8 8 8" />
                </svg>
                Retry
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Input bar ── */}
      <InputBar onSend={onSend} isLoading={isLoading} activeAgent={activeAgent} onStop={onStop} />

      {/* ── Clarification modal ── */}
      {clarification && (
        <ClarificationModal
          question={clarification.question}
          onSubmit={onSubmitClarification}
        />
      )}
    </div>
  );
}
