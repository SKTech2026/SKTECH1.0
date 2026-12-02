"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createKioskPresentation, type KioskResult, type KioskSnapshot } from "@/lib/kiosk-presentation";

const eventNames: Record<string, string> = { "synthetic-event": "Sample Municipal Youth Event", "synthetic-forum": "Sample Barangay Youth Forum" };
const resultOptions: { result: KioskResult; label: string }[] = [
  { result: "success", label: "Attendance successful" },
  { result: "duplicate", label: "Already recorded" },
  { result: "unsuccessful", label: "Verification unsuccessful" },
  { result: "connection-error", label: "Connection error" },
  { result: "camera-unavailable", label: "Camera unavailable" },
];
const statusText: Record<KioskSnapshot["state"], string> = {
  ready: "Ready for the next official", processing: "Processing verification…", success: "Attendance recorded",
  duplicate: "Attendance already recorded", unsuccessful: "Verification unsuccessful",
  "connection-error": "Connection error. Try again when connected.", "camera-unavailable": "Camera unavailable. Use the QR alternative.",
};
const phDate = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric", year: "numeric" });
const phTime = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });

export default function EventKioskMockPreview() {
  const [snapshot, setSnapshot] = useState<KioskSnapshot>({ state: "ready", eventId: "synthetic-event", action: "TIME_IN", timestamp: null });
  const [now, setNow] = useState<Date | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const controllerRef = useRef<ReturnType<typeof createKioskPresentation> | null>(null);
  const processingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    controllerRef.current = createKioskPresentation(setSnapshot);
    const clock = setInterval(() => setNow(new Date()), 1_000);
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => { clearInterval(clock); if (processingTimerRef.current) clearTimeout(processingTimerRef.current); controllerRef.current?.dispose(); document.removeEventListener("fullscreenchange", onFullscreen); };
  }, []);

  const changeContext = (eventId: string, action: "TIME_IN" | "TIME_OUT") => {
    if (processingTimerRef.current) clearTimeout(processingTimerRef.current);
    processingTimerRef.current = null;
    controllerRef.current?.changeContext(eventId, action);
  };
  const simulate = (result: KioskResult) => {
    if (!controllerRef.current?.start()) return;
    processingTimerRef.current = setTimeout(() => { controllerRef.current?.resolve(result); processingTimerRef.current = null; }, 500);
  };
  const toggleFullscreen = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await rootRef.current?.requestFullscreen(); } catch { /* Browser may deny fullscreen. */ }
  };
  return (
    <main ref={rootRef} className="min-w-0 bg-slate-100 p-3 text-slate-900 sm:p-6" style={{ minHeight: "min(100svh, 900px)" }}>
      <div className="mx-auto max-w-[1600px] overflow-hidden rounded-lg border border-slate-300 bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#102d55] px-4 py-3 text-white sm:px-6">
          <div><p className="text-lg font-bold tracking-tight">SKTECH <span className="font-normal text-slate-300">/ Event Kiosk</span></p><p className="text-xs text-slate-300">Synthetic staff preview · no records are submitted</p></div>
          <div className="flex items-center gap-2"><button type="button" onClick={() => setSettingsOpen((value) => !value)} className="min-h-11 rounded-md border border-slate-400 px-3 text-sm font-semibold">{settingsOpen ? "Close settings" : "Operator settings"}</button><button type="button" onClick={() => void toggleFullscreen()} className="min-h-11 rounded-md border border-slate-400 px-3 text-sm font-semibold">{fullscreen ? "Exit fullscreen" : "Fullscreen"}</button></div>
        </header>
        <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,.6fr)]">
          <section className="min-w-0 p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-slate-600">Selected event</p><h1 className="text-xl font-bold sm:text-2xl">{eventNames[snapshot.eventId]}</h1></div><p className="rounded-md border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-900">{snapshot.action === "TIME_IN" ? "Time In" : "Time Out"}</p></div>
            <div className="relative flex aspect-[4/3] min-h-[250px] items-center justify-center overflow-hidden rounded-md bg-[#172c49] text-white sm:aspect-video">
              <div className="absolute inset-6 rounded-[45%] border-2 border-dashed border-slate-400/70 sm:inset-x-[29%] sm:inset-y-[12%]" aria-hidden="true" />
              <div className="relative text-center"><p className="text-lg font-bold">SYNTHETIC CAMERA FEED</p><p className="mt-2 text-sm text-slate-200">Position one person inside the guide</p></div>
              {snapshot.state === "processing" ? <div className="absolute inset-0 grid place-items-center bg-slate-950/80 text-xl font-bold" role="status">Processing…</div> : null}
            </div>
            <div role={snapshot.state === "connection-error" || snapshot.state === "camera-unavailable" ? "alert" : "status"} aria-live="polite" className={`mt-4 rounded-md border px-4 py-3 text-base font-semibold ${snapshot.state === "ready" ? "border-slate-300 bg-slate-50 text-slate-800" : snapshot.state === "success" ? "border-emerald-600 bg-emerald-50 text-emerald-900" : "border-amber-500 bg-amber-50 text-amber-950"}`}>{statusText[snapshot.state]}</div>
            <p className="mt-4 text-sm text-slate-600">This preview cannot open a camera, request location, verify a face, or submit attendance. <Link href="/dashboard/staff/id-scanning" className="font-semibold text-blue-800 underline">Use QR ID scanning</Link> in the staff workspace.</p>
          </section>
          <aside className="min-w-0 border-t border-slate-200 bg-slate-50 p-4 lg:border-l lg:border-t-0 sm:p-6">
            <p className="text-sm text-slate-600">Philippine date and time</p><p className="mt-1 text-xl font-bold">{now ? phDate.format(now) : "—"}</p><p className="mt-1 text-3xl font-bold tabular-nums text-[#102d55]">{now ? phTime.format(now) : "--:--:--"}</p>
            {settingsOpen ? <div className="mt-6 space-y-4 border-t border-slate-300 pt-5"><div><label htmlFor="preview-event" className="block text-sm font-semibold">Event</label><select id="preview-event" value={snapshot.eventId} onChange={(event) => changeContext(event.target.value, snapshot.action)} className="mt-2 min-h-11 w-full rounded-md border border-slate-400 bg-white px-3">{Object.entries(eventNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div><fieldset><legend className="text-sm font-semibold">Attendance action</legend><div className="mt-2 flex gap-2">{(["TIME_IN", "TIME_OUT"] as const).map((action) => <label key={action} className="flex min-h-11 items-center gap-2 rounded-md border border-slate-400 px-3 text-sm"><input type="radio" checked={snapshot.action === action} onChange={() => changeContext(snapshot.eventId, action)} />{action === "TIME_IN" ? "Time In" : "Time Out"}</label>)}</div></fieldset></div> : null}
            <div className="mt-6 border-t border-slate-300 pt-5"><h2 className="text-base font-bold">Simulate a result</h2><p className="mt-1 text-sm text-slate-600">Fictional results only. Each selection shows processing first.</p><div className="mt-3 grid gap-2">{resultOptions.map(({ result, label }) => <button key={result} type="button" disabled={snapshot.state === "processing" || snapshot.state === "success"} onClick={() => simulate(result)} className="min-h-11 rounded-md border border-slate-400 bg-white px-3 text-left text-sm font-semibold hover:bg-slate-100 disabled:opacity-50">{label}</button>)}</div><button type="button" onClick={() => { if (processingTimerRef.current) clearTimeout(processingTimerRef.current); processingTimerRef.current = null; controllerRef.current?.reset(); }} className="mt-3 min-h-11 text-sm font-semibold text-blue-800 underline">Reset to ready</button></div>
          </aside>
        </div>
      </div>
      {snapshot.state === "success" ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4" role="status" aria-live="assertive"><div className="w-full max-w-sm overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-900"><div className="bg-[#102d55] px-5 py-4 text-white"><p className="text-sm font-bold">SKTECH · Attendance confirmation</p><p className="text-xs text-slate-200">Synthetic preview</p></div><div className="space-y-3 p-5"><p className="text-xl font-bold">Alex Dela Cruz</p><p className="text-sm">SK Official · Sample Municipality</p><p className="rounded-md bg-emerald-100 px-3 py-2 font-bold text-emerald-900">{snapshot.action === "TIME_IN" ? "Time In recorded" : "Time Out recorded"}</p><p className="text-sm">{snapshot.timestamp ? `${phDate.format(new Date(snapshot.timestamp))} · ${phTime.format(new Date(snapshot.timestamp))} PHT` : null}</p><p className="text-xs text-slate-600">This confirmation closes after 2 seconds.</p></div></div></div> : null}
    </main>
  );
}
