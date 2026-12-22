// Skye auth — API key (SDK credential) + OAuth refresh against configured endpoints.
// No placeholder URLs: OAuth requires SKYE_OAUTH_TOKEN_URL to be set.
export function getAnthropicApiKey(): string | null { return process.env.ANTHROPIC_API_KEY ?? null; }
export function hasApiKeyAuth(): boolean { return !!getAnthropicApiKey(); }
export function getOAuthConfig(): { tokenUrl: string; clientId: string; clientSecret?: string } | null {
  const tokenUrl = process.env.SKYE_OAUTH_TOKEN_URL;
  const clientId = process.env.SKYE_OAUTH_CLIENT_ID;
  if (!tokenUrl || !clientId) return null;
  return { tokenUrl, clientId, clientSecret: process.env.SKYE_OAUTH_CLIENT_SECRET };
}
export async function refreshOAuthToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }> {
  const cfg = getOAuthConfig();
  if (!cfg) throw new Error("OAuth not configured: set SKYE_OAUTH_TOKEN_URL and SKYE_OAUTH_CLIENT_ID");
  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: refreshToken, grant_type: "refresh_token", client_id: cfg.clientId, ...(cfg.clientSecret ? { client_secret: cfg.clientSecret } : {}) }),
  });
  if (!res.ok) throw new Error(`OAuth refresh failed: ${res.status} ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  return { accessToken: j.access_token, expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000 };
}
