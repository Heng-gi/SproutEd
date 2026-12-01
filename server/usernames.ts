export function normalizeUsername(value: unknown) {
  return typeof value === "string" ? value.normalize("NFKC").trim() : "";
}

export const isUsername = (name: string) => /^[\p{L}\p{N}._-]{1,32}$/u.test(name);
