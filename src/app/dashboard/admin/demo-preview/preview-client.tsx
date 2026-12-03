"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type RecordRow = { id: string; name: string; municipality: string; barangay: string; position: string; registeredAt: string };
type Preview = {
  total: number; denominator: number; coverage: number;
  byMunicipality: { name: string; barangays: number; registered: number; possible: number; barangayStats: { name: string; registered: number }[] }[];
  byPosition: { name: string; count: number }[];
  monthly: { month: string; count: number }[];
  filters: { municipalities: string[]; barangays: string[]; positions: string[] };
  directory: { records: RecordRow[]; total: number; page: number; pages: number; pageSize: number };
};

const positionLabel: Record<string, string> = {
  SK_CHAIRPERSON: "SK Chairperson", SK_COUNCILOR: "SK Kagawad",
  SK_SECRETARY: "SK Secretary", SK_TREASURER: "SK Treasurer",
};
const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900";

export default function DemoPreviewClient({ genuineOfficialCount }: { genuineOfficialCount: number }) {
  const [enabled, setEnabled] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");
  const [position, setPosition] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (municipality) params.set("municipality", municipality);
    if (barangay) params.set("barangay", barangay);
    if (position) params.set("position", position);
    if (search.trim()) params.set("search", search.trim());
    const timer = window.setTimeout(() => {
      fetch(`/api/admin/demo-preview?${params}`, { signal: controller.signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error(response.status === 403 ? "Administrator access is required." : "Unable to load the demonstration preview.");
          return response.json() as Promise<Preview>;
        })
        .then((data) => { setPreview(data); setLoading(false); setError(""); })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setError(cause instanceof Error ? cause.message : "Unable to load the demonstration preview.");
          setLoading(false);
        });
    }, search ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [enabled, municipality, barangay, position, search, page]);

  const selectedMunicipality = useMemo(() => preview?.byMunicipality.find((row) => row.name === municipality), [preview, municipality]);
  const maxTrend = Math.max(1, ...(preview?.monthly.map((row) => row.count) ?? []));

  function disable() {
    setEnabled(false); setPreview(null); setError(""); setLoading(false);
    setMunicipality(""); setBarangay(""); setPosition(""); setSearch(""); setPage(1);
  }

  return <div className="space-y-6 text-slate-900 dark:text-slate-100">
    <section className={card}>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700 dark:text-blue-300">Administrator workspace</p>
      <h1 className="mt-2 text-3xl font-bold">Capstone demonstration preview</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">Explore a generated province-wide dataset in this page only. Production records, reports, credentials, and database tables remain unchanged.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {enabled ? <button type="button" onClick={disable} className="min-h-11 rounded-lg bg-slate-800 px-5 font-semibold text-white hover:bg-slate-700">Disable demonstration mode</button>
          : <button type="button" onClick={() => { setLoading(true); setEnabled(true); }} className="min-h-11 rounded-lg bg-blue-800 px-5 font-semibold text-white hover:bg-blue-700">Enable demonstration mode</button>}
        <Link href="/dashboard/admin" onClick={disable} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-5 font-semibold dark:border-slate-600">Return to genuine dashboard</Link>
      </div>
    </section>

    {!enabled ? <section className={card}><h2 className="text-lg font-semibold">Genuine production mode</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Demonstration data is off. The production registry currently contains {genuineOfficialCount.toLocaleString()} officials. Use the regular dashboard, official directory, and reports for genuine records.</p></section> : null}
    {enabled ? <>
      <div role="status" className="rounded-xl border border-amber-400 bg-amber-100 px-5 py-4 font-bold text-amber-950">Demonstration mode · Synthetic profiles only · Not actual registrations</div>
      {error ? <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">{error}</p> : null}
      {loading && !preview ? <p className={card}>Preparing the demonstration preview…</p> : null}
      {preview ? <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Simulated provincial overview">
          {[["Simulated officials", preview.total.toLocaleString()], ["Estimated positions", preview.denominator.toLocaleString()], ["Simulated coverage", `${(preview.coverage * 100).toFixed(1)}%`], ["Genuine officials (separate)", genuineOfficialCount.toLocaleString()]].map(([label, value]) =>
            <div key={label} className={card}><p className="text-sm text-slate-500 dark:text-slate-300">{label}</p><p className="mt-2 text-3xl font-bold text-blue-800 dark:text-blue-200">{value}</p></div>)}
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <div className={card}><h2 className="text-lg font-bold">Municipality registration coverage</h2><p className="mb-5 text-sm text-slate-500 dark:text-slate-300">Simulated officials ÷ ten estimated positions per barangay</p>
            <div className="max-h-[420px] space-y-3 overflow-auto pr-2">{preview.byMunicipality.map((row) => <div key={row.name}>
              <div className="flex justify-between gap-3 text-sm"><span>{row.name}</span><span>{row.registered} / {row.possible} · {Math.round(row.registered / row.possible * 100)}%</span></div>
              <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-700"><div className="h-full rounded-full bg-blue-700" style={{ width: `${row.registered / row.possible * 100}%` }} /></div>
            </div>)}</div></div>
          <div className="space-y-5"><div className={card}><h2 className="text-lg font-bold">Position distribution</h2><div className="mt-4 space-y-3">{preview.byPosition.map((row) => <div key={row.name} className="flex justify-between border-b border-slate-100 pb-2 text-sm dark:border-slate-700"><span>{positionLabel[row.name]}</span><strong>{row.count.toLocaleString()}</strong></div>)}</div></div>
            <div className={card}><h2 className="text-lg font-bold">Registration trend</h2><p className="text-sm text-slate-500 dark:text-slate-300">Fictional dates for demonstration</p><div className="mt-5 flex h-36 items-end gap-1" aria-label="Monthly synthetic registration trend">{preview.monthly.map((row) => <div key={row.month} title={`${row.month}: ${row.count}`} className="min-w-0 flex-1 rounded-t bg-amber-500" style={{ height: `${Math.max(3, row.count / maxTrend * 100)}%` }} />)}</div><p className="mt-2 flex justify-between text-xs text-slate-500"><span>{preview.monthly[0]?.month}</span><span>{preview.monthly.at(-1)?.month}</span></p></div>
          </div>
        </section>

        <section className={card}><h2 className="text-lg font-bold">Barangay statistics</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-300">Choose a municipality to inspect its canonical barangays.</p>
          {selectedMunicipality ? <div className="mt-4 grid max-h-56 gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3">{selectedMunicipality.barangayStats.map((row) => <div key={row.name} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800"><span>{row.name}</span><strong>{row.registered} / 10</strong></div>)}</div> : <p className="mt-4 text-sm">Select a municipality below.</p>}</section>

        <section className={card}><h2 className="text-lg font-bold">Synthetic SK official directory</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-300">Read-only preview. No IDs, credentials, or verification actions are available.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm font-semibold">Municipality<select value={municipality} onChange={(event) => { setMunicipality(event.target.value); setBarangay(""); setPage(1); }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900"><option value="">All municipalities</option>{preview.filters.municipalities.map((name) => <option key={name}>{name}</option>)}</select></label>
            <label className="text-sm font-semibold">Barangay<select value={barangay} disabled={!municipality} onChange={(event) => { setBarangay(event.target.value); setPage(1); }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 disabled:opacity-50"><option value="">All barangays</option>{preview.filters.barangays.map((name) => <option key={name}>{name}</option>)}</select></label>
            <label className="text-sm font-semibold">Position<select value={position} onChange={(event) => { setPosition(event.target.value); setPage(1); }} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900"><option value="">All positions</option>{preview.filters.positions.map((name) => <option value={name} key={name}>{positionLabel[name]}</option>)}</select></label>
            <label className="text-sm font-semibold">Search<input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name or location" className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900" /></label>
          </div>
          <p className="mt-4 text-sm" aria-live="polite">{preview.directory.total.toLocaleString()} matching fictional profiles</p>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700"><th className="p-3">Name</th><th className="p-3">Position</th><th className="p-3">Municipality</th><th className="p-3">Barangay</th><th className="p-3">Fictional registration</th></tr></thead><tbody>{preview.directory.records.map((row) => <tr key={row.id} className="border-b border-slate-100 dark:border-slate-800"><td className="p-3 font-medium">{row.name}</td><td className="p-3">{positionLabel[row.position]}</td><td className="p-3">{row.municipality}</td><td className="p-3">{row.barangay}</td><td className="p-3">{row.registeredAt}</td></tr>)}</tbody></table></div>
          <div className="mt-4 flex items-center justify-between gap-3 text-sm"><button type="button" disabled={preview.directory.page <= 1 || loading} onClick={() => { setLoading(true); setPage((value) => value - 1); }} className="min-h-10 rounded-lg border px-4 disabled:opacity-40">Previous</button><span>Page {preview.directory.page} of {preview.directory.pages}</span><button type="button" disabled={preview.directory.page >= preview.directory.pages || loading} onClick={() => { setLoading(true); setPage((value) => value + 1); }} className="min-h-10 rounded-lg border px-4 disabled:opacity-40">Next</button></div>
        </section>
      </> : null}
    </> : null}
  </div>;
}
