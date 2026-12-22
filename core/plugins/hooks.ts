// Skye hook execution — command/prompt/agent/http hooks (from utils/hooks.ts).
// command + http run for real; prompt/agent report unsupported instead of silently succeeding.
import { spawn } from "node:child_process";
import type { HookCommand, HooksSettings } from "../schemas/hooks.js";
import type { HookEvent } from "../entrypoints/agentSdkTypes.js";

export type HookResult = { ok: boolean; output: string; blockingError?: string };
export function getMatchingHooks(settings: HooksSettings, event: HookEvent, toolName?: string): HookCommand[] {
  const matchers = settings[event] ?? [];
  const out: HookCommand[] = [];
  for (const m of matchers) { if (!m.matcher || !toolName || m.matcher === toolName || m.matcher === "*") out.push(...m.hooks); }
  return out;
}
export async function executeHook(hook: HookCommand, input: Record<string, unknown>): Promise<HookResult> {
  if (hook.type === "command") {
    return new Promise<HookResult>((resolve) => {
      const child = spawn("bash", ["-lc", hook.command], { stdio: ["pipe", "pipe", "pipe"] });
      const timeout = setTimeout(() => { child.kill("SIGKILL"); resolve({ ok: false, output: "hook timeout", blockingError: "hook timeout" }); }, (hook.timeout ?? 30) * 1000);
      let out = ""; let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("close", (code) => { clearTimeout(timeout); if (code === 0) resolve({ ok: true, output: out }); else resolve({ ok: false, output: out + err, blockingError: err || `exit ${code}` }); });
      child.on("error", (e) => { clearTimeout(timeout); resolve({ ok: false, output: String(e), blockingError: String(e) }); });
      child.stdin.write(JSON.stringify(input)); child.stdin.end();
    });
  }
  if (hook.type === "http") {
    try {
      const res = await fetch(hook.url, { method: (hook as any).method ?? "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
      const text = await res.text();
      if (!res.ok) return { ok: false, output: text, blockingError: `http hook ${res.status}` };
      return { ok: true, output: text };
    } catch (e) { return { ok: false, output: String(e), blockingError: String(e) }; }
  }
  return { ok: false, output: "", blockingError: `hook type '${hook.type}' is not supported by this Skye build` };
}
export async function executeHooks(settings: HooksSettings, event: HookEvent, payload: Record<string, unknown>, toolName?: string): Promise<HookResult[]> {
  const hooks = getMatchingHooks(settings, event, toolName);
  return Promise.all(hooks.map((h) => executeHook(h, payload)));
}
export async function executePreToolHooks(settings: HooksSettings, toolName: string, input: Record<string, unknown>): Promise<HookResult[]> {
  return executeHooks(settings, "PreToolUse", { toolName, input }, toolName);
}
export async function executePostToolHooks(settings: HooksSettings, toolName: string, input: Record<string, unknown>, output: string): Promise<HookResult[]> {
  return executeHooks(settings, "PostToolUse", { toolName, input, output }, toolName);
}
