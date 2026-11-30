export default function EventKioskMockPreview() {
  return (
    <main className="min-w-0 space-y-5 pb-[env(safe-area-inset-bottom)]">
      <header className="rounded-3xl border border-glass-border bg-surface p-4 shadow-xl sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">SKTECH · Event Kiosk</p>
        <h1 className="mt-3 text-2xl font-bold text-foreground sm:text-3xl">Municipal Event Kiosk</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">Preview the staff kiosk layout with synthetic event information.</p>
        <p role="status" className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-900 dark:text-amber-200">
          Visual preview only. Camera, location, verification, and attendance controls are disabled. No records are submitted.
        </p>
      </header>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <section aria-label="Kiosk controls" className="min-w-0 rounded-2xl border border-glass-border bg-surface p-3 shadow-xl sm:p-5">
          <div role="img" aria-label="Synthetic mock camera feed with a simple silhouette" className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-glass-border bg-gradient-to-br from-slate-900 via-blue-950 to-slate-800 sm:aspect-video">
            <div className="h-32 w-32 rounded-full bg-slate-500/70 shadow-[0_110px_0_50px_rgba(100,116,139,0.65)] sm:h-40 sm:w-40" />
            <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-black/70 px-3 py-1 text-xs font-semibold text-white">Mock camera · offline</span>
            <span className="absolute bottom-4 left-4 rounded bg-black/70 px-3 py-1 text-xs font-bold tracking-wide text-white">SYNTHETIC CAMERA FEED</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {["Start Camera", "Start Auto Scan", "Scan Once", "Fullscreen"].map((label) => (
              <button key={label} type="button" disabled className="inline-flex min-h-11 items-center justify-center rounded-lg border border-glass-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-foreground opacity-70">{label}</button>
            ))}
          </div>
          <div className="mt-5 rounded-xl border border-glass-border bg-surface-elevated/40 p-4">
            <label htmlFor="mock-kiosk-event" className="block text-sm font-semibold text-foreground">Event for attendance</label>
            <p id="mock-kiosk-event-help" className="mt-1 text-xs leading-5 text-muted">Synthetic event for layout review. The real kiosk lists events available to your staff account.</p>
            <select id="mock-kiosk-event" aria-describedby="mock-kiosk-event-help" disabled defaultValue="synthetic-event" className="mt-3 min-h-11 w-full min-w-0 rounded-lg border border-glass-border bg-surface px-3 text-sm text-foreground opacity-70">
              <option value="synthetic-event">Sample Municipal Youth Event · synthetic</option>
            </select>
            <fieldset className="mt-4" disabled>
              <legend className="text-sm font-semibold text-foreground">Attendance action</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label className="flex min-h-11 items-center justify-center rounded-lg border border-accent bg-accent/10 px-3 text-sm font-semibold text-foreground opacity-70"><input type="radio" name="mock-attendance-action" defaultChecked className="mr-2" />Time in</label>
                <label className="flex min-h-11 items-center justify-center rounded-lg border border-glass-border px-3 text-sm font-semibold text-muted opacity-70"><input type="radio" name="mock-attendance-action" className="mr-2" />Time out</label>
              </div>
            </fieldset>
          </div>
          <div className="mt-4 rounded-xl border border-cyan-300/25 bg-cyan-500/5 p-4">
            <p className="text-sm font-semibold text-foreground">Check device location (optional)</p>
            <p className="mt-1 text-xs leading-5 text-muted">Location is off in this preview. The real kiosk asks for permission only if you choose to check it.</p>
            <button type="button" disabled className="mt-3 min-h-11 rounded-lg border border-cyan-300/40 px-4 py-2 text-sm font-semibold text-foreground opacity-70">Check location</button>
          </div>
          <p role="status" className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">Sample success notification: attendance recorded (visual example only).</p>
          <p role="alert" className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">Sample error notification: check the selected event (visual example only).</p>
        </section>
        <aside className="min-w-0 space-y-4 rounded-2xl border border-glass-border bg-surface p-5 shadow-xl">
          <section className="rounded-xl border border-glass-border bg-surface-elevated/50 p-4"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">Latest Match</p><p className="mt-3 text-sm text-muted">No match. This preview does not verify anyone.</p></section>
          <section className="rounded-xl border border-glass-border bg-surface-elevated/50 p-4"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">Attendance Status</p><p className="mt-3 text-sm text-muted">No attendance submitted.</p></section>
          <p className="text-xs leading-5 text-muted">Privacy: this preview uses generated shapes and event labels. It captures no camera image, location, or personal information.</p>
        </aside>
      </div>
    </main>
  );
}
