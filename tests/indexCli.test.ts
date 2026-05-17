import { describe, expect, it } from 'vitest';
import { parseIndexArgs } from '../src/server/index-listings';

describe('index listings CLI args', () => {
  it('parses required source and input arguments with defaults', () => {
    expect(parseIndexArgs(['--source', 'zoopla', '--input', 'data/fixtures/zoopla-sample.csv'])).toMatchObject({
      source: 'zoopla',
      inputPath: 'data/fixtures/zoopla-sample.csv',
      outputDir: expect.stringContaining('data/generated'),
      embedding: 'deterministic',
    });
  });

  it('parses explicit output and OpenAI embedding mode', () => {
    expect(
      parseIndexArgs([
        '--source',
        'trulia',
        '--input',
        'feed.jsonl',
        '--out',
        '/tmp/property-index',
        '--embedding',
        'openai',
      ]),
    ).toEqual({
      source: 'trulia',
      inputPath: 'feed.jsonl',
      outputDir: '/tmp/property-index',
      embedding: 'openai',
    });
  });

  it('rejects missing or invalid arguments', () => {
    expect(() => parseIndexArgs(['--source', 'zoopla'])).toThrow('Missing --input');
    expect(() => parseIndexArgs(['--source', 'rightmove', '--input', 'feed.csv'])).toThrow('Invalid --source');
    expect(() =>
      parseIndexArgs(['--source', 'zoopla', '--input', 'feed.csv', '--embedding', 'voyage']),
    ).toThrow('Invalid --embedding');
  });
});
