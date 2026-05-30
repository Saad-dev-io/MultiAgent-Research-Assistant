/**
 * App.jsx — Main Application Shell
 * Manages the top-level layout: sidebar (280px) + main chat area.
 * Handles conversation navigation, loading, deletion, and mobile responsiveness.
 */

import { useState, useEffect, useCallback } from 'react';
import { useChat } from './hooks/useChat';
import { getConversations, getConversation, deleteConversation } from './api/client';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';

function App() {
  // Conversation list state
  const [conversations, setConversations] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Chat hook (manages messages, agents, SSE)
  const chat = useChat();

  /**
   * Fetch conversation list on mount.
   * Fails silently if backend isn't available yet.
   */
  useEffect(() => {
    fetchConversations();
  }, []);

  /**
   * When the chat hook's threadId changes (after first response),
   * refresh the conversation list and update active thread.
   */
  useEffect(() => {
    if (chat.threadId) {
      setActiveThreadId(chat.threadId);
      fetchConversations();
    }
  }, [chat.threadId]);

  /** Fetch all conversations from the backend */
  const fetchConversations = useCallback(async () => {
    try {
      const data = await getConversations();
      setConversations(Array.isArray(data) ? data : []);
    } catch {
      // Backend might not be running; fail silently
      console.warn('[App] Could not fetch conversations');
    }
  }, []);

  /**
   * Create a new conversation.
   * Resets chat state and clears active thread.
   */
  const handleNewChat = useCallback(() => {
    chat.reset();
    setActiveThreadId(null);
    setSidebarOpen(false);
  }, [chat]);

  /**
   * Select an existing conversation from the sidebar.
   * Fetches its message history and loads it into the chat.
   */
  const handleSelectConversation = useCallback(
    async (threadId) => {
      if (threadId === activeThreadId) {
        setSidebarOpen(false);
        return;
      }

      try {
        const data = await getConversation(threadId);
        const messages = data.messages || data || [];
        chat.loadConversation(threadId, Array.isArray(messages) ? messages : []);
        setActiveThreadId(threadId);
        setSidebarOpen(false);
      } catch (err) {
        console.error('[App] Failed to load conversation:', err);
      }
    },
    [activeThreadId, chat]
  );

  /**
   * Delete a conversation.
   * If it's the active one, reset the chat.
   */
  const handleDeleteConversation = useCallback(
    async (threadId) => {
      try {
        await deleteConversation(threadId);
        setConversations((prev) => prev.filter((c) => c.thread_id !== threadId));

        if (threadId === activeThreadId) {
          chat.reset();
          setActiveThreadId(null);
        }
      } catch (err) {
        console.error('[App] Failed to delete conversation:', err);
      }
    },
    [activeThreadId, chat]
  );

  return (
    <div className="app">
      {/* Mobile sidebar overlay */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'active' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Mobile hamburger button */}
      <button
        className="mobile-menu-btn"
        onClick={() => setSidebarOpen(!sidebarOpen)}
        aria-label="Toggle sidebar"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Sidebar */}
      <Sidebar
        conversations={conversations}
        activeThreadId={activeThreadId}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        isOpen={sidebarOpen}
      />

      {/* Main chat area */}
      <ChatWindow
        messages={chat.messages}
        isLoading={chat.isLoading}
        activeAgent={chat.activeAgent}
        agentTrace={chat.agentTrace}
        clarification={chat.clarification}
        error={chat.error}
        onSend={chat.send}
        onSubmitClarification={chat.submitClarification}
        onRetry={chat.retry}
        onStop={chat.stop}
      />
    </div>
  );
}

export default App;
