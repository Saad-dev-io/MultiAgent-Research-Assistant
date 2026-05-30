/**
 * AgentTimeline.jsx — Horizontal Agent Pipeline Visualization
 * THE STANDOUT FEATURE: A 4-node connected pipeline showing:
 * Clarity → Research → Validator → Synthesis
 *
 * Each node displays its current state (idle, active, done) with
 * animated transitions, pulsing glow for active agents, and
 * connecting lines that fill as processing progresses.
 */

import './AgentTimeline.css';

/**
 * Agent pipeline definition.
 * Maps each agent name to its display label and SVG icon.
 */
const PIPELINE_AGENTS = [
  {
    key: 'clarity',
    label: 'Clarity',
    aliases: ['clarity', 'clarity_agent', 'ClarityAgent'],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
  },
  {
    key: 'research',
    label: 'Research',
    aliases: ['research', 'research_agent', 'ResearchAgent', 'researcher'],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    ),
  },
  {
    key: 'validator',
    label: 'Validator',
    aliases: ['validator', 'validator_agent', 'ValidatorAgent', 'validation'],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
    ),
  },
  {
    key: 'synthesis',
    label: 'Synthesis',
    aliases: ['synthesis', 'synthesis_agent', 'SynthesisAgent', 'synthesizer'],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    ),
  },
];

/** Checkmark icon for completed agents */
const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

/**
 * Determines the state of a pipeline agent based on the trace data.
 * @param {string} agentKey - The pipeline agent's key
 * @param {Array} agentTrace - Current agent trace entries
 * @param {string|null} activeAgent - Currently active agent name
 * @returns {'idle'|'active'|'done'|'skipped'}
 */
function getAgentState(agent, agentTrace, activeAgent) {
  // Find a trace entry matching any of this agent's aliases
  const traceEntry = agentTrace.find((t) =>
    agent.aliases.some(
      (alias) => t.agent?.toLowerCase() === alias.toLowerCase()
    )
  );

  if (traceEntry) {
    if (traceEntry.status === 'done') return 'done';
    if (traceEntry.status === 'running') return 'active';
  }

  // Check if the currently active agent matches
  if (
    activeAgent &&
    agent.aliases.some(
      (alias) => activeAgent.toLowerCase() === alias.toLowerCase()
    )
  ) {
    return 'active';
  }

  return 'idle';
}

/**
 * Gets the result/detail text for a completed agent.
 */
function getAgentDetail(agent, agentTrace) {
  const traceEntry = agentTrace.find((t) =>
    agent.aliases.some(
      (alias) => t.agent?.toLowerCase() === alias.toLowerCase()
    )
  );

  if (!traceEntry) return null;

  if (traceEntry.status === 'running') return 'Processing...';
  if (traceEntry.status === 'done') {
    // Show confidence score for research agent
    if (agent.key === 'research' && traceEntry.confidence_score != null) {
      return `Confidence: ${traceEntry.confidence_score}/10`;
    }
    // Show validation result for validator agent
    if (agent.key === 'validator' && traceEntry.validation_result) {
      return traceEntry.validation_result === 'sufficient' ? '✓ Sufficient' : '⟳ Insufficient';
    }
    // Show company name for clarity agent
    if (agent.key === 'clarity' && traceEntry.company_name) {
      return traceEntry.company_name;
    }
    return '✓ Complete';
  }

  return null;
}

/**
 * Determines the connector state between two agents.
 * The connector takes the state of the "destination" agent,
 * or 'done' if both source and destination are done.
 */
function getConnectorState(leftState, rightState) {
  const leftDone = leftState === 'done' || leftState === 'skipped';
  const rightDone = rightState === 'done' || rightState === 'skipped';
  const rightActive = rightState === 'active';

  if (leftDone && (rightDone || rightActive)) {
    return rightDone ? 'done' : 'active';
  }
  if (leftDone || leftState === 'active') {
    return 'active';
  }
  return 'idle';
}

export default function AgentTimeline({ agentTrace, activeAgent }) {
  // Calculate each agent's state
  const baseStates = PIPELINE_AGENTS.map((agent) =>
    getAgentState(agent, agentTrace, activeAgent)
  );

  // If a node is idle, but a subsequent node is active or done, the node was skipped.
  const states = baseStates.map((state, index) => {
    if (state === 'idle') {
      const isSubsequentActiveOrDone = baseStates.slice(index + 1).some(s => s === 'active' || s === 'done');
      if (isSubsequentActiveOrDone) {
        return 'skipped';
      }
    }
    return state;
  });

  return (
    <div className="agent-timeline">
      <div className="agent-timeline-inner">
        <div className="timeline-pipeline">
          {PIPELINE_AGENTS.map((agent, index) => {
            const state = states[index];
            const detail = getAgentDetail(agent, agentTrace);

            return (
              <span key={agent.key} style={{ display: 'contents' }}>
                {/* Agent node */}
                <div className={`timeline-node ${state}`}>
                  <div className="timeline-node-circle">
                    {state === 'done' ? <CheckIcon /> : agent.icon}
                  </div>
                  <span className="timeline-node-label">{agent.label}</span>
                  {detail && (
                    <span className="timeline-node-detail">{detail}</span>
                  )}
                  {state === 'skipped' && !detail && (
                    <span className="timeline-node-detail" style={{ opacity: 0.6 }}>Skipped</span>
                  )}
                </div>

                {/* Connector line (not after last node) */}
                {index < PIPELINE_AGENTS.length - 1 && (
                  <div
                    className={`timeline-connector ${getConnectorState(
                      states[index],
                      states[index + 1]
                    )}`}
                  >
                    <div className="timeline-connector-fill" />
                  </div>
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
