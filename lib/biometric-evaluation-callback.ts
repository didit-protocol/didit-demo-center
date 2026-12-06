/**
 * Where a run's hosted flow returns. Always this site's own address, except
 * when developing on this machine, where the local origin holds the run's
 * read token. Never derived from forwarded headers. No `@/` imports.
 */
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1"];

export function callbackOrigin(input: {
  nodeEnv: string | undefined;
  hostname: string;
  requestOrigin: string;
  siteOrigin: string;
}): string {
  return input.nodeEnv !== "production" && LOCAL_HOSTS.includes(input.hostname)
    ? input.requestOrigin
    : input.siteOrigin;
}
