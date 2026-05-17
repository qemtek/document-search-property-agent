import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app';
import { LeadStore } from '../src/server/storage/leads';

describe('property agent API', () => {
  it('returns a cited chat response', async () => {
    const app = createApp({ useOpenAI: false });
    const response = await request(app)
      .post('/api/chat')
      .send({ message: 'Need a 3 bed under 550k with garden near station' })
      .expect(200);

    expect(response.body.sessionId).toBeTruthy();
    expect(response.body.response.recommendations.length).toBeGreaterThan(0);
    expect(response.body.listings[0].citations.length).toBeGreaterThan(0);
  });

  it('rejects chat requests without a message', async () => {
    const app = createApp({ useOpenAI: false });
    const response = await request(app).post('/api/chat').send({}).expect(400);

    expect(response.body.error).toContain('message');
  });

  it('returns listings by id and 404s unknown listings', async () => {
    const app = createApp({ useOpenAI: false });

    const found = await request(app).get('/api/listings/fixture-family-home').expect(200);
    expect(found.body.listing.id).toBe('fixture-family-home');

    await request(app).get('/api/listings/missing-listing').expect(404);
  });

  it('rejects empty or malformed leads without writing storage', async () => {
    const { app, leadsPath } = await createTestApp();

    const response = await request(app).post('/api/leads').send({}).expect(400);

    expect(response.body.error).toContain('name');
    expect(response.body.error).toContain('contact');
    expect(response.body.error).toContain('preferredViewingTime');
    expect(response.body.error).toContain('listingIds');
    expect(response.body.error).toContain('buyerBrief');
    expect(response.body.error).toContain('chatSessionId');
    expect(await fileExists(leadsPath)).toBe(false);
  });

  it('rejects leads with unknown listing ids without writing storage', async () => {
    const { app, leadsPath } = await createTestApp();

    const response = await request(app)
      .post('/api/leads')
      .send({
        name: 'Ada Buyer',
        email: 'ada@example.com',
        preferredViewingTime: 'Friday afternoon',
        listingIds: ['missing-listing'],
        buyerBrief: 'Need a family home',
        chatSessionId: 'session-1',
      })
      .expect(400);

    expect(response.body.error).toContain('Unknown listingIds');
    expect(response.body.error).toContain('missing-listing');
    expect(await fileExists(leadsPath)).toBe(false);
  });

  it('stores local demo leads as one JSONL line', async () => {
    const { app, leadsPath } = await createTestApp();
    const response = await request(app)
      .post('/api/leads')
      .send({
        name: 'Ada Buyer',
        email: 'ada@example.com',
        phone: '',
        preferredViewingTime: 'Friday afternoon',
        listingIds: ['fixture-family-home'],
        buyerBrief: 'Need a family home',
        chatSessionId: 'session-1',
      })
      .expect(200);

    expect(response.body.lead.id).toBeTruthy();
    expect(response.body.lead.createdAt).toBeTruthy();
    expect(response.body.lead.name).toBe('Ada Buyer');
    expect(response.body.notice).toContain('local demo');
    expect(response.body.notice).toContain('No viewing request was sent');

    const lines = (await readFile(leadsPath, 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({
      id: response.body.lead.id,
      createdAt: response.body.lead.createdAt,
      name: 'Ada Buyer',
      email: 'ada@example.com',
      listingIds: ['fixture-family-home'],
      buyerBrief: 'Need a family home',
      chatSessionId: 'session-1',
    });
  });

  it('returns 400 for malformed JSON requests', async () => {
    const { app, leadsPath } = await createTestApp();
    const response = await request(app)
      .post('/api/leads')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);

    expect(response.body.error).toContain('Malformed JSON');
    expect(await fileExists(leadsPath)).toBe(false);
  });
});

async function createTestApp() {
  const directory = await mkdtemp(path.join(tmpdir(), 'property-agent-api-'));
  const leadsPath = path.join(directory, 'leads.jsonl');
  const app = createApp({ useOpenAI: false, leadStore: new LeadStore(leadsPath) });

  return { app, leadsPath };
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}
