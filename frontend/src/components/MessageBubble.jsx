/**
 * MessageBubble.jsx — Chat Message Display
 * Renders individual messages with role-based styling:
 * - User: right-aligned with accent gradient background
 * - Assistant: left-aligned with dark surface and react-markdown rendering
 * Includes avatar, timestamp, and hover-reveal copy button.
 */

import { useState, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './MessageBubble.css';

/**
 * Formats an ISO timestamp to a short time string (e.g., "2:45 PM")
 */
function formatTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export default function MessageBubble({ message }) {
  const { role, content, timestamp } = message;
  const [copied, setCopied] = useState(false);

  /** Copy message content to clipboard */
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.warn('Failed to copy to clipboard');
    }
  }, [content]);

  return (
    <div className={`message ${role}`}>
      {/* ── Avatar ── */}
      <div className="message-avatar">
        {role === 'user' ? (
          /* User icon — person silhouette */
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ) : (
          /* Assistant icon — brain/sparkle */
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a8 8 0 0 0-8 8c0 3 1.5 5.5 4 7v3h8v-3c2.5-1.5 4-4 4-7a8 8 0 0 0-8-8z" />
            <circle cx="10" cy="10" r="1" fill="currentColor" />
            <circle cx="14" cy="10" r="1" fill="currentColor" />
          </svg>
        )}
      </div>

      {/* ── Bubble ── */}
      <div className="message-bubble">
        <div className="message-content">
          {role === 'assistant' ? (
            /* Render markdown for assistant messages */
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {content}
            </ReactMarkdown>
          ) : (
            /* Plain text for user messages */
            content
          )}
        </div>

        {/* ── Meta: timestamp + copy ── */}
        <div className="message-meta">
          <span className="message-time">{formatTime(timestamp)}</span>

          {/* Copy button (assistant messages only) */}
          {role === 'assistant' && (
            <button
              className={`message-copy-btn ${copied ? 'copied' : ''}`}
              onClick={handleCopy}
              aria-label="Copy message"
              title={copied ? 'Copied!' : 'Copy to clipboard'}
            >
              {copied ? (
                /* Checkmark icon */
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              ) : (
                /* Copy icon */
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
