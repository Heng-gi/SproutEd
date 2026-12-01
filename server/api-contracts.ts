import type { IncomingMessage, ServerResponse } from "node:http";

export type ApiHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;
export type JsonObject = Record<string, unknown>;
export type HealthResponse = { status: "ok"; database: "postgresql" };
export type AccountResponse = { id: string; username: string };
export type SessionResponse = { user: string | null; username: string | null };
export type SessionIdentity = AccountResponse & { session_version: number };
export type WorkspaceMutation = { version: number; mutation: string; changes: unknown };
export type WorkspaceVersion = { version: number };
export type PreviewOptions = { retry?: boolean; warm?: boolean };
export type PreviewResponse = { status: "queued" | "converting" };
export type ApiErrorResponse = { error: string; values?: unknown };
