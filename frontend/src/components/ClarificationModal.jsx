/**
 * ClarificationModal.jsx — Human-in-the-Loop Interrupt Modal
 * Glassmorphic overlay modal that appears when an agent needs clarification.
 * Features scale-in animation, keyboard focus trap, and Enter-to-submit.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import './ClarificationModal.css';

export default function ClarificationModal({ question, onSubmit }) {
  const [response, setResponse] = useState('');
  const inputRef = useRef(null);
  const modalRef = useRef(null);

  /** Auto-focus the input on mount */
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  /**
   * Keyboard focus trap — keeps Tab cycling within the modal.
   * Also handles Escape to prevent accidental dismissal (no close on Escape).
   */
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll(
          'input, button, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  /** Handle submit */
  const handleSubmit = useCallback(() => {
    if (!response.trim()) return;
    onSubmit(response.trim());
    setResponse('');
  }, [response, onSubmit]);

  /** Enter to submit */
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  return (
    <div className="clarification-overlay">
      <div className="clarification-modal" ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="clarification-title">
        {/* ── Question mark icon ── */}
        <div className="clarification-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>

        {/* ── Title ── */}
        <h2 className="clarification-title" id="clarification-title">
          Clarification Needed
        </h2>

        {/* ── Question from the agent ── */}
        <p className="clarification-question">{question}</p>

        {/* ── Response input ── */}
        <div className="clarification-input-wrapper">
          <input
            ref={inputRef}
            className="clarification-input"
            type="text"
            placeholder="Type your response..."
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>

        {/* ── Submit button ── */}
        <button
          className="clarification-submit"
          onClick={handleSubmit}
          disabled={!response.trim()}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
          Submit Response
        </button>

        {/* ── Hint ── */}
        <div className="clarification-hint">
          Press <kbd>Enter</kbd> to submit
        </div>
      </div>
    </div>
  );
}
