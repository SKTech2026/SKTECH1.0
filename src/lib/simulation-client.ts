export async function clearSimulationCookie(): Promise<void> {
  try {
    await fetch("/api/simulation-mode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }),
      cache: "no-store",
      keepalive: true,
    });
  } catch {
    // Logout must continue even if the cookie-clear request cannot complete.
  }
}