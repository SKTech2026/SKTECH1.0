"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

export default function SimulationToolbar({ enabled, role }: { enabled: boolean; role: "ADMIN" | "STAFF" }) {
  const pathname = usePathname();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = role === "ADMIN" ? "/dashboard/admin" : "/dashboard/staff";
  const supported = pathname === base || pathname === `${base}/analytics` || pathname === `${base}/profiling` ||
    (role === "ADMIN" && pathname === `${base}/analytics/provincial`);
  if (!supported) return null;

  async function toggle() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/simulation-mode", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }), cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: unknown } | null;
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to change simulation mode.");
      }
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to change simulation mode."); }
    finally { setBusy(false); }
  }

  return <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-glass-border bg-surface px-4 py-3 text-sm text-foreground">
    <div><span className="font-semibold">{enabled ? "Simulation view" : "Genuine records"}</span>
      <span className="ml-2 text-muted">{enabled ? "Fictional registrations · Read only" : "Production statistics"}</span></div>
    <button type="button" aria-pressed={enabled} disabled={busy} onClick={() => void toggle()}
      className="min-h-10 rounded-lg border border-accent/40 bg-accent/10 px-4 font-semibold text-accent disabled:opacity-60">
      {busy ? "Switching…" : enabled ? "Return to genuine data" : "Enable simulation view"}
    </button>
    {error ? <p role="alert" className="w-full text-red-600 dark:text-red-300">{error}</p> : null}
  </div>;
}
