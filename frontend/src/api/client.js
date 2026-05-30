/**
 * API Client Module
 * Handles all communication with the multi-agent research assistant backend.
 * Uses SSE (Server-Sent Events) for real-time streaming responses.
 */

const API_BASE = 'http://localhost:8000';



/**
 * Parses a raw SSE text buffer into an array of event objects.
 * SSE format: "event: <type>\ndata: <json>\n\n"
 * @param {string} text - Raw text from the SSE stream
 * @returns {Array<{event: string, data: object}>} Parsed events
 */
export function parseSSE(text) {
  const events = [];
  // Split by double newline to separate individual SSE events
  const rawEvents = text.split('\n\n').filter(Boolean);

  for (const rawEvent of rawEvents) {
    let event = 'message'; // Default SSE event type
    let dataStr = '';

    const lines = rawEvent.split('\n');
    for (const line of lines) {
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataStr += line.slice(5).trim();
      }
    }

    if (dataStr) {
      try {
        const data = JSON.parse(dataStr);
        events.push({ event, data });
      } catch {
        // If data isn't valid JSON, pass it as raw string
        events.push({ event, data: { content: dataStr } });
      }
    }
  }

  return events;
}



/**
 * Reads from a fetch Response body as an SSE stream.
 * Handles chunked data and partial event buffering.
 * @param {Response} response - The fetch Response object
 * @param {function} onEvent - Callback invoked with each {event, data} object
 */
export async function readSSEStream(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      // Decode the chunk and add to buffer
      buffer += decoder.decode(value, { stream: true });

      // Process complete events (separated by double newline)
      const parts = buffer.split('\n\n');
      // Keep the last part as it may be incomplete
      buffer = parts.pop() || '';

      for (const part of parts) {
        if (!part.trim()) continue;
        const events = parseSSE(part + '\n\n');
        for (const evt of events) {
          onEvent(evt);
        }
      }
    }

    // Process any remaining buffer content
    if (buffer.trim()) {
      const events = parseSSE(buffer + '\n\n');
      for (const evt of events) {
        onEvent(evt);
      }
    }
  } finally {
    reader.releaseLock();
  }
}



/**
 * Send a new chat message and receive an SSE stream response.
 * @param {string} message - The user's message
 * @param {string|null} threadId - Optional thread ID for continuing a conversation
 * @returns {Promise<Response>} The fetch Response with SSE body stream
 */
export async function sendMessage(message, threadId, signal) {
  const response = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      message,
      thread_id: threadId || undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(`Chat request failed: ${response.status} ${response.statusText}`);
  }

  return response;
}

/**
 * Resume a conversation after a human-in-the-loop interruption.
 * @param {string} threadId - The thread ID to resume
 * @param {string} clarification - The user's clarification response
 * @returns {Promise<Response>} The fetch Response with SSE body stream
 */
export async function resumeChat(threadId, clarification, signal) {
  const response = await fetch(`${API_BASE}/api/chat/resume`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      thread_id: threadId,
      clarification,
    }),
  });

  if (!response.ok) {
    throw new Error(`Resume request failed: ${response.status} ${response.statusText}`);
  }

  return response;
}

/**
 * Fetch all conversations from the backend.
 * @returns {Promise<Array>} List of conversation objects
 */
export async function getConversations() {
  const response = await fetch(`${API_BASE}/api/conversations`);

  if (!response.ok) {
    throw new Error(`Failed to fetch conversations: ${response.status}`);
  }

  return response.json();
}

/**
 * Fetch a single conversation's message history.
 * @param {string} threadId - The thread ID to fetch
 * @returns {Promise<Object>} Conversation object with messages
 */
export async function getConversation(threadId) {
  const response = await fetch(`${API_BASE}/api/conversations/${threadId}`);

  if (!response.ok) {
    throw new Error(`Failed to fetch conversation: ${response.status}`);
  }

  return response.json();
}

/**
 * Delete a conversation.
 * @param {string} threadId - The thread ID to delete
 * @returns {Promise<void>}
 */
export async function deleteConversation(threadId) {
  const response = await fetch(`${API_BASE}/api/conversations/${threadId}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error(`Failed to delete conversation: ${response.status}`);
  }
}
