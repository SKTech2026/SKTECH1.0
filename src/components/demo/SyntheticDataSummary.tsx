import type { getSyntheticSummary } from "@/lib/synthetic-officials-db";

type Summary = Awaited<ReturnType<typeof getSyntheticSummary>>;

export default function SyntheticDataSummary({
  summary,
  detail = false,
}: {
  summary: Summary;
  detail?: boolean;
}) {
  const maximumMonthlyCount = Math.max(1, ...summary.monthly.map((month) => month.count));
  const metrics = [
    ["Synthetic profiles", summary.total.toLocaleString()],
    ["Estimated positions", summary.denominator.toLocaleString()],
    ["Simulated coverage", `${(summary.coverage * 100).toFixed(1)}%`],
  ];

  return (
    <section aria-label="Synthetic defense data statistics" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-xs font-bold uppercase text-accent">Defense simulation</span>
        <span className="text-sm text-muted">Synthetic registration statistics · genuine totals remain unchanged</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {metrics.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-glass-border bg-surface px-4 py-3">
            <p className="text-xs font-semibold uppercase text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
          </div>
        ))}
      </div>
      {detail ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-xl border border-glass-border bg-surface p-4">
            <h3 className="text-sm font-semibold text-foreground">Municipality registration coverage</h3>
            <div className="mt-3 space-y-3">
              {summary.byMunicipality.map((row) => {
                const coverage = row.possible ? row.registered / row.possible : 0;
                return (
                  <div key={row.name}>
                    <div className="flex flex-wrap justify-between gap-x-3 text-sm text-foreground">
                      <span>{row.name}</span>
                      <span className="text-muted">{row.registered.toLocaleString()} / {row.possible.toLocaleString()} · {(coverage * 100).toFixed(1)}%</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-surface-elevated">
                      <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.min(100, coverage * 100)}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted">{row.barangays} canonical barangays</p>
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-xs font-medium text-accent">Barangay registrations</summary>
                      <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                        {row.barangayStats.map((barangay) => (
                          <div key={barangay.name} className="flex justify-between gap-2 text-xs">
                            <dt className="text-foreground">{barangay.name}</dt>
                            <dd className="shrink-0 text-muted">{barangay.registered.toLocaleString()} / 10</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="space-y-4">
            <div className="rounded-xl border border-glass-border bg-surface p-4">
              <h3 className="text-sm font-semibold text-foreground">Position distribution</h3>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                {summary.byPosition.map((row) => (
                  <div key={row.name} className="border-b border-glass-border pb-2">
                    <dt className="text-xs text-muted">{row.name.replaceAll("SK_", "").replaceAll("_", " ")}</dt>
                    <dd className="mt-1 font-semibold text-foreground">{row.count.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rounded-xl border border-glass-border bg-surface p-4">
              <h3 className="text-sm font-semibold text-foreground">Synthetic registration trends</h3>
              <div className="mt-3 flex h-24 items-end gap-1" aria-label="Monthly synthetic registrations">
                {summary.monthly.map((row) => <div key={row.month} title={`${row.month}: ${row.count}`} className="min-w-0 flex-1 rounded-t bg-accent" style={{ height: `${Math.max(4, row.count / maximumMonthlyCount * 100)}%` }} />)}
              </div>
              <p className="mt-1 flex justify-between text-xs text-muted"><span>{summary.monthly[0]?.month}</span><span>{summary.monthly.at(-1)?.month}</span></p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}