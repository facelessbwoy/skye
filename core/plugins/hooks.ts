// Skye hook execution — command/prompt/agent/http (simplified from utils/hooks.ts).
import { spawn } from "node:child_process";
import type { HookCommand, HookEvent, HooksSettings } from "../schemas/hooks.js";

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
    try { const r = await fetch(hook.url, { method: hook.method ?? "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }); return { ok: r.ok, output: await r.text() }; }
    catch (e) { return { ok: false, output: String(e) }; }
  }
  return { ok: true, output: "" };
}
export async function executePreToolHooks(settings: HooksSettings, toolName: string, input: Record<string, unknown>): Promise<HookResult[]> {
  const hooks = getMatchingHooks(settings, "PreToolUse", toolName);
  return Promise.all(hooks.map((h) => executeHook(h, { toolName, input })));
}
