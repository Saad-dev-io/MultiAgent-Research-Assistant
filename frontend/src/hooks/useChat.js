/**
 * useChat Custom Hook
 * Manages all chat state and real-time SSE communication with the
 * multi-agent research assistant backend.
 *
 * Tracks: messages, loading state, active agent, agent pipeline trace,
 * clarification interrupts, thread ID, and errors.
 */

import { useState, useCallback, useRef } from 'react';
import { sendMessage, resumeChat, readSSEStream } from '../api/client';

/**
 * @returns {Object} Chat state and action handlers
 */
export function useChat() {
  /* ── Core chat state ────────────────────── */
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [threadId, setThreadId] = useState(null);
  const [error, setError] = useState(null);
  const [lastMessage, setLastMessage] = useState(null);

  /* ── Agent pipeline state ───────────────── */
  const [activeAgent, setActiveAgent] = useState(null);
  const [agentTrace, setAgentTrace] = useState([]);

  /* ── Human-in-the-loop interrupt state ──── */
  const [clarification, setClarification] = useState(null);

  /* ── Abort controller for cancelling streams ── */
  const abortRef = useRef(null);

  /**
   * Processes SSE events from the backend stream.
   * Maps each event type to the appropriate state update.
   * @param {{event: string, data: object}} evt - Parsed SSE event
   */
  const handleSSEEvent = useCallback((evt) => {
    const { event, data } = evt;

    switch (event) {
      /* ── An agent in the pipeline has started processing ── */
      case 'agent_start':
        setActiveAgent(data.agent);
        setAgentTrace((prev) => [
          ...prev.filter((t) => t.agent !== data.agent),
          {
            agent: data.agent,
            status: 'running',
            startedAt: Date.now(),
          },
        ]);
        // Capture thread_id if present
        if (data.thread_id) setThreadId(data.thread_id);
        break;

      /* ── An agent has completed its work ── */
      case 'agent_complete':
        setAgentTrace((prev) =>
          prev.map((t) =>
            t.agent === data.agent
              ? {
                  ...t,
                  status: 'done',
                  result: data,
                  confidence_score: data.confidence_score,
                  validation_result: data.validation_result,
                  clarity_status: data.clarity_status,
                  company_name: data.company_name,
                  completedAt: Date.now(),
                }
              : t
          )
        );
        // Clear active agent if it's the one that just completed
        setActiveAgent((current) =>
          current === data.agent ? null : current
        );
        break;

      /* ── Human-in-the-loop: agent needs clarification ── */
      case 'interrupt':
        setIsLoading(false);
        setClarification({
          question: data.question,
        });
        if (data.thread_id) setThreadId(data.thread_id);
        break;

      /* ── A message (typically the final synthesis) ── */
      case 'message':
        if (data.thread_id) setThreadId(data.thread_id);
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role: data.role || 'assistant',
            content: data.content,
            timestamp: new Date().toISOString(),
          },
        ]);
        break;

      /* ── Stream processing is complete ── */
      case 'done':
        setIsLoading(false);
        setActiveAgent(null);
        // Extract thread_id if provided
        if (data.thread_id) {
          setThreadId(data.thread_id);
        }
        break;

      /* ── An error occurred on the backend ── */
      case 'error':
        setIsLoading(false);
        setActiveAgent(null);
        setError(data.message || 'An unexpected error occurred');
        break;

      default:
        console.warn('[useChat] Unknown SSE event:', event, data);
    }
  }, []);

  /**
   * Send a new user message.
   * Adds the message to state, calls the API, and processes the SSE stream.
   * @param {string} message - The user's input text
   */
  const send = useCallback(
    async (message) => {
      if (!message.trim() || isLoading) return;

      // Clear previous errors
      setError(null);

      // Add user message to the conversation
      const userMsg = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: message.trim(),
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setLastMessage(message.trim());

      // Reset agent trace for this new request
      setAgentTrace([]);
      setIsLoading(true);

      // Create a new abort controller for this request
      if (abortRef.current) abortRef.current.abort();
      abortRef.current = new AbortController();

      try {
        const response = await sendMessage(message.trim(), threadId, abortRef.current.signal);

        // Read and process the SSE stream
        await readSSEStream(response, handleSSEEvent);
      } catch (err) {
        if (err.name === 'AbortError') return;
        // Network or parsing errors
        setError(err.message || 'Failed to send message');
        setIsLoading(false);
        setActiveAgent(null);
      }
    },
    [threadId, isLoading, handleSSEEvent]
  );

  /**
   * Submit a clarification response to a human-in-the-loop interrupt.
   * @param {string} response - The user's clarification text
   */
  const submitClarification = useCallback(
    async (response) => {
      if (!response.trim() || !threadId) return;

      // Clear the clarification modal
      setClarification(null);
      setIsLoading(true);
      setError(null);

      // Add the clarification as a user message
      const clarMsg = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        content: response.trim(),
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, clarMsg]);

      // Create a new abort controller for this request
      if (abortRef.current) abortRef.current.abort();
      abortRef.current = new AbortController();

      try {
        const res = await resumeChat(threadId, response.trim(), abortRef.current.signal);
        await readSSEStream(res, handleSSEEvent);
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Failed to submit clarification');
        setIsLoading(false);
        setActiveAgent(null);
      }
    },
    [threadId, handleSSEEvent]
  );

  /**
   * Retry sending the last message.
   */
  const retry = useCallback(async () => {
    if (!lastMessage || isLoading) return;

    setError(null);
    setAgentTrace([]);
    setIsLoading(true);

    // Create a new abort controller for this request
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();

    try {
      const response = await sendMessage(lastMessage, threadId, abortRef.current.signal);
      await readSSEStream(response, handleSSEEvent);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || 'Failed to retry message');
      setIsLoading(false);
      setActiveAgent(null);
    }
  }, [lastMessage, isLoading, threadId, handleSSEEvent]);

  /**
   * Reset all state for a new conversation.
   */
  const reset = useCallback(() => {
    // Abort any ongoing stream
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    setMessages([]);
    setIsLoading(false);
    setActiveAgent(null);
    setAgentTrace([]);
    setClarification(null);
    setThreadId(null);
    setError(null);
    setLastMessage(null);
  }, []);

  /**
   * Stop the current generation stream.
   */
  const stop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsLoading(false);
    setActiveAgent(null);
  }, []);

  /**
   * Load an existing conversation (from sidebar history).
   * @param {string} id - The thread ID to load
   * @param {Array} msgs - The conversation's message history
   */
  const loadConversation = useCallback((id, msgs) => {
    // Abort any ongoing stream
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    setThreadId(id);
    setMessages(
      msgs.map((m, i) => ({
        id: m.id || `msg-loaded-${i}-${Date.now()}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp || new Date().toISOString(),
      }))
    );
    setIsLoading(false);
    setActiveAgent(null);
    setAgentTrace([]);
    setClarification(null);
    setError(null);
    setLastMessage(null);
  }, []);

  return {
    /* State */
    messages,
    isLoading,
    activeAgent,
    agentTrace,
    clarification,
    threadId,
    error,

    /* Actions */
    send,
    retry,
    stop,
    submitClarification,
    reset,
    loadConversation,
  };
}
