"use client";

import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Expand,
  Loader2,
  Minimize,
  MapPin,
  ScanFace,
  ShieldAlert,
  UserCircle2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildKioskVerificationBody, classifyKioskFailure, eligibleKioskEvents } from "@/lib/event-kiosk-request";
import { CONFIRMATION_MS, type KioskPresentation } from "@/lib/kiosk-presentation";

type KioskEvent = { id: string; title: string; eventDate: string; announcementStatus: "ACTIVE" | "ARCHIVED" };

type FaceStatus =
  | "VERIFIED"
  | "LOW_CONFIDENCE"
  | "UNREGISTERED"
  | "OUT_OF_SCOPE"
  | "LIVENESS_FAILED";

type FaceResult = {
  faceIndex: number;
  box: [number, number, number, number] | number[];
  confidence: number;
  distance: number;
  status: FaceStatus;
  userId: string | null;
  officialId: string | null;
  fullName: string | null;
  role: string | null;
  municipality: string | null;
  attendance:
    | {
        status: "MARKED" | "SKIPPED_DUPLICATE";
        attendanceId: string | null;
        timestamp: string | null;
      }
    | null;
};

type VerifyResponse = {
  success?: boolean;
  message?: string;
  error?: string;
  totalFaces?: number;
  matchedCount?: number;
  livenessPassed?: boolean;
  livenessScore?: number;
  faces?: FaceResult[];
  latestMatch?: FaceResult | null;
};

type VerificationQueueItem = {
  id: string;
  timestamp: string;
  label: string;
  status: FaceStatus;
  confidence?: number;
  attendanceStatus?: "MARKED" | "SKIPPED_DUPLICATE";
};

type CapturedFrame = {
  data: string;
  width: number;
  height: number;
};

type TrackedFace = {
  id: string;
  status: FaceStatus;
  fullName: string | null;
  role: string | null;
  municipality: string | null;
  confidence: number;
  box: { top: number; right: number; bottom: number; left: number };
  target: { top: number; right: number; bottom: number; left: number };
};

type LocationShareState = "off" | "requesting" | "ready" | "denied" | "unavailable";
type CapturedLocation = { latitude: number; longitude: number; accuracy: number | null };

const KIOSK_INTERVAL_MS = 350;
const VERIFICATION_FRAME_COUNT = 4;
const VERIFICATION_FRAME_DELAY_MS = 180;
const MAX_CAPTURE_WIDTH = 640;
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const ERROR_RETRY_COOLDOWN_MS = 2_500;
const SUCCESS_COOLDOWN_MS = 1_800;
const VERIFY_REQUEST_TIMEOUT_MS = 25_000;

function uniqueEntryId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isBenignPlayInterruption(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const value = error.message.toLowerCase();
  return (
    error.name === "AbortError" ||
    value.includes("play() request was interrupted") ||
    value.includes("interrupted by a new load request")
  );
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to read captured frame."));
      }
    };
    reader.onerror = () => reject(new Error("Unable to read captured frame."));
    reader.readAsDataURL(blob);
  });
}

async function canvasToJpegDataUrl(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", 0.82);
  });

  if (blob) {
    return blobToDataUrl(blob);
  }

  return canvas.toDataURL("image/jpeg", 0.82);
}

async function captureFrame(video: HTMLVideoElement): Promise<CapturedFrame | null> {
  if (!video.videoWidth || !video.videoHeight) {
    return null;
  }

  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  const targetWidth = Math.min(MAX_CAPTURE_WIDTH, sourceWidth);
  const scale = targetWidth / sourceWidth;
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }

  context.drawImage(video, 0, 0, targetWidth, targetHeight);
  return {
    data: await canvasToJpegDataUrl(canvas),
    width: targetWidth,
    height: targetHeight,
  };
}

function statusColor(status: FaceStatus | "ERROR") {
  if (status === "VERIFIED") return "#22c55e";
  if (status === "LOW_CONFIDENCE") return "#f59e0b";
  return "#ef4444";
}

function statusLabel(status: FaceStatus | "ERROR") {
  switch (status) {
    case "VERIFIED":
      return "Verified";
    case "LOW_CONFIDENCE":
      return "Low confidence";
    case "OUT_OF_SCOPE":
      return "Out of scope";
    case "LIVENESS_FAILED":
      return "Liveness failed";
    case "UNREGISTERED":
      return "Unregistered";
    default:
      return "Verification error";
  }
}

export default function EventKioskClient({ mockPreview = false }: { mockPreview?: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const trackedFacesRef = useRef<TrackedFace[]>([]);
  const nextScanAllowedAtRef = useRef(0);
  const verifyingRef = useRef(false);
  const validationBlockedRef = useRef(false);
  const startSequenceRef = useRef(0);
  const contextSequenceRef = useRef(0);
  const confirmationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [scanActive, setScanActive] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [eventId, setEventId] = useState("");
  const [attendanceType, setAttendanceType] = useState<"TIME_IN" | "TIME_OUT">("TIME_IN");
  const [events, setEvents] = useState<KioskEvent[]>([]);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [noticeTone, setNoticeTone] = useState<"success" | "warning">("warning");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [livenessScore, setLivenessScore] = useState<number | null>(null);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number } | null>(null);
  const [latestMatch, setLatestMatch] = useState<FaceResult | null>(null);
  const [queue, setQueue] = useState<VerificationQueueItem[]>([]);
  const [locationShareState, setLocationShareState] = useState<LocationShareState>("off");
  const [capturedLocation, setCapturedLocation] = useState<CapturedLocation | null>(null);
  const [presentation, setPresentation] = useState<KioskPresentation>("ready");
  const [confirmation, setConfirmation] = useState<{ name: string; role: string; municipality: string; action: "TIME_IN" | "TIME_OUT"; timestamp: string } | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const clearConfirmation = useCallback(() => {
    if (confirmationTimerRef.current) clearTimeout(confirmationTimerRef.current);
    confirmationTimerRef.current = null;
    setConfirmation(null);
  }, []);

  useEffect(() => {
    if (mockPreview) {
      setEvents([{ id: "synthetic-event", title: "Sample municipal event", eventDate: new Date(Date.now() + 86_400_000).toISOString(), announcementStatus: "ACTIVE" }]);
      setEventsLoading(false);
      return;
    }
    const controller = new AbortController();
    fetch("/api/events", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Events could not be loaded. Refresh to try again.");
        return response.json() as Promise<KioskEvent[]>;
      })
      .then((items) => { setEvents(eligibleKioskEvents(items)); setEventsError(null); })
      .catch((failure: unknown) => { if (!controller.signal.aborted) setEventsError(failure instanceof Error ? failure.message : "Events could not be loaded."); })
      .finally(() => { if (!controller.signal.aborted) setEventsLoading(false); });
    return () => controller.abort();
  }, [mockPreview]);

  const requestLocationShare = () => {
    if (mockPreview) return;
    if (locationShareState === "ready") {
      setCapturedLocation(null);
      setLocationShareState("off");
      return;
    }

    if (!navigator.geolocation) {
      setLocationShareState("unavailable");
      return;
    }

    setLocationShareState("requesting");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCapturedLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        });
        setLocationShareState("ready");
      },
      (positionError) => {
        setCapturedLocation(null);
        setLocationShareState(positionError.code === positionError.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
    );
  };

  const drawDetections = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      return;
    }

    const width = video.clientWidth;
    const height = video.clientHeight;
    if (!width || !height) {
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const tracked = trackedFacesRef.current;
    if (!frameSize || tracked.length === 0) {
      return;
    }

    const scale = Math.min(width / frameSize.width, height / frameSize.height);
    const offsetX = (width - frameSize.width * scale) / 2;
    const offsetY = (height - frameSize.height * scale) / 2;

    for (const face of tracked) {
      face.box.top += (face.target.top - face.box.top) * 0.35;
      face.box.right += (face.target.right - face.box.right) * 0.35;
      face.box.bottom += (face.target.bottom - face.box.bottom) * 0.35;
      face.box.left += (face.target.left - face.box.left) * 0.35;

      const { top, right, bottom, left } = face.box;
      const x = offsetX + left * scale;
      const y = offsetY + top * scale;
      const boxWidth = Math.max(1, (right - left) * scale);
      const boxHeight = Math.max(1, (bottom - top) * scale);
      const color = statusColor(face.status);

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = color;
      ctx.strokeRect(x, y, boxWidth, boxHeight);

      const confidencePct = Math.round((face.confidence ?? 0) * 100);
      const primaryLabel = face.fullName ?? statusLabel(face.status);
      const secondaryLabel = `${face.role ?? "Unknown Role"} | ${face.municipality ?? "Unknown Municipality"}`;
      const tertiaryLabel = `${scanBusy ? "Verifying..." : statusLabel(face.status)} | ${confidencePct}%`;
      const labelWidth = Math.min(360, Math.max(170, primaryLabel.length * 7.4));
      const labelHeight = 54;
      const labelX = Math.max(8, Math.min(width - labelWidth - 8, x));
      const labelY = Math.max(8, y - labelHeight - 8);

      ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
      ctx.fillRect(labelX, labelY, labelWidth, labelHeight);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(labelX, labelY, labelWidth, labelHeight);

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 12px Inter, Segoe UI, sans-serif";
      ctx.fillText(primaryLabel.slice(0, 40), labelX + 8, labelY + 16);
      ctx.font = "500 10px Inter, Segoe UI, sans-serif";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(secondaryLabel.slice(0, 52), labelX + 8, labelY + 30);
      ctx.fillStyle = color;
      ctx.fillText(tertiaryLabel.slice(0, 50), labelX + 8, labelY + 44);
    }
  }, [frameSize, scanBusy]);

  useEffect(() => {
    const render = () => {
      drawDetections();
      animationFrameRef.current = window.requestAnimationFrame(render);
    };

    animationFrameRef.current = window.requestAnimationFrame(render);
    return () => {
      if (animationFrameRef.current) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [drawDetections]);

  useEffect(() => {
    const onResize = () => drawDetections();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [drawDetections]);

  const stopCamera = useCallback(() => {
    startSequenceRef.current += 1;
    contextSequenceRef.current += 1;
    clearConfirmation();
    setPresentation("ready");
    if (scanningTimerRef.current) {
      clearInterval(scanningTimerRef.current);
      scanningTimerRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setScanActive(false);
    setCameraEnabled(false);
    trackedFacesRef.current = [];
    setFrameSize(null);
  }, [clearConfirmation]);

  const startCamera = useCallback(async () => {
    if (mockPreview) { setCameraEnabled(true); setError(null); return; }
    const sequenceId = ++startSequenceRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (sequenceId !== startSequenceRef.current) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      const video = videoRef.current;
      if (!video) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      streamRef.current = stream;
      video.srcObject = stream;
      try {
        await video.play();
      } catch (error) {
        if (!isBenignPlayInterruption(error)) {
          throw error;
        }
      }

      setCameraEnabled(true);
      setError(null);
      setPresentation("ready");
    } catch (cameraError) {
      if (isBenignPlayInterruption(cameraError)) {
        return;
      }
      setError(
        cameraError instanceof Error
          ? cameraError.message
          : "Unable to access camera for kiosk scanning.",
      );
      setPresentation("camera-unavailable");
    }
  }, [mockPreview]);

  const toggleFullscreen = useCallback(async () => {
    const target = sectionRef.current;
    if (!target) {
      return;
    }

    try {
      if (!document.fullscreenElement) {
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // No-op for unsupported/fullscreen denied environments.
    }
  }, []);

  useEffect(() => {
    const listener = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", listener);
    return () => document.removeEventListener("fullscreenchange", listener);
  }, []);

  const runVerification = useCallback(async () => {
    if (validationBlockedRef.current) return;
    if (!eventId.trim()) {
      setError("Select an active event before scanning.");
      setScanActive(false);
      return;
    }
    if (mockPreview) {
      if (Date.now() < nextScanAllowedAtRef.current) return;
      const syntheticMatch: FaceResult = {
        faceIndex: 0, box: [60, 260, 250, 70], confidence: 0.98, distance: 0.02,
        status: "VERIFIED", userId: null, officialId: null, fullName: "Sample Official",
        role: "SK_OFFICIAL", municipality: "Sample Municipality",
        attendance: { status: "MARKED", attendanceId: null, timestamp: new Date().toISOString() },
      };
      setLatestMatch(syntheticMatch);
      const sampleQueueItem: VerificationQueueItem = { id: uniqueEntryId(), timestamp: new Date().toLocaleTimeString(), label: "Sample Official", status: "VERIFIED", confidence: 0.98, attendanceStatus: "MARKED" };
      setQueue((previous) => [sampleQueueItem, ...previous].slice(0, 18));
      setNoticeTone("success");
      setMessage(`Mock ${attendanceType === "TIME_IN" ? "time-in" : "time-out"} shown. No attendance record was written.`);
      nextScanAllowedAtRef.current = Date.now() + SUCCESS_COOLDOWN_MS;
      return;
    }
    if (!videoRef.current || verifyingRef.current || confirmationTimerRef.current) {
      return;
    }

    if (Date.now() < nextScanAllowedAtRef.current) {
      return;
    }

    verifyingRef.current = true;
    const contextSequence = contextSequenceRef.current;
    const selectedAction = attendanceType;
    clearConfirmation();
    setPresentation("processing");
    setScanBusy(true);
    try {
      const frames: CapturedFrame[] = [];
      for (let index = 0; index < VERIFICATION_FRAME_COUNT; index += 1) {
        const frame = await captureFrame(videoRef.current);
        if (frame) {
          frames.push(frame);
        }
        if (index < VERIFICATION_FRAME_COUNT - 1) {
          await new Promise((resolve) => setTimeout(resolve, VERIFICATION_FRAME_DELAY_MS));
        }
      }

      if (frames.length < 2) {
        throw new Error("Insufficient camera frames for liveness check.");
      }

      const primary = frames[frames.length - 1];
      setFrameSize({ width: primary.width, height: primary.height });

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), VERIFY_REQUEST_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch("/api/face/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(buildKioskVerificationBody(eventId, primary.data, frames.map((frame) => frame.data), attendanceType)),
        });
      } finally {
        window.clearTimeout(timeout);
      }

      const payload = (await response.json()) as VerifyResponse;
      if (contextSequence !== contextSequenceRef.current) return;
      if (!response.ok) {
        const failure = classifyKioskFailure(response.status, payload.error);
        if (failure.kind === "rate-limit") {
          setPresentation("connection-error");
          setError(null);
          nextScanAllowedAtRef.current = Date.now() + RATE_LIMIT_COOLDOWN_MS;
          setNoticeTone("warning");
          setMessage(failure.message);
        } else if (failure.kind === "validation") {
          setPresentation("unsuccessful");
          validationBlockedRef.current = true;
          setScanActive(false);
          setError(failure.message);
          setMessage(null);
        } else {
          setPresentation("connection-error");
          setError(null);
          nextScanAllowedAtRef.current = Date.now() + ERROR_RETRY_COOLDOWN_MS;
          setNoticeTone("warning");
          setMessage(failure.message);
        }
        return;
      }

      const detectedFaces = Array.isArray(payload.faces) ? payload.faces : [];
      const markedFace = detectedFaces.find((face) => face.status === "VERIFIED" && face.attendance?.status === "MARKED");
      const duplicateFace = detectedFaces.find((face) => face.attendance?.status === "SKIPPED_DUPLICATE");
      setPresentation(markedFace ? "success" : duplicateFace ? "duplicate" : "unsuccessful");
      if (markedFace) {
        setConfirmation({ name: markedFace.fullName ?? "Verified official", role: (markedFace.role ?? "SK Official").replaceAll("_", " "), municipality: markedFace.municipality ?? "Oriental Mindoro", action: selectedAction, timestamp: markedFace.attendance?.timestamp ?? new Date().toISOString() });
        confirmationTimerRef.current = setTimeout(() => { setConfirmation(null); setPresentation("ready"); confirmationTimerRef.current = null; }, CONFIRMATION_MS);
      }
      nextScanAllowedAtRef.current = 0;
      trackedFacesRef.current = detectedFaces.map((face, index) => {
        const [top, right, bottom, left] = face.box;
        const id = face.userId || `face-${index}`;
        const previous = trackedFacesRef.current.find((item) => item.id === id);
        const target = {
          top: Number(top),
          right: Number(right),
          bottom: Number(bottom),
          left: Number(left),
        };

        return {
          id,
          status: face.status,
          fullName: face.fullName,
          role: face.role,
          municipality: face.municipality,
          confidence: face.confidence,
          box: previous ? { ...previous.box } : { ...target },
          target,
        };
      });
      setMessage(payload.message ?? null);
      setNoticeTone(detectedFaces.some((face) => face.attendance?.status === "MARKED") ? "success" : "warning");
      setError(null);
      setLivenessScore(typeof payload.livenessScore === "number" ? payload.livenessScore : null);
      setLatestMatch(payload.latestMatch ?? null);

      const queueItems: VerificationQueueItem[] = detectedFaces
        .filter((face) => face.status === "VERIFIED" && face.attendance?.status === "MARKED")
        .map((face) => ({
          id: uniqueEntryId(),
          timestamp: new Date().toLocaleTimeString(),
          label: face.fullName ?? "Verified Official",
          status: face.status,
          confidence: face.confidence,
          attendanceStatus: face.attendance?.status,
        }));
      if (queueItems.length > 0) {
        setQueue((previous) => [...queueItems, ...previous].slice(0, 18));
      }
      nextScanAllowedAtRef.current = Date.now() + Math.max(SUCCESS_COOLDOWN_MS, CONFIRMATION_MS);
    } catch (verifyError) {
      if (contextSequence !== contextSequenceRef.current) return;
      const message =
        verifyError instanceof DOMException && verifyError.name === "AbortError"
          ? "Face verification timed out. Please try again."
          : verifyError instanceof Error
            ? verifyError.message
            : "Verification failed.";
      setError(message);
      setPresentation("connection-error");
      setMessage(null);
      nextScanAllowedAtRef.current = Date.now() + ERROR_RETRY_COOLDOWN_MS;
      trackedFacesRef.current = [];
    } finally {
      verifyingRef.current = false;
      setScanBusy(false);
    }
  }, [attendanceType, eventId, mockPreview, clearConfirmation]);

  useEffect(() => {
    if (!scanActive || !cameraEnabled) {
      if (scanningTimerRef.current) {
        clearInterval(scanningTimerRef.current);
        scanningTimerRef.current = null;
      }
      return;
    }

    scanningTimerRef.current = setInterval(() => {
      void runVerification();
    }, KIOSK_INTERVAL_MS);

    return () => {
      if (scanningTimerRef.current) {
        clearInterval(scanningTimerRef.current);
        scanningTimerRef.current = null;
      }
    };
  }, [cameraEnabled, runVerification, scanActive]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const kioskStatus = (() => {
    if (!cameraEnabled) return "Camera offline";
    if (scanActive && Date.now() < nextScanAllowedAtRef.current) return "Waiting to retry...";
    if (scanBusy) return "Verifying face...";
    if (scanActive) return "Auto scan active";
    return "Camera ready";
  })();

  return (
    <div ref={sectionRef} className="min-w-0 space-y-4 bg-slate-100 p-3 pb-[env(safe-area-inset-bottom)] text-slate-900 sm:p-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#102d55] p-4 text-white sm:px-6">
        <div><p className="text-lg font-bold">SKTECH <span className="font-normal text-slate-300">/ Event Kiosk</span></p><h2 className="text-sm text-slate-200">{events.find((item) => item.id === eventId)?.title ?? "Select an event to begin"}</h2></div>
        <div className="text-right"><p className="text-sm font-semibold">{attendanceType === "TIME_IN" ? "Time In" : "Time Out"}</p><p className="text-lg font-bold tabular-nums">{now ? new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now) : "--:--:--"}</p><p className="text-xs text-slate-300">{now ? new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "full" }).format(now) : "Philippine time"}</p></div>
        {mockPreview ? <p role="status" className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-900 dark:text-amber-200">Development mock preview: synthetic event and camera image. Verification and attendance APIs are not called.</p> : null}
      </section>

      <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        <article className="min-w-0 rounded-md border border-glass-border bg-surface p-3 sm:p-5">
          <div className="relative overflow-hidden rounded-md border border-slate-300 bg-black">
            {mockPreview ? <div role="img" aria-label="Synthetic mock camera feed with a simple silhouette" className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-slate-800 sm:aspect-video"><div className="absolute inset-x-0 top-0 h-1 bg-cyan-300/70 motion-safe:animate-pulse" /><div className="h-32 w-32 rounded-full bg-slate-500/70 shadow-[0_110px_0_50px_rgba(100,116,139,0.65)] sm:h-40 sm:w-40" /><span className="absolute bottom-4 left-4 rounded bg-black/70 px-3 py-1 text-xs font-bold tracking-wide text-white">SYNTHETIC CAMERA FEED</span></div> : <video
              ref={videoRef}
              className="aspect-[4/3] w-full object-contain sm:aspect-video"
              autoPlay
              muted
              playsInline
            />}
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 z-10"
            />
            <div className="absolute left-4 top-4 rounded-full border border-white/20 bg-black/45 px-3 py-1 text-xs font-semibold text-white z-20">
              {kioskStatus}
            </div>
            {scanBusy ? (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/60 bg-slate-900/70 px-4 py-2 text-sm font-semibold text-cyan-200 shadow-[0_0_25px_rgba(34,211,238,0.35)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </div>
              </div>
            ) : null}
            {!scanBusy && cameraEnabled ? <p className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-md bg-black/70 px-3 py-2 text-center text-sm font-semibold text-white">Position one official in the frame</p> : null}
          </div>

          <p role="status" aria-live="polite" className={`mt-4 rounded-md border px-4 py-3 text-sm font-semibold ${presentation === "success" ? "border-emerald-500 bg-emerald-50 text-emerald-900" : presentation === "duplicate" ? "border-amber-500 bg-amber-50 text-amber-950" : "border-glass-border bg-surface-elevated text-foreground"}`}>
            {presentation === "ready" ? "Ready for the next official" : presentation === "processing" ? "Processing verification…" : presentation === "success" ? `${attendanceType === "TIME_IN" ? "Time In" : "Time Out"} recorded` : presentation === "duplicate" ? "Attendance already recorded for this event and action" : presentation === "camera-unavailable" ? "Camera unavailable. Use QR ID scanning instead." : presentation === "connection-error" ? "Connection error. Check the message below before retrying." : "Verification unsuccessful. Please try again."}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {!cameraEnabled ? (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-glass-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-surface"
              >
                <Camera className="h-4 w-4" />
                Start Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-glass-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-surface"
              >
                <ShieldAlert className="h-4 w-4" />
                Stop Camera
              </button>
            )}

            <button
              type="button"
              disabled={!cameraEnabled || !eventId}
              onClick={() => { validationBlockedRef.current = false; setError(null); setScanActive((previous) => !previous); }}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                scanActive
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : "bg-accent text-accent-foreground hover:opacity-90"
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <ScanFace className="h-4 w-4" />
              {scanActive ? "Stop Auto Scan" : "Start Auto Scan"}
            </button>

            <button
              type="button"
              disabled={!cameraEnabled || !eventId || scanBusy}
              onClick={() => { validationBlockedRef.current = false; void runVerification(); }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-glass-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            >
              {scanBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              Capture Once
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-glass-border bg-surface-elevated px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-surface"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
              {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            </button>

          </div>

          <div className="mt-5 rounded-xl border border-glass-border bg-surface-elevated/40 p-4">
            <label htmlFor="kiosk-event" className="block text-sm font-semibold text-foreground">Event for attendance</label>
            <p id="kiosk-event-help" className="mt-1 text-xs leading-5 text-muted">Required. Upcoming events available to your staff account are shown. Changing events pauses auto scan.</p>
            <select id="kiosk-event" aria-describedby="kiosk-event-help" value={eventId} disabled={eventsLoading || scanBusy} onChange={(event) => { contextSequenceRef.current += 1; clearConfirmation(); setPresentation("ready"); setEventId(event.target.value); validationBlockedRef.current = false; setScanActive(false); setError(null); setMessage(null); }} className="mt-3 min-h-11 w-full min-w-0 rounded-lg border border-glass-border bg-surface px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-accent">
              <option value="">{eventsLoading ? "Loading events..." : "Select an upcoming event"}</option>
              {events.map((event) => <option key={event.id} value={event.id}>{event.title} · {new Date(event.eventDate).toLocaleDateString()}</option>)}
            </select>
            {eventsError ? <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{eventsError}</p> : null}
            {!eventsLoading && !eventsError && events.length === 0 ? <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">No upcoming events are available for this account.</p> : null}
            <fieldset className="mt-4"><legend className="text-sm font-semibold text-foreground">Attendance action</legend><div className="mt-2 grid grid-cols-2 gap-2">{(["TIME_IN", "TIME_OUT"] as const).map((type) => <label key={type} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-semibold ${attendanceType === type ? "border-accent bg-accent/10 text-foreground" : "border-glass-border text-muted"}`}><input type="radio" name="kiosk-attendance-type" value={type} checked={attendanceType === type} onChange={() => { contextSequenceRef.current += 1; clearConfirmation(); setPresentation("ready"); setAttendanceType(type); setScanActive(false); setError(null); setMessage(null); }} className="mr-2 accent-blue-700" />{type === "TIME_IN" ? "Time in" : "Time out"}</label>)}</div><p className="mt-2 text-xs leading-5 text-muted">Time out requires an open time-in record for the selected event.</p></fieldset>
          </div>

          <div className="mt-4 rounded-xl border border-cyan-300/25 bg-cyan-500/5 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Check device location (optional)</p>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">
                  This requests location once and shows its accuracy on this device. The kiosk does not send location with the attendance request or track movement in the background.
                </p>
              </div>
              <button type="button" onClick={requestLocationShare} disabled={mockPreview || locationShareState === "requesting"} className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-cyan-300/40 px-3 py-2 text-xs font-semibold text-foreground disabled:cursor-wait disabled:opacity-60 sm:w-auto">
                <MapPin className="h-4 w-4" />
                {locationShareState === "ready" ? "Clear location" : locationShareState === "requesting" ? "Requesting..." : "Check location"}
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">
              {locationShareState === "off" ? "Off / not shared" : null}
              {locationShareState === "requesting" ? "Requesting permission" : null}
              {locationShareState === "ready" ? `Location ready${capturedLocation?.accuracy ? ` (accuracy ${Math.round(capturedLocation.accuracy)}m)` : ""}` : null}
              {locationShareState === "denied" ? "Permission denied. Location was not shared." : null}
              {locationShareState === "unavailable" ? "Location unavailable on this device or browser." : null}
            </p>
          </div>

          {message ? (
            <div role="status" aria-live="polite" className={`mt-4 rounded-xl border px-4 py-3 text-sm leading-6 ${noticeTone === "success" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200" : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"}`}>
              {message}
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm leading-6 text-rose-800 dark:text-rose-200">
              {error}
            </div>
          ) : null}
        </article>

        <article className="space-y-4 rounded-md border border-glass-border bg-surface p-5">
          <div className="rounded-xl border border-glass-border bg-surface-elevated/50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
              Latest Match
            </p>
            {latestMatch ? (
              <div className="mt-3">
                <p className="text-lg font-semibold text-foreground">
                  {latestMatch.fullName ?? "Unnamed Official"}
                </p>
                <p className="text-sm text-muted">
                  {(latestMatch.role ?? "Unknown Role").replaceAll("_", " ")} |{" "}
                  {latestMatch.municipality ?? "Unassigned"}
                </p>
                <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                  Confidence: {Math.round(latestMatch.confidence * 100)}%
                </p>
                {latestMatch.attendance ? (
                  <p className="mt-1 text-xs text-cyan-800 dark:text-cyan-300">
                    Attendance: {latestMatch.attendance.status}
                  </p>
                ) : null}
                {latestMatch.officialId ? (
                  <Link
                    href={`/id/${latestMatch.officialId}`}
                    target="_blank"
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-glass-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition hover:bg-surface-elevated"
                  >
                    <UserCircle2 className="h-4 w-4" />
                    Open Digital ID
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">No verified face yet.</p>
            )}
          </div>

          <div className="rounded-xl border border-glass-border bg-surface-elevated/50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
              Liveness
            </p>
            <p className="mt-2 text-sm text-foreground">
              {livenessScore !== null ? `${Math.round(livenessScore * 100)}%` : "Not sampled"}
            </p>
          </div>

          <div className="rounded-xl border border-glass-border bg-surface-elevated/50 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
              Multi-Face Queue
            </p>
            <div className="mt-3 space-y-2">
              {queue.length === 0 ? (
                <p className="text-sm text-muted">Queue will appear after first scan.</p>
              ) : (
                queue.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border px-3 py-2 text-xs"
                    style={{
                      borderColor: `${statusColor(entry.status)}66`,
                      backgroundColor: `${statusColor(entry.status)}1A`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-foreground">
                      <span className="font-semibold">{entry.label}</span>
                      <span>{entry.timestamp}</span>
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 font-semibold text-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {statusLabel(entry.status)}
                      {typeof entry.confidence === "number"
                        ? ` • ${Math.round(entry.confidence * 100)}%`
                        : ""}
                      {entry.attendanceStatus ? ` • ${entry.attendanceStatus}` : ""}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </article>

        <p className="text-xs leading-5 text-slate-700 xl:col-span-2">Privacy: This kiosk sends captured frames to the verification service only while scanning. A verified match may create an attendance record for the selected event. Stop the camera when finished. Staff can use <Link href="/dashboard/staff/id-scanning" className="font-semibold text-blue-800 underline underline-offset-2">ID scanning</Link> for event attendance without face verification when an official has a scannable ID.</p>
      </section>
      <p role="status" aria-live="polite" className="sr-only">Kiosk status: {presentation.replaceAll("-", " ")}</p>
      {confirmation ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4" role="status" aria-live="assertive"><div className="w-full max-w-sm overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-900"><div className="bg-[#102d55] px-5 py-4 text-white"><p className="text-sm font-bold">SKTECH · Attendance confirmation</p><p className="text-xs text-slate-200">Official attendance recorded</p></div><div className="space-y-3 p-5"><p className="text-xl font-bold">{confirmation.name}</p><p className="text-sm">{confirmation.role} · {confirmation.municipality}</p><p className="rounded-md bg-emerald-100 px-3 py-2 font-bold text-emerald-900">{confirmation.action === "TIME_IN" ? "Time In recorded" : "Time Out recorded"}</p><p className="text-sm">{new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "medium" }).format(new Date(confirmation.timestamp))} PHT</p></div></div></div> : null}
    </div>
  );
}

