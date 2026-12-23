import { resolveNebiusBaseUrl } from "./nebius-core.js";

const CHECK_TIMEOUT_MS = 8000;

export type ApiKeyStatus = "ok" | "rejected" | "unknown";

/**
 * Ask Nebius whether it accepts a key. Only a 401 counts as rejected: any other
 * failure (offline, an outage, a custom endpoint without /models) says nothing
 * about the key, so callers must not block on "unknown".
 */
export async function checkNebiusApiKey(apiKey: string): Promise<ApiKeyStatus> {
  try {
    const res = await fetch(`${resolveNebiusBaseUrl()}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (res.status === 401) {
      return "rejected";
    }
    return res.ok ? "ok" : "unknown";
  } catch {
    return "unknown";
  }
}
