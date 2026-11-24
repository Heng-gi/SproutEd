import { createHash } from "node:crypto";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireValue(ok, message) {
  if (!ok) throw new ApiError(422, message);
}
export function validKey(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,88}$/.test(value);
}
export const derived = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
export const time = (value, fallback) => {
  const ms = value ?? fallback;
  if (ms == null) return null;
  requireValue(typeof ms === "number" && Number.isFinite(ms) && ms >= 0 && ms <= 253402300799999, "日期无效");
  return new Date(ms).toISOString().slice(0, 23).replace("T", " ");
};
export const millis = (date) => (date ? Date.parse(date.replace(" ", "T") + "Z") : null);
export const mapById = (items) => new Map(items.map((item) => [item.id, item]));
