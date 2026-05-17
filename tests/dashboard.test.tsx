import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/client/App';
import type { ChatApiResponse } from '../src/shared/types';

const chatResponse: ChatApiResponse = {
  sessionId: 'session-123',
  response: {
    message: 'I found two homes worth comparing from the indexed listings.',
    needsFollowUp: false,
    followUpQuestion: null,
    recommendations: [
      {
        listingId: 'home-1',
        matchReason: 'Strong fit for a family buyer wanting station access and garden space.',
        tradeOffs: [],
        citationIds: ['home-1-features'],
      },
      {
        listingId: 'home-2',
        matchReason: 'A polished fallback if you can flex on budget.',
        tradeOffs: ['Relaxed: budget'],
        citationIds: ['home-2-description'],
      },
    ],
    suggestedActions: ['Compare shortlist'],
  },
  listings: [
    {
      score: 0.91,
      matchType: 'exact',
      relaxedConstraints: [],
      listing: {
        id: 'home-1',
        source: 'zoopla',
        sourceUrl: 'https://example.com/home-1',
        title: 'Garden terrace by the station',
        address: 'Station Road, London SW',
        location: 'London SW',
        region: 'London',
        postalArea: 'SW',
        price: 525000,
        minPrice: 525000,
        maxPrice: 525000,
        currency: 'GBP',
        bedrooms: 3,
        bathrooms: 2,
        sizeSqFeet: 1080,
        propertyType: 'terraced',
        tenure: 'freehold',
        agent: 'Pare Estates',
        status: 'for_sale',
        condition: 'pre-owned',
        description: 'Close to the station.',
        completeDescription: 'Includes a private garden and several nearby schools.',
        featuresText: 'Garden. Parking. Near station.',
        imageUrls: ['https://example.com/home-1.jpg'],
        latitude: 51.47,
        longitude: -0.2,
        scrapedAt: '2026-01-01T00:00:00.000Z',
        searchDocument: 'Garden terrace by the station',
        raw: {},
      },
      citations: [
        {
          snippetId: 'home-1-features',
          listingId: 'home-1',
          sourceUrl: 'https://example.com/home-1',
          sourceTitle: 'Garden terrace by the station',
          sourceField: 'featuresText',
          chunkType: 'features',
          text: 'Garden. Parking. Near station.',
          startOffset: 0,
          endOffset: 31,
        },
      ],
    },
    {
      score: 0.74,
      matchType: 'relaxed',
      relaxedConstraints: ['budget'],
      listing: {
        id: 'home-2',
        source: 'trulia',
        sourceUrl: 'https://example.com/home-2',
        title: 'Fulham balcony apartment',
        address: 'Fulham Road, London SW6',
        location: 'Fulham',
        region: 'London',
        postalArea: 'SW6',
        price: 725000,
        minPrice: 725000,
        maxPrice: 725000,
        currency: 'GBP',
        bedrooms: 2,
        bathrooms: 2,
        sizeSqFeet: 820,
        propertyType: 'flat',
        tenure: 'leasehold',
        agent: 'Pare Estates',
        status: 'for_sale',
        condition: 'pre-owned',
        description: 'Bright apartment near shops and transport links.',
        completeDescription: 'Two bathrooms, open-plan living, and a private balcony.',
        featuresText: 'Balcony. Two bathrooms. Close to transport.',
        imageUrls: ['https://example.com/home-2.jpg'],
        latitude: 51.48,
        longitude: -0.2,
        scrapedAt: '2026-01-01T00:00:00.000Z',
        searchDocument: 'Fulham balcony apartment',
        raw: {},
      },
      citations: [
        {
          snippetId: 'home-2-description',
          listingId: 'home-2',
          sourceUrl: 'https://example.com/home-2',
          sourceTitle: 'Fulham balcony apartment',
          sourceField: 'completeDescription',
          chunkType: 'description',
          text: 'Two bathrooms, open-plan living, and a private balcony.',
          startOffset: 0,
          endOffset: 56,
        },
      ],
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('property agent dashboard', () => {
  it('renders a cited property shortlist after a buyer asks for homes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(chatResponse));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.change(screen.getByLabelText(/buyer brief/i), {
      target: { value: 'Need a 3 bed under 550k with garden near station' },
    });
    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));

    expect(await screen.findByText(chatResponse.response.message)).toBeInTheDocument();
    expect(screen.getAllByText('Garden terrace by the station').length).toBeGreaterThan(0);
    expect(screen.getByText('GBP 525,000')).toBeInTheDocument();
    expect(screen.getByText(/3 beds/i)).toBeInTheDocument();
    expect(screen.getAllByText(/2 baths/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/terraced/i)).toBeInTheDocument();
    expect(screen.getByText(/Strong fit for a family buyer/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Garden terrace by the station/i })).toHaveAttribute(
      'src',
      'https://example.com/home-1.jpg',
    );
    expect(screen.getAllByText(/relaxed/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/budget/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Garden. Parking. Near station.')).toBeInTheDocument();
    expect(screen.getByText(/featuresText/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /source/i })).toHaveAttribute(
      'href',
      'https://example.com/home-1',
    );

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/chat',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ message: 'Need a 3 bed under 550k with garden near station' }),
      }),
    );
  });

  it('keeps cards usable when a listing image fails to load', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(chatResponse));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));
    const image = await screen.findByRole('img', { name: /Garden terrace by the station/i });

    fireEvent.error(image);

    expect(screen.queryByRole('img', { name: /Garden terrace by the station/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('Garden terrace by the station').length).toBeGreaterThan(0);
    expect(screen.getAllByText('London SW').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /select Garden terrace by the station/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('submits local demo lead interest and shows the returned notice', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(chatResponse))
      .mockResolvedValueOnce(
        jsonResponse({
          notice: 'Captured in local demo storage only. No viewing request was sent.',
          lead: { id: 'lead-1' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.change(screen.getByLabelText(/buyer brief/i), {
      target: { value: 'Need a 3 bed under 550k with garden near station' },
    });
    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));

    await screen.findAllByText('Garden terrace by the station');
    expect(screen.getByText(/local demo capture only/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Ada Buyer' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/preferred viewing time/i), {
      target: { value: 'Friday afternoon' },
    });
    fireEvent.click(screen.getByRole('button', { name: /capture interest/i }));

    expect(
      await screen.findByText('Captured in local demo storage only. No viewing request was sent.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/leads',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          name: 'Ada Buyer',
          email: 'ada@example.com',
          phone: '',
          preferredViewingTime: 'Friday afternoon',
          listingIds: ['home-1'],
          buyerBrief: 'Need a 3 bed under 550k with garden near station',
          chatSessionId: 'session-123',
        }),
      }),
    );
  });

  it('disables stale lead capture after a new search fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(chatResponse))
      .mockResolvedValueOnce(jsonResponse({ error: 'Search unavailable' }, false));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));
    await screen.findAllByText('Garden terrace by the station');

    fireEvent.change(screen.getByLabelText(/buyer brief/i), {
      target: { value: 'Need a 1 bed in Chelsea' },
    });
    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Search unavailable');
    expect(screen.getByRole('button', { name: /capture interest/i })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not post stale lead data from a programmatic submit after search failure', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(chatResponse))
      .mockResolvedValueOnce(jsonResponse({ error: 'Search unavailable' }, false))
      .mockResolvedValueOnce(
        jsonResponse({
          notice: 'Captured in local demo storage only. No viewing request was sent.',
          lead: { id: 'stale-lead' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));
    await screen.findAllByText('Garden terrace by the station');
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Ada Buyer' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/preferred viewing time/i), {
      target: { value: 'Friday afternoon' },
    });

    fireEvent.change(screen.getByLabelText(/buyer brief/i), {
      target: { value: 'Need a 1 bed in Chelsea' },
    });
    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Search unavailable');

    fireEvent.submit(screen.getByRole('button', { name: /capture interest/i }).closest('form')!);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalledWith('/api/leads', expect.anything());
  });

  it('blocks empty lead submit with client-side field errors', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(chatResponse));
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));
    await screen.findAllByText('Garden terrace by the station');
    fireEvent.click(screen.getByRole('button', { name: /capture interest/i }));

    expect(await screen.findByText('Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Email or phone is required.')).toBeInTheDocument();
    expect(screen.getByText('Preferred viewing time is required.')).toBeInTheDocument();
    expect(screen.getByLabelText(/name/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/phone/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/preferred viewing time/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('changes selected evidence and submits the selected listing id', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(chatResponse))
      .mockResolvedValueOnce(
        jsonResponse({
          notice: 'Captured in local demo storage only. No viewing request was sent.',
          lead: { id: 'lead-2' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));
    await screen.findAllByText('Garden terrace by the station');

    const selectFulham = screen.getByRole('button', {
      name: /select Fulham balcony apartment/i,
    });
    fireEvent.click(selectFulham);

    expect(selectFulham).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText('Two bathrooms, open-plan living, and a private balcony.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Ada Buyer' } });
    fireEvent.change(screen.getByLabelText(/phone/i), { target: { value: '07123 456789' } });
    fireEvent.change(screen.getByLabelText(/preferred viewing time/i), {
      target: { value: 'Saturday morning' },
    });
    fireEvent.click(screen.getByRole('button', { name: /capture interest/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/leads',
      expect.objectContaining({
        body: expect.stringContaining('"listingIds":["home-2"]'),
      }),
    );
  });

  it('shows a friendly chat error when the API response cannot be read', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => {
        throw new Error('bad json');
      },
    } as unknown as Response);
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /search listings/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We could not read the chat response.',
    );
  });
});

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response;
}
