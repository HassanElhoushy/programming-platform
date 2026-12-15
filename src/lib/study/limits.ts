export const USER_MESSAGE_MAX = 1500;
export const DEFAULT_DAILY_LIMIT = 15;
export const DEFAULT_HISTORY = 10;
export const DEFAULT_MAX_OUTPUT = 700;

export function clampInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function dailyLimitFrom(raw: string | undefined): number {
  return clampInt(raw, DEFAULT_DAILY_LIMIT, 1, 100);
}

export function historyLimitFrom(raw: string | undefined): number {
  return clampInt(raw, DEFAULT_HISTORY, 2, 20);
}

export function maxOutputFrom(raw: string | undefined): number {
  return clampInt(raw, DEFAULT_MAX_OUTPUT, 200, 2000);
}
