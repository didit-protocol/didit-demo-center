/**
 * Where a run's hosted flow returns. Always this site's own address, except
 * when developing on this machine, where the loopback origin the tester used
 * holds the run's read token. That origin comes from the `Host` header and only
 * when it is exactly a loopback host (with an optional port); forwarded
 * headers are never read. No `@/` imports.
 */
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;

export function callbackOrigin(input: {
  nodeEnv: string | undefined;
  hostHeader: string | null | undefined;
  siteOrigin: string;
}): string {
  const host = (input.hostHeader || "").trim().toLowerCase();

  return input.nodeEnv !== "production" && LOOPBACK_HOST.test(host)
    ? `http://${host}`
    : input.siteOrigin;
}
