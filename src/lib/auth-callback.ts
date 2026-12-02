/** Accept only local paths inside the requested portal. */
export function portalCallback(value: string | null, prefix: string | string[], fallback: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  try {
    const url = new URL(value, "https://sktech.local");
    if (url.origin !== "https://sktech.local") return fallback;
    const prefixes = Array.isArray(prefix) ? prefix : [prefix];
    return prefixes.some((item) => url.pathname === item || url.pathname.startsWith(`${item}/`))
      ? `${url.pathname}${url.search}${url.hash}`
      : fallback;
  } catch {
    return fallback;
  }
}
