import { FormEvent, useState } from 'react';
import type { AgentResponse } from '../../shared/types';

interface ChatPanelProps {
  response: AgentResponse | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  onSubmit: (message: string) => Promise<void>;
}

export function ChatPanel({ response, status, error, onSubmit }: ChatPanelProps) {
  const [message, setMessage] = useState(
    'Need a 3 bed under 550k with garden near station',
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(message);
  }

  return (
    <section className="chat-panel" aria-labelledby="chat-title">
      <div className="panel-heading">
        <p className="eyebrow">Buyer conversation</p>
        <h2 id="chat-title">Start with the brief</h2>
      </div>

      <div className="conversation">
        <article className="message-card buyer-card">
          <span>Buyer brief</span>
          <p>{message}</p>
        </article>

        <article className="message-card agent-card">
          <span>Search agent</span>
          <p role="status" aria-live="polite">
            {status === 'loading'
              ? 'Reading the indexed listings and matching evidence.'
              : response?.message ??
                'Awaiting buyer brief.'}
          </p>
          {response?.followUpQuestion ? <p>{response.followUpQuestion}</p> : null}
          {error ? (
            <p className="form-alert" role="alert">
              {error}
            </p>
          ) : null}
        </article>
      </div>

      <form className="brief-form" onSubmit={handleSubmit}>
        <label htmlFor="buyer-brief">Buyer brief</label>
        <textarea
          id="buyer-brief"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={5}
        />
        <button type="submit" disabled={status === 'loading'}>
          {status === 'loading' ? 'Searching...' : 'Search listings'}
        </button>
      </form>
    </section>
  );
}
