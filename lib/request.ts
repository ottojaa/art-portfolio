/** The visitor's address. Behind a reverse proxy, CLIENT_IP_HEADER names the header it sets (e.g. x-real-ip). */
export function clientIp(headers: Headers): string {
  const named = process.env.CLIENT_IP_HEADER;
  const value = named ? headers.get(named) : headers.get("x-forwarded-for")?.split(",").at(-1);
  return value?.trim() || "unknown";
}

/** A state-changing request must come from this site's own pages. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const isProduction = () => process.env.NODE_ENV === "production";
