"use client";

import { useEffect, useState } from "react";

type DirectoryResponse = {
  directory: { records: { id: string; name: string; municipality: string; barangay: string; position: string; registeredAt: string }[]; total: number; page: number; pages: number };
  filters: { municipalities: string[]; barangays: string[]; positions: string[] };
};

const positionNames: Record<string, string> = {
  SK_CHAIRPERSON: "SK Chairperson",
  SK_COUNCILOR: "SK Kagawad",
  SK_SECRETARY: "SK Secretary",
  SK_TREASURER: "SK Treasurer",
};

export default function SyntheticOfficialDirectory() {
  const [data, setData] = useState<DirectoryResponse | null>(null);
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");
  const [position, setPosition] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page) });
    if (municipality) params.set("municipality", municipality);
    if (barangay) params.set("barangay", barangay);
    if (position) params.set("position", position);
    if (search.trim()) params.set("search", search.trim());
    const timer = window.setTimeout(() => {
      fetch(`/api/admin/demo-preview?${params}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          const result = await response.json() as DirectoryResponse | { error?: string };
          if (!response.ok || !("directory" in result)) throw new Error("error" in result ? result.error : "Unable to load testing profiles.");
          setData(result);
          setError("");
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load testing profiles.");
        });
    }, search ? 200 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [municipality, barangay, position, search, page]);

  return (
    <section className="space-y-4 rounded-2xl border border-glass-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-semibold text-foreground">Synthetic testing profiles</h3>
        <span className="rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-xs font-bold uppercase text-accent">Not genuine registrations</span>
      </div>
      {error ? <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p> : null}
      {data ? <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data.filters.municipalities.length > 1 ? <label className="text-sm font-medium text-foreground">Municipality<select value={municipality} onChange={(event) => { setMunicipality(event.target.value); setBarangay(""); setPage(1); }} className="mt-1 min-h-10 w-full rounded-lg border border-glass-border bg-surface px-3 text-foreground"><option value="">All municipalities</option>{data.filters.municipalities.map((name) => <option key={name}>{name}</option>)}</select></label> : null}
          <label className="text-sm font-medium text-foreground">Barangay<select value={barangay} disabled={!municipality && data.filters.municipalities.length > 1} onChange={(event) => { setBarangay(event.target.value); setPage(1); }} className="mt-1 min-h-10 w-full rounded-lg border border-glass-border bg-surface px-3 text-foreground disabled:opacity-50"><option value="">All barangays</option>{data.filters.barangays.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="text-sm font-medium text-foreground">Position<select value={position} onChange={(event) => { setPosition(event.target.value); setPage(1); }} className="mt-1 min-h-10 w-full rounded-lg border border-glass-border bg-surface px-3 text-foreground"><option value="">All positions</option>{data.filters.positions.map((name) => <option value={name} key={name}>{positionNames[name]}</option>)}</select></label>
          <label className="text-sm font-medium text-foreground">Search<input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name or location" className="mt-1 min-h-10 w-full rounded-lg border border-glass-border bg-surface px-3 text-foreground" /></label>
        </div>
        <p className="text-sm text-muted" aria-live="polite">{data.directory.total.toLocaleString()} testing records</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-glass-border text-muted"><tr>{["Name", "Position", "Municipality", "Barangay", "Simulated date"].map((label) => <th key={label} className="px-3 py-2 font-semibold">{label}</th>)}</tr></thead>
            <tbody>{data.directory.records.map((record) => <tr key={record.id} className="border-b border-glass-border text-foreground"><td className="px-3 py-2 font-medium">{record.name}</td><td className="px-3 py-2">{positionNames[record.position] ?? record.position}</td><td className="px-3 py-2">{record.municipality}</td><td className="px-3 py-2">{record.barangay}</td><td className="px-3 py-2">{record.registeredAt}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm text-foreground"><button type="button" disabled={data.directory.page <= 1} onClick={() => setPage((value) => value - 1)} className="min-h-9 rounded-lg border border-glass-border px-3 disabled:opacity-40">Previous</button><span>Page {data.directory.page} of {data.directory.pages}</span><button type="button" disabled={data.directory.page >= data.directory.pages} onClick={() => setPage((value) => value + 1)} className="min-h-9 rounded-lg border border-glass-border px-3 disabled:opacity-40">Next</button></div>
      </> : !error ? <p className="text-sm text-muted">Loading synthetic profiles...</p> : null}
    </section>
  );
}