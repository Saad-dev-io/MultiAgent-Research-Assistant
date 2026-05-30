/**
 * Sidebar.jsx — Conversation Sidebar
 * Shows branding, new chat button, and conversation history list.
 * Features hover-reveal delete button, active state highlight, and responsive slide-out.
 */

import './Sidebar.css';

/**
 * Formats a timestamp into a human-readable relative time string.
 * @param {string} timestamp - ISO timestamp string
 * @returns {string} Relative time (e.g., "2m ago", "3h ago", "Yesterday")
 */
function formatRelativeTime(timestamp) {
  if (!timestamp) return '';
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now - then;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Extracts a display title from a conversation object.
 * Uses the first user message or falls back to a default.
 */
function getConversationTitle(conversation) {
  // Try multiple common response shapes
  if (conversation.title) return conversation.title;
  if (conversation.messages && conversation.messages.length > 0) {
    const firstUserMsg = conversation.messages.find((m) => m.role === 'user');
    if (firstUserMsg) return firstUserMsg.content.slice(0, 60);
  }
  return 'New conversation';
}

export default function Sidebar({
  conversations,
  activeThreadId,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  isOpen,
}) {
  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      {/* ── Brand header ── */}
      <div className="sidebar-header">
        <div className="sidebar-brand">
          {/* Logo icon */}
          <div className="sidebar-logo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a8 8 0 0 0-8 8c0 3 1.5 5.5 4 7v3h8v-3c2.5-1.5 4-4 4-7a8 8 0 0 0-8-8z" />
              <line x1="10" y1="22" x2="14" y2="22" />
              <circle cx="12" cy="10" r="1" fill="currentColor" />
            </svg>
          </div>
          <div>
            <div className="sidebar-title">Synapse AI</div>
            <div className="sidebar-subtitle">Research Assistant</div>
          </div>
        </div>

        {/* New chat button */}
        <button className="new-chat-btn" onClick={onNewChat}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          New Chat
        </button>
      </div>

      {/* ── Conversation list ── */}
      <div className="sidebar-conversations">
        {conversations.length > 0 ? (
          <>
            <div className="sidebar-section-label">Recent</div>
            <div className="conversation-list">
              {conversations.map((conv) => {
                const id = conv.thread_id || conv.id;
                const isActive = id === activeThreadId;

                return (
                  <div
                    key={id}
                    className={`conversation-item ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectConversation(id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && onSelectConversation(id)}
                  >
                    {/* Conversation icon */}
                    <div className="conversation-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    </div>

                    {/* Title and timestamp */}
                    <div className="conversation-info">
                      <span className="conversation-title">
                        {getConversationTitle(conv)}
                      </span>
                      <span className="conversation-time">
                        {formatRelativeTime(conv.created_at || conv.updated_at)}
                      </span>
                    </div>

                    {/* Delete button */}
                    <button
                      className="conversation-delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(id);
                      }}
                      aria-label="Delete conversation"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* Empty state */
          <div className="sidebar-empty">
            <div className="sidebar-empty-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                <line x1="9" y1="10" x2="15" y2="10" />
              </svg>
            </div>
            <span className="sidebar-empty-title">No conversations yet</span>
            <span className="sidebar-empty-text">
              Start a new chat to begin researching
            </span>
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <div className="sidebar-footer">
        <div className="sidebar-footer-text">
          Powered by Multi-Agent AI
        </div>
      </div>
    </aside>
  );
}
