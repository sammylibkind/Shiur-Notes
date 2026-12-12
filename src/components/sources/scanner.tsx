"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Scans pages with the device camera (a Mac's FaceTime camera, an iPhone used
 * as a Mac camera through Continuity Camera, or a phone/tablet camera):
 * capture → drag the four corners to the page edges → straighten → optional
 * "document" contrast → add. Several pages can be scanned in one go.
 */

type Pt = { x: number; y: number };
const MAX_OUT = 3200; // px on the long edge of a straightened page

export function canScan() {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

export function Scanner({ onDone, onClose }: { onDone: (files: File[]) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<string>("");
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null);
  const [pages, setPages] = useState<{ file: File; url: string }[]>([]);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  const start = useCallback(async (deviceId?: string) => {
    stop();
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } }),
          width: { ideal: 3840 },
          height: { ideal: 2160 },
        },
        audio: false,
      });
      stream.current = s;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      const settings = s.getVideoTracks()[0]?.getSettings();
      if (settings?.width && settings?.height) setRes(`${settings.width}×${settings.height}`);
      if (settings?.deviceId) setCameraId(settings.deviceId);
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
      setCameras(devices);
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setError(
        name === "NotAllowedError"
          ? "Camera access was blocked. Allow the camera for this site in your browser's settings (on a Mac also System Settings → Privacy & Security → Camera), then try again."
          : name === "NotFoundError"
            ? "No camera was found."
            : "Couldn't start the camera.",
      );
    }
  }, []);

  useEffect(() => {
    start();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      stop();
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [start, onClose]);

  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    setShot(c);
  };

  const finish = (list = pages) => {
    stop();
    onDone(list.map((p) => p.file));
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#14120f] text-white" role="dialog" aria-modal="true" aria-label="Scan pages">
      <div className="flex items-center gap-3 px-4 py-3 text-sm">
        <span className="font-medium">Scan pages</span>
        {cameras.length > 1 && !shot && (
          <select
            value={cameraId}
            onChange={(e) => start(e.target.value)}
            className="max-w-[45vw] rounded bg-white/10 px-2 py-1 text-white"
            aria-label="Camera"
          >
            {cameras.map((c, i) => (
              <option key={c.deviceId} value={c.deviceId} className="text-ink">
                {c.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
        )}
        {res && !shot && <span className="hidden text-white/50 sm:inline">{res}</span>}
        <div className="flex-1" />
        {pages.length > 0 && !shot && (
          <button className="rounded bg-white px-3 py-1.5 font-medium text-ink" onClick={() => finish()}>
            Done — add {pages.length} page{pages.length === 1 ? "" : "s"}
          </button>
        )}
        <button className="text-white/80 hover:text-white" onClick={onClose}>
          Cancel
        </button>
      </div>

      {shot ? (
        <Review
          shot={shot}
          onRetake={() => setShot(null)}
          onUse={(file) => {
            const next = [...pages, { file, url: URL.createObjectURL(file) }];
            setPages(next);
            setShot(null);
          }}
          onUseAndFinish={(file) => {
            const next = [...pages, { file, url: URL.createObjectURL(file) }];
            setPages(next);
            finish(next);
          }}
        />
      ) : (
        <>
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
            {error ? (
              <p className="max-w-md px-6 text-center text-white/80">{error}</p>
            ) : (
              <video ref={video} playsInline muted className="max-h-full max-w-full object-contain" />
            )}
          </div>
          <div className="flex items-center justify-between gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="flex min-w-0 gap-2 overflow-x-auto">
              {pages.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={p.url} alt={`Scanned page ${i + 1}`} className="h-14 w-11 shrink-0 rounded object-cover" />
              ))}
            </div>
            <button
              onClick={capture}
              disabled={Boolean(error)}
              aria-label="Capture page"
              className="h-16 w-16 shrink-0 rounded-full border-4 border-white bg-white/20 transition-colors hover:bg-white/40 disabled:opacity-30"
            />
            <p className="hidden w-48 text-right text-xs text-white/50 sm:block">
              Hold the page flat and fill the frame. Good light helps small print.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

/* ───────────── Review: corners, rotate, enhance ───────────── */

function Review({
  shot,
  onRetake,
  onUse,
  onUseAndFinish,
}: {
  shot: HTMLCanvasElement;
  onRetake: () => void;
  onUse: (f: File) => void;
  onUseAndFinish: (f: File) => void;
}) {
  const [src, setSrc] = useState(shot);
  const [corners, setCorners] = useState<Pt[]>(() => defaultCorners(shot));
  const [enhance, setEnhance] = useState(true);
  const [busy, setBusy] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const url = useRef<string>("");
  if (!url.current) url.current = src.toDataURL("image/jpeg", 0.85);

  const rotate = () => {
    const c = document.createElement("canvas");
    c.width = src.height;
    c.height = src.width;
    const ctx = c.getContext("2d")!;
    ctx.translate(c.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(src, 0, 0);
    url.current = c.toDataURL("image/jpeg", 0.85);
    setSrc(c);
    setCorners(defaultCorners(c));
  };

  const toImage = (e: React.PointerEvent): Pt | null => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return null;
    return {
      x: Math.min(src.width, Math.max(0, ((e.clientX - r.left) / r.width) * src.width)),
      y: Math.min(src.height, Math.max(0, ((e.clientY - r.top) / r.height) * src.height)),
    };
  };

  const produce = async (): Promise<File> => {
    const out = warp(src, corners);
    if (enhance) documentFilter(out);
    const blob = await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej()), "image/jpeg", 0.9));
    return new File([blob], `scan-${Date.now()}.jpg`, { type: "image/jpeg" });
  };

  const go = (cb: (f: File) => void) => async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 20)); // let the button show "working"
    try {
      cb(await produce());
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <div
          ref={wrap}
          className="relative max-h-full touch-none select-none"
          style={{ aspectRatio: `${src.width} / ${src.height}`, height: "100%", maxWidth: "100%" }}
          onPointerMove={(e) => {
            if (drag.current === null) return;
            const p = toImage(e);
            if (p) setCorners((cs) => cs.map((c, i) => (i === drag.current ? p : c)));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url.current} alt="Captured page" className="h-full w-full object-contain" draggable={false} />
          <svg viewBox={`0 0 ${src.width} ${src.height}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
            <polygon
              points={corners.map((c) => `${c.x},${c.y}`).join(" ")}
              fill="rgba(233,200,110,0.12)"
              stroke="#e9c86e"
              strokeWidth={Math.max(src.width, src.height) / 400}
            />
          </svg>
          {corners.map((c, i) => (
            <span
              key={i}
              onPointerDown={(e) => {
                drag.current = i;
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
              aria-label={`Corner ${i + 1}`}
              className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-[#e9c86e] bg-black/40 active:cursor-grabbing"
              style={{ left: `${(c.x / src.width) * 100}%`, top: `${(c.y / src.height) * 100}%` }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-sm">
        <p className="w-full text-center text-xs text-white/60 sm:w-auto">Drag the corners to the edges of the page.</p>
        <div className="flex items-center gap-4">
          <button className="text-white/80 hover:text-white" onClick={onRetake}>
            Retake
          </button>
          <button className="text-white/80 hover:text-white" onClick={rotate}>
            Rotate
          </button>
          <label className="flex items-center gap-1.5 text-white/80">
            <input type="checkbox" checked={enhance} onChange={(e) => setEnhance(e.target.checked)} className="h-4 w-4" />
            Sharpen text
          </label>
        </div>
        <div className="flex gap-2">
          <button className="rounded border border-white/40 px-3 py-1.5 hover:bg-white/10 disabled:opacity-40" disabled={busy} onClick={go(onUse)}>
            {busy ? "Working…" : "Keep & scan next"}
          </button>
          <button className="rounded bg-white px-3 py-1.5 font-medium text-ink disabled:opacity-40" disabled={busy} onClick={go(onUseAndFinish)}>
            {busy ? "Working…" : "Keep & finish"}
          </button>
        </div>
      </div>
    </>
  );
}

function defaultCorners(c: HTMLCanvasElement): Pt[] {
  const mx = c.width * 0.06;
  const my = c.height * 0.06;
  return [
    { x: mx, y: my },
    { x: c.width - mx, y: my },
    { x: c.width - mx, y: c.height - my },
    { x: mx, y: c.height - my },
  ];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Straightens the quadrilateral (top-left, top-right, bottom-right, bottom-left) into a rectangle. */
export function warp(src: HTMLCanvasElement, q: Pt[]): HTMLCanvasElement {
  let w = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const scale = Math.min(1, MAX_OUT / Math.max(w, h));
  w = Math.max(1, Math.round(w * scale));
  h = Math.max(1, Math.round(h * scale));
  const H = homography(
    [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    q,
  );
  const sctx = src.getContext("2d")!;
  const sd = sctx.getImageData(0, 0, src.width, src.height).data;
  const sw = src.width;
  const sh = src.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d")!;
  const od = octx.createImageData(w, h);
  const o = od.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = H[6] * x + H[7] * y + 1;
      const sx = (H[0] * x + H[1] * y + H[2]) / d;
      const sy = (H[3] * x + H[4] * y + H[5]) / d;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const i = (y * w + x) * 4;
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) {
        o[i] = o[i + 1] = o[i + 2] = 255;
        o[i + 3] = 255;
        continue;
      }
      const fx = sx - x0;
      const fy = sy - y0;
      const a = (y0 * sw + x0) * 4;
      const b = a + 4;
      const c = a + sw * 4;
      const e = c + 4;
      for (let k = 0; k < 3; k++) {
        const top = sd[a + k] + (sd[b + k] - sd[a + k]) * fx;
        const bot = sd[c + k] + (sd[e + k] - sd[c + k]) * fx;
        o[i + k] = top + (bot - top) * fy;
      }
      o[i + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}

/** 3×3 projective transform (as 8 numbers) mapping `from` points onto `to` points. */
function homography(from: Pt[], to: Pt[]): number[] {
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gaussian elimination with partial pivoting on the 8×9 augmented matrix.
  for (let col = 0; col < 8; col++) {
    let piv = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    [A[col], A[piv]] = [A[piv], A[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let k = col; k < 9; k++) A[r][k] -= f * A[col][k];
    }
  }
  return A.map((row, i) => row[8] / row[i]);
}

/** Grayscale with the darkest and lightest tones stretched, so print stands out from the paper. */
function documentFilter(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d")!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    d[i] = g;
    hist[g | 0]++;
  }
  const total = d.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]) < total * 0.01; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]) < total * 0.06; hi--);
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    let v = ((d[i] - lo) / span) * 255;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    // A gentle curve darkens ink while keeping the paper white.
    v = 255 * Math.pow(v / 255, 1.35);
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}
