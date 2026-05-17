import { appendFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Lead } from '../../shared/types';

const packageName = 'document-search-property-agent';
const defaultLeadsPath = path.join(resolvePackageRoot(), 'data/generated/leads.jsonl');

export class LeadStore {
  constructor(private readonly filePath = defaultLeadsPath) {}

  async add(input: Omit<Lead, 'id' | 'createdAt'>): Promise<Lead> {
    const lead: Lead = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      ...input,
    };

    await mkdir(path.dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, `${JSON.stringify(lead)}\n`, 'utf8');

    return lead;
  }
}

function resolvePackageRoot(): string {
  for (const candidate of packageRootCandidates(process.cwd())) {
    if (isDemoPackageRoot(candidate)) return candidate;
  }

  throw new Error(`Could not resolve ${packageName} package root`);
}

function packageRootCandidates(startDirectory: string): string[] {
  const candidates: string[] = [];
  let current = path.resolve(startDirectory);

  while (true) {
    candidates.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  candidates.push(path.join(path.resolve(startDirectory), 'demos/document-search-property-agent'));
  return candidates;
}

function isDemoPackageRoot(directory: string): boolean {
  const packageJsonPath = path.join(directory, 'package.json');
  if (!existsSync(packageJsonPath)) return false;

  try {
    return JSON.parse(readFileSync(packageJsonPath, 'utf8')).name === packageName;
  } catch {
    return false;
  }
}
