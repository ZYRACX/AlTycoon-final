// A small fixed-window counter for one api instance. No dependency.
// The app runs as one instance today (docs/architecture.md §7). If a second one
// is added, move this to Redis and write a decision note.
//
// See SECURITY_BUGS_REPORT.md H1.

type Window = { count: number; resetAt: number };

const MAX_KEYS = 10_000;

export class RateLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  // Counts one hit and says if it is allowed. `retryAfterS` is 0 when allowed.
  hit(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterS: number } {
    const now = this.now();
    const window = this.windows.get(key);

    if (!window || window.resetAt <= now) {
      this.sweep(now);
      if (this.windows.size >= MAX_KEYS && !this.windows.has(key)) {
        const oldest = this.windows.keys().next().value as string | undefined;
        if (oldest !== undefined) this.windows.delete(oldest);
      }
      this.windows.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterS: 0 };
    }

    if (window.count >= limit) {
      return { allowed: false, retryAfterS: Math.ceil((window.resetAt - now) / 1000) };
    }

    window.count += 1;
    return { allowed: true, retryAfterS: 0 };
  }

  reset(key: string): void {
    this.windows.delete(key);
  }

  // Keeps the map small when many addresses come and go.
  private sweep(now: number): void {
    if (this.windows.size < MAX_KEYS) return;
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}

// A short-lived counter that locks a name for a while after too many failures.
export class FailureLockout {
  private readonly entries = new Map<string, { failures: number; lockedUntil: number }>();

  constructor(
    private readonly maxFailures: number,
    private readonly lockoutMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  lockedFor(key: string): number {
    const entry = this.entries.get(key);
    if (!entry) return 0;
    const left = entry.lockedUntil - this.now();
    if (left <= 0) return 0;
    return Math.ceil(left / 1000);
  }

  recordFailure(key: string): void {
    const now = this.now();
    const entry = this.entries.get(key);
    // A lock that is over starts a fresh count. A lock that is still on is kept.
    const lockExpired = entry !== undefined && entry.lockedUntil !== 0 && entry.lockedUntil <= now;
    if (!entry || lockExpired) {
      this.sweep(now);
      if (this.entries.size >= MAX_KEYS && !this.entries.has(key)) {
        const oldest = this.entries.keys().next().value as string | undefined;
        if (oldest !== undefined) this.entries.delete(oldest);
      }
      this.entries.set(key, { failures: 1, lockedUntil: 0 });
      return;
    }
    entry.failures += 1;
    if (entry.failures >= this.maxFailures) {
      entry.lockedUntil = now + this.lockoutMs;
      entry.failures = 0;
    }
    this.sweep(now);
  }

  clearFailures(key: string): void {
    this.entries.delete(key);
  }

  private sweep(now: number): void {
    if (this.entries.size < MAX_KEYS) return;
    for (const [key, entry] of this.entries) {
      if (
        entry.lockedUntil <= now &&
        (entry.lockedUntil === 0 || now - entry.lockedUntil >= this.lockoutMs)
      ) {
        this.entries.delete(key);
      }
    }
  }
}
