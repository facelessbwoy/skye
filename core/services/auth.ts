// Skye auth — API key + OAuth refresh (from utils/auth.ts + services/oauth/*, trimmed).
export function getAnthropicApiKey(): string | null { return process.env.ANTHROPIC_API_KEY ?? null; }
export function hasApiKeyAuth(): boolean { return !!getAnthropicApiKey(); }
export async function refreshOAuthToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }> {
  const res = await fetch("https://console.example.com/oauth/token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refresh_token: refreshToken, grant_type: "refresh_token" }) });
  if (!res.ok) throw new Error(`OAuth refresh failed: ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  return { accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000 };
}
