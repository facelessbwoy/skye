// Skye provider errors — status classification for retry decisions upstream.
export class ProviderError extends Error {
  constructor(message: string, readonly status?: number, readonly retryable = false) {
    super(message);
    this.name = "ProviderError";
  }
}
export function isRetryableStatus(status: number): boolean { return status === 429 || status >= 500; }
export function providerHttpError(provider: string, what: string, res: Response, body: string): ProviderError {
  return new ProviderError(`${provider} ${what} failed: HTTP ${res.status} ${body.slice(0, 500)}`, res.status, isRetryableStatus(res.status));
}
