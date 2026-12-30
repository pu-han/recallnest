export type MemoryScope = string;

export interface MemoryRecord {
  [key: string]: any;
  id?: string;
  scope?: MemoryScope;
  kind?: string;
  content?: string;
  tags?: string[];
  source?: { origin?: string };
  importance?: number;
  createdAt?: number;
  updatedAt?: number;
  lastAccessedAt?: number;
  accessCount?: number;
  expiredAt?: number;
  supersedes?: string;
  generation?: number;
}

export interface MemorySaveInput {
  [key: string]: any;
  content: string;
  scope?: MemoryScope;
  kind?: string;
  memoryType?: string;
  tags?: string[];
  importance?: number;
  source?: { origin?: string };
  supersedes?: string;
  expiresAt?: number;
  ttlMs?: number;
  triggers?: string[];
  profile?: unknown;
  reflection?: unknown;
  scopeDescription?: string;
  scopeRule?: string;
  agent?: unknown;
}

export interface MemoryQuery {
  [key: string]: any;
  text: string;
  scope?: MemoryScope;
  scopes?: MemoryScope[];
  topK?: number;
  recallN?: number;
  signal?: AbortSignal;
}

export interface MemoryHit {
  [key: string]: any;
  record: MemoryRecord;
  score: number;
  graphExpanded?: boolean;
}

export interface MemoryListInput {
  [key: string]: any;
  scopes?: MemoryScope[];
  kind?: string;
  limit?: number;
}

export interface MemoryServiceApi {}
