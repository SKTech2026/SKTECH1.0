"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Camera, CheckCircle2, LockKeyhole, RotateCcw, ShieldCheck, Upload, VideoOff } from "lucide-react";

type CameraDevice = { deviceId: string; label: string };

export default function FacialRegistrationClient() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [status, setStatus] = useState("Ready to start the camera.");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [frames, setFrames] = useState<string[]>([]);
  const [complete, setComplete] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [consent, setConsent] = useState(false);
  const requestRef = useRef(0);

  function stopCamera() {
    requestRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }

  async function refreshCameras(preferredDeviceId = "") {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const cameras = (await navigator.mediaDevices.enumerateDevices())
        .filter((device) => device.kind === "videoinput")
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
        }));
      setCameraDevices(cameras);
      setSelectedCameraId((current) => {
        if (preferredDeviceId && cameras.some((camera) => camera.deviceId === preferredDeviceId)) {
          return preferredDeviceId;
        }
        return current && cameras.some((camera) => camera.deviceId === current)
          ? current
          : cameras[0]?.deviceId ?? "";
      });
    } catch {
      setCameraDevices([]);
    }
  }

  useEffect(() => {
    void refreshCameras();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices) return () => { requestRef.current += 1; streamRef.current?.getTracks().forEach((track) => track.stop()); };
    const handleDeviceChange = () => void refreshCameras();
    mediaDevices.addEventListener?.("devicechange", handleDeviceChange);
    return () => {
      mediaDevices.removeEventListener?.("devicechange", handleDeviceChange);
      requestRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  function clearPreview() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreview(null);
  }

  function showPreview(dataUrl: string) {
    clearPreview();
    const [metadata, encoded] = dataUrl.split(",", 2);
    const mimeType = metadata.match(/^data:([^;]+)/)?.[1] ?? "image/jpeg";
    const binary = atob(encoded ?? "");
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const previewUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
    previewUrlRef.current = previewUrl;
    setPreview(previewUrl);
  }

  async function startCamera() {
    if (!consent) return;
    setStatus("Requesting camera access…");
    clearPreview();
    setFrames([]);
    stopCamera();
    const request = requestRef.current;
    setBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is unavailable in this browser.");
      }
      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: 640 },
        height: { ideal: 480 },
        ...(selectedCameraId
          ? { deviceId: { exact: selectedCameraId } }
          : { facingMode: { ideal: "user" } }),
      };
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      if (request !== requestRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCameraReady(true);
      const activeDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? "";
      await refreshCameras(activeDeviceId);
      setStatus("Center your face. Blink and slowly turn your head during capture.");
    } catch (error) {
      if (request !== requestRef.current) return;
      stopCamera();
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError" || name === "OverconstrainedError") {
        setStatus("Selected camera is unavailable. Choose another camera or upload a short video.");
      } else if (name === "NotAllowedError" || name === "SecurityError") {
        setStatus("Camera permission was denied. Allow camera access or upload a short video.");
      } else {
        setStatus("Camera unavailable. Retry, choose another camera, or upload a short video.");
      }
    } finally {
      setBusy(false);
    }
  }

  function capture(video: HTMLVideoElement) {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    canvas.getContext("2d")?.drawImage(video, 0, 0, 640, 480);
    return canvas.toDataURL("image/jpeg", 0.82);
  }

  async function captureCamera() {
    const video = videoRef.current;
    if (!video || !streamRef.current || video.readyState < 2) { setStatus("Camera is still preparing. Try again in a moment."); return; }
    setBusy(true);
    const samples: string[] = [];
    for (let i = 0; i < 6; i++) {
      setStatus(`Capturing face movement ${i + 1} of 6…`);
      samples.push(capture(video));
      await new Promise((resolve) => setTimeout(resolve, 450));
    }
    setFrames(samples);
    showPreview(samples[0]);
    setBusy(false);
    setStatus("Review the preview, then submit. Retake if your face is unclear.");
  }

  async function loadVideo(file: File) {
    if (!consent) { setStatus("Read and accept the privacy information before uploading."); return; }
    if (!file.type.startsWith("video/") || file.size > 25 * 1024 * 1024) { setStatus("Choose a video under 25 MB."); return; }
    setBusy(true);
    setStatus("Reading your video locally…");
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    try {
      await new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => resolve(); video.onerror = () => reject(new Error("Invalid video")); });
      if (!Number.isFinite(video.duration) || video.duration < 2) throw new Error("Record at least two seconds of face movement.");
      const samples: string[] = [];
      for (let i = 0; i < 6; i++) {
        video.currentTime = Math.min(video.duration - 0.1, (i + 1) * video.duration / 7);
        await new Promise<void>((resolve, reject) => { video.onseeked = () => resolve(); video.onerror = () => reject(new Error("Could not read video frame.")); });
        samples.push(capture(video));
      }
      setFrames(samples);
      showPreview(samples[0]);
      setStatus("Review the preview, then submit. Blink or head movement must be visible in the video.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not read video."); }
    finally { URL.revokeObjectURL(url); setBusy(false); }
  }

  async function submit() {
    if (frames.length < 2) return;
    setBusy(true);
    setStatus("Checking face quality and movement…");
    try {
      const response = await fetch("/api/face/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imageBase64: frames[0], livenessFrames: frames }) });
      const result = await response.json() as { success?: boolean; error?: string };
      if (!response.ok || !result.success) throw new Error(result.error || "Face registration failed.");
      setComplete(true);
      setStatus("Face registration completed.");
      stopCamera();
      setFrames([]);
      clearPreview();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Face registration failed. Please retry."); }
    finally { setBusy(false); }
  }

  const phase = complete || frames.length >= 2 ? 3 : cameraReady ? 2 : consent ? 1 : 0;
  const buttonBase = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";

  return <main className="mx-auto min-h-[100dvh] max-w-7xl space-y-6 px-4 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))] text-slate-900 sm:px-6 lg:px-8 dark:text-slate-100">
    <header className="border-b border-slate-200 pb-5 dark:border-slate-700">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700 dark:text-blue-300">SKTECH · Official services</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Face registration</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">Set up your face record for official attendance. You control when the camera starts and when the capture is submitted.</p>
    </header>

    <nav aria-label="Registration progress" className="grid grid-cols-4 gap-2 text-center text-xs font-semibold sm:max-w-3xl sm:text-sm">
      {["Privacy", "Prepare", "Capture", "Review"].map((label, index) => <div key={label} aria-current={phase === index ? "step" : undefined} className={`rounded-xl border px-2 py-3 ${phase >= index ? "border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-100" : "border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400"}`}>{index + 1}. {label}</div>)}
    </nav>

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.85fr)]">
      <section aria-labelledby="capture-heading" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div><h2 id="capture-heading" className="font-semibold">{complete ? "Registration complete" : preview ? "Review your capture" : "Camera preview"}</h2><p className="text-xs text-slate-600 dark:text-slate-300">{preview ? "Only the first captured frame is shown here." : cameraReady ? "Camera is on. Audio is off." : "Camera is off until you start it."}</p></div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{cameraReady ? "Camera on" : "Camera off"}</span>
        </div>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950 sm:aspect-video">
          <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview" className={`h-full w-full object-contain ${preview || !cameraReady ? "invisible" : ""}`} />
          {preview ? <Image src={preview} alt="Captured frame for review" fill unoptimized className="object-contain" /> : null}
          {!preview && cameraReady ? <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-[72%] w-[42%] min-w-28 rounded-[50%] border-2 border-white/70 shadow-[0_0_0_999px_rgba(0,0,0,0.13)]" /></div> : null}
          {!preview && !cameraReady ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-slate-200"><VideoOff aria-hidden="true" className="h-10 w-10" /><p className="text-sm">Your camera preview will appear here.</p></div> : null}
        </div>
        <div className="space-y-4 p-4 sm:p-6">
          <p role="status" aria-live="polite" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-950 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-100">{status}</p>
          {!complete && <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" disabled={busy || !consent} onClick={() => void startCamera()} className={`${buttonBase} bg-blue-800 text-white hover:bg-blue-900`}>{busy && !cameraReady ? "Preparing camera…" : cameraReady ? "Restart camera" : "Start camera"}<Camera aria-hidden="true" className="h-4 w-4" /></button>
            <button type="button" disabled={busy || !cameraReady} onClick={() => void captureCamera()} className={`${buttonBase} border border-blue-800 text-blue-800 hover:bg-blue-50 dark:border-blue-300 dark:text-blue-200 dark:hover:bg-slate-800`}>{busy && cameraReady ? "Capturing…" : preview ? "Retake capture" : "Capture movement"}<RotateCcw aria-hidden="true" className="h-4 w-4" /></button>
            {cameraReady && <button type="button" disabled={busy} onClick={() => { stopCamera(); setStatus("Camera is off. Your capture remains available for review."); }} className={`${buttonBase} border border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200`}>Turn camera off</button>}
            {preview && <button type="button" disabled={busy} onClick={() => { clearPreview(); setFrames([]); setStatus("Capture cleared. Start a new capture when ready."); }} className={`${buttonBase} border border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200`}>Discard capture</button>}
            <button type="button" disabled={busy || frames.length < 2} onClick={() => void submit()} className={`${buttonBase} bg-blue-800 text-white hover:bg-blue-900 sm:col-span-2`}>Submit face registration</button>
          </div>}
          {complete && <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300"><CheckCircle2 aria-hidden="true" className="h-5 w-5" />Face registration completed.</div>}
        </div>
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck aria-hidden="true" className="h-5 w-5 text-blue-700 dark:text-blue-300" />Before you begin</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">The camera captures a short sequence for face registration and movement checks. Audio is never requested. You can review or discard the capture before submitting it.</p>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={busy || complete} className="mt-1 h-5 w-5 shrink-0 accent-blue-800" /><span>I understand and choose to use face registration.</span></label>
          <p className="mt-3 flex gap-2 text-xs leading-5 text-slate-600 dark:text-slate-300"><LockKeyhole aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />Camera and uploads stay on this device until you select Submit. The preview is cleared when you leave this page.</p>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h2 className="font-semibold">Capture tips</h2>
          <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-300"><li>Find even light and keep one face in frame.</li><li>Blink and slowly turn your head during capture.</li><li>Review the image, then retake if it is unclear.</li></ol>
          <label className="mt-5 block text-sm font-semibold" htmlFor="registration-camera">Camera</label>
          <select id="registration-camera" value={selectedCameraId} disabled={busy || complete} onChange={(event) => { stopCamera(); setSelectedCameraId(event.target.value); setStatus("Camera changed. Select Start camera to use it."); }} className="mt-2 min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white"><option value="">Default camera</option>{cameraDevices.map((camera) => <option key={camera.deviceId} value={camera.deviceId}>{camera.label}</option>)}</select>
          <label className="mt-5 block text-sm font-semibold" htmlFor="registration-upload"><span className="inline-flex items-center gap-2"><Upload aria-hidden="true" className="h-4 w-4" />Use an existing short video</span></label>
          <input id="registration-upload" type="file" accept="video/*" disabled={busy || complete || !consent} onChange={(event) => { const file = event.target.files?.[0]; if (file) void loadVideo(file); event.target.value = ""; }} className="mt-2 block min-h-11 w-full min-w-0 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-100 file:px-3 file:py-2 file:font-semibold file:text-blue-900 dark:file:bg-blue-900 dark:file:text-blue-100" />
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Video must be at least 2 seconds and under 25 MB.</p>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800"><h2 className="font-semibold">Need another way?</h2><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">If you are under 18, cannot use a camera, or prefer not to provide a face capture, ask your SK office whether another registration process is available. This online face step currently requires a capture; an alternative has not been confirmed.</p><Link href="/mobile/official" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-blue-800 underline underline-offset-4 dark:text-blue-200">Back to official services</Link></section>
      </aside>
    </div>
  </main>;
}
