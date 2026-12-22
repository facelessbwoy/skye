// Skye transcript — JSONL per session (from utils/sessionStorage.ts).
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Message } from "../schemas/message.js";

export function getTranscriptPath(sessionId: string, base = process.env.SKYE_TRANSCRIPTS ?? ".skye/transcripts"): string { return join(base, `${sessionId}.jsonl`); }
export async function recordTranscript(sessionId: string, messages: Message[]): Promise<void> {
  const p = getTranscriptPath(sessionId);
  await mkdir(join(p, ".."), { recursive: true });
  const lines = messages.map((m) => JSON.stringify({ ...m, sessionId })).join("\n") + "\n";
  await appendFile(p, lines, "utf8");
}
export async function readTranscript(sessionId: string): Promise<Message[]> {
  try { const raw = await readFile(getTranscriptPath(sessionId), "utf8"); return raw.split("\n").filter(Boolean).map((l) => JSON.parse(l) as Message); } catch { return []; }
}
