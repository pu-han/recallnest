export interface ErrorStat {
  op: string;
  count: number;
  lastMessage: string;
  lastAt: number;
}
const stats = new Map<string, ErrorStat>();
const warned = new Set<string>();
let total = 0;
function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}
export function noteError(op: string, error: unknown): void {
  try {
    total += 1;
    const existing = stats.get(op);
    const message = describe(error);
    if (existing === undefined) stats.set(op, { op, count: 1, lastMessage: message, lastAt: Date.now() });
    else {
      existing.count += 1;
      existing.lastMessage = message;
      existing.lastAt = Date.now();
    }
    if (!warned.has(op)) {
      warned.add(op);
      console.warn(`[dsh-memory] 已忽略的错误 ${op}: ${message}`);
    }
  } catch {
    void error;
  }
}
export function errorStats(): { total: number; ops: ErrorStat[] } {
  return { total, ops: [...stats.values()].sort((a, b) => b.count - a.count) };
}
export function resetErrorStats(): void {
  stats.clear();
  warned.clear();
  total = 0;
}
