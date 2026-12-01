import { createHash } from "node:crypto";

export class ApiError extends Error {
  status: number;
  declare values?: unknown;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
    ? error.code : undefined;
}

export function requireValue(ok: unknown, message: string): asserts ok {
  if (!ok) throw new ApiError(422, message);
}

export function validKey(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,88}$/.test(value);
}

export const derived = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
export const time = (value: unknown, fallback?: number) => {
  const ms = value ?? fallback;
  if (ms == null) return null;
  requireValue(typeof ms === "number" && Number.isFinite(ms) && ms >= 0 && ms <= 253402300799999, "日期无效");
  return new Date(ms).toISOString().slice(0, 23).replace("T", " ");
};
export const millis = (date: string | null | undefined) => date ? Date.parse(date.replace(" ", "T") + "Z") : null;
export const mapById = <Item extends { id: string }>(items: Item[]) => new Map(items.map(item => [item.id, item]));
