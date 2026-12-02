import { notFound } from "./admin/http";
import { getServerConfig } from "./config";

/** Returns a 404 response while suggestions are off, and undefined while they are on. */
export function refuseWhenSuggestionsOff(enabled: boolean): Response | undefined {
  return enabled ? undefined : notFound();
}

/** Guards a suggestion route with the configured flag. */
export function suggestionsGuard(): Response | undefined {
  return refuseWhenSuggestionsOff(getServerConfig().suggestionsEnabled);
}
