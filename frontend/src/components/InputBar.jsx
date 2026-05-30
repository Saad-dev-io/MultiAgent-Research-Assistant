/**
 * InputBar.jsx — Message Input Area
 * Features an auto-expanding textarea, gradient send button,
 * disabled state during loading, and keyboard shortcuts.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import './InputBar.css';

/** Map agent keys to user-friendly labels */
const AGENT_MESSAGES = {
  clarity: '🔍 Clarity Agent is analyzing your query...',
  research: '📚 Research Agent is searching the web...',
  validator: '✅ Validator Agent is checking quality...',
  synthesis: '✨ Synthesis Agent is writing your answer...',
};

export default function InputBar({ onSend, isLoading, activeAgent, onStop }) {
  const [value, setValue] = useState('');
  const textareaRef = useRef(null);

  /**
   * Auto-resize the textarea to fit content,
   * capping at max-height defined in CSS (120px).
   */
  const autoResize = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
    }
  }, []);

  /** Resize on value change */
  useEffect(() => {
    autoResize();
  }, [value, autoResize]);

  /** Handle textarea input */
  const handleChange = useCallback((e) => {
    setValue(e.target.value);
  }, []);

  /** Send the message */
  const handleSend = useCallback(() => {
    if (!value.trim() || isLoading) return;
    onSend(value.trim());
    setValue('');
    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [value, isLoading, onSend]);

  /**
   * Keyboard handler:
   * - Enter → send message
   * - Shift+Enter → insert newline
   */
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const canSend = value.trim().length > 0 && !isLoading;

  return (
    <div className="input-bar-wrapper">
      <div className="input-bar-inner">
        <div className={`input-bar ${isLoading ? 'disabled' : ''}`}>
          {isLoading ? (
            /* Loading state */
            <div className="input-loading-text">
              <div className="input-loading-status">
                <div className="input-loading-spinner" />
                {AGENT_MESSAGES[activeAgent] || 'Agents are processing your request...'}
              </div>
              {onStop && (
                <button className="input-stop-btn" onClick={onStop} aria-label="Stop generation">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="6" y="6" width="12" height="12" rx="2" ry="2" />
                  </svg>
                  Stop
                </button>
              )}
            </div>
          ) : (
            /* Textarea */
            <textarea
              ref={textareaRef}
              className="input-textarea"
              placeholder="Ask about any company..."
              value={value}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={isLoading}
            />
          )}

          {/* Send button */}
          {!isLoading && (
            <button
              className="send-btn"
              onClick={handleSend}
              disabled={!canSend}
              aria-label="Send message"
            >
              {/* Arrow up icon */}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Footer info: disclaimer and shortcuts */}
        <div className="input-footer">
          <div className="input-disclaimer">
            Synapse AI may produce inaccurate information. Verify important facts.
          </div>
          <div className="input-shortcuts">
            <kbd>Enter</kbd> to send · <kbd>Shift</kbd> + <kbd>Enter</kbd> for new line
          </div>
        </div>
      </div>
    </div>
  );
}
