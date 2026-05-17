import { useMemo, useState } from 'react';
import type { ChatApiResponse } from '../shared/types';
import { ChatPanel } from './components/ChatPanel';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { LeadCapture } from './components/LeadCapture';
import { PropertyShortlist } from './components/PropertyShortlist';

type Status = 'idle' | 'loading' | 'ready' | 'error';

export function App() {
  const [brief, setBrief] = useState('');
  const [responseBrief, setResponseBrief] = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [chatResponse, setChatResponse] = useState<ChatApiResponse | null>(null);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);

  const selectedListing = useMemo(() => {
    if (!chatResponse) return null;
    return (
      chatResponse.listings.find((item) => item.listing.id === selectedListingId) ??
      chatResponse.listings[0] ??
      null
    );
  }, [chatResponse, selectedListingId]);

  async function handleSearch(message: string) {
    const trimmed = message.trim();
    if (!trimmed) return;

    setBrief(trimmed);
    setStatus('loading');
    setError(null);

    try {
      const payload = sessionId ? { message: trimmed, sessionId } : { message: trimmed };
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await readJson(response, 'chat');
      if (!response.ok) throw new Error(getErrorMessage(body, 'Unable to search listings'));

      const nextResponse = body as unknown as ChatApiResponse;
      setChatResponse(nextResponse);
      setResponseBrief(trimmed);
      setSessionId(nextResponse.sessionId);
      setSelectedListingId(nextResponse.listings[0]?.listing.id ?? null);
      setStatus('ready');
    } catch (caught) {
      setStatus('error');
      setError(caught instanceof Error ? caught.message : 'Unable to search listings');
    }
  }

  const selectedListingIds = selectedListing ? [selectedListing.listing.id] : [];

  return (
    <main className="shell">
      <section className="masthead" aria-labelledby="dashboard-title">
        <div>
          <p className="eyebrow">Pare Studio Demo</p>
          <h1 id="dashboard-title">Property search agent</h1>
        </div>
        <p>
          A buyer-facing search desk for turning a plain-English brief into a cited shortlist from
          the local listing corpus.
        </p>
      </section>

      <section className="dashboard-grid" aria-label="Property search workspace">
        <ChatPanel
          response={chatResponse?.response ?? null}
          status={status}
          error={error}
          onSubmit={handleSearch}
        />

        <aside className="results-rail" aria-label="Shortlist and lead capture">
          <PropertyShortlist
            listings={chatResponse?.listings ?? []}
            recommendations={chatResponse?.response.recommendations ?? []}
            selectedListingId={selectedListing?.listing.id ?? null}
            onSelect={setSelectedListingId}
          />
          <EvidenceDrawer listing={selectedListing} />
          <LeadCapture
            buyerBrief={responseBrief}
            chatSessionId={sessionId}
            listingIds={selectedListingIds}
            disabled={status !== 'ready' || selectedListingIds.length === 0 || !sessionId}
          />
        </aside>
      </section>
    </main>
  );
}

async function readJson(response: Response, resource: 'chat'): Promise<Record<string, unknown>> {
  try {
    const body = await response.json();
    return isRecord(body) ? body : {};
  } catch {
    throw new Error(`We could not read the ${resource} response.`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getErrorMessage(body: Record<string, unknown>, fallback: string): string {
  return typeof body.error === 'string' && body.error.trim() ? body.error : fallback;
}
