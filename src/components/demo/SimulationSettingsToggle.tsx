"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SimulationSettingsToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/simulation-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: unknown } | null;
        throw new Error(typeof result?.error === "string" ? result.error : "Unable to change testing data mode.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to change testing data mode.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-[color:var(--color-foreground)]">
          {enabled ? "Defense simulation is active" : "Genuine data"}
        </p>
        <p className="mt-1 text-sm text-[color:var(--color-muted)]">
          {enabled ? "Synthetic statistics are shown separately from genuine records." : "Simulation data is off by default and isolated from registrations."}
        </p>
        {error ? <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-300">{error}</p> : null}
      </div>
      <button
        type="button"
        aria-pressed={enabled}
        disabled={busy}
        onClick={() => void toggle()}
        className="min-h-10 rounded-xl border border-[color:var(--color-glass-border)] bg-[color:var(--color-surface-elevated)] px-4 text-sm font-semibold text-[color:var(--color-foreground)] transition hover:border-[color:var(--color-accent)] disabled:opacity-60"
      >
        {busy ? "Updating..." : enabled ? "Turn simulation data off" : "Turn simulation data on"}
      </button>
    </div>
  );
}