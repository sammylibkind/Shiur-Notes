"use client";

import { useEffect, useState } from "react";

/** Full-screen view of the original photo. Tap or click to switch between fit and full size. */
export function Lightbox({
  imageId,
  originalType = "image/jpeg",
  onClose,
}: {
  imageId: string;
  originalType?: string;
  onClose: () => void;
}) {
  // Browsers can't draw HEIC (iPhone) originals, so show the high-resolution display copy instead.
  const viewable = !/hei[cf]/i.test(originalType);
  const src = `/api/images/${imageId}${viewable ? "?size=original" : ""}`;
  const [zoom, setZoom] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#14120f]" role="dialog" aria-modal="true" aria-label="Original photo">
      <div className="flex items-center justify-between px-4 py-3 text-sm text-white/80">
        <span>{zoom ? "Full size — scroll to move" : "Original photo — tap to zoom"}</span>
        <div className="flex items-center gap-4">
          <a href={`/api/images/${imageId}?size=original`} target="_blank" rel="noreferrer" className="hover:text-white">
            Download original
          </a>
          <button onClick={onClose} className="hover:text-white" aria-label="Close">
            Close
          </button>
        </div>
      </div>
      <div className={`flex-1 ${zoom ? "overflow-auto" : "flex items-center justify-center overflow-hidden"}`}>
        {!loaded && <p className="absolute inset-x-0 top-1/2 text-center text-sm text-white/60">Loading original…</p>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt="Original source photo"
          onLoad={() => setLoaded(true)}
          onClick={() => setZoom((z) => !z)}
          className={zoom ? "max-w-none cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in object-contain"}
        />
      </div>
    </div>
  );
}
