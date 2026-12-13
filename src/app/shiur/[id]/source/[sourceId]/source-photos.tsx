"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { addSourceImages, deleteSourceImage, prepareUploads } from "@/app/source-actions";
import { Plus, Trash } from "@/components/icons";
import { Lightbox } from "@/components/sources/lightbox";
import { HbSourcePage } from "@/components/sources/hb-source-page";
import { VilnaSourcePage } from "@/components/sources/vilna-source-page";
import { fileType, makeDisplayCopy, uploadPhoto } from "@/lib/upload-client";

type Img = {
  id: string;
  width: number | null;
  height: number | null;
  originalType: string;
  kind: string;
  hbBook: number | null;
  hbPage: number | null;
  vilnaMasechta: string | null;
  vilnaDaf: number | null;
  vilnaAmud: string | null;
};

/** The original packet photos, full width, with tap-to-zoom on the untouched original. */
export function SourcePhotos({ shiurId, sourceId, images }: { shiurId: string; sourceId: string; images: Img[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      const list = Array.from(files).slice(0, 20);
      const prep = await prepareUploads(shiurId, list.map((f) => ({ type: fileType(f) })));
      if (!prep.ok) throw new Error(prep.error);
      const uploaded = await Promise.all(
        list.map(async (f, i) => uploadPhoto(prep.images[i], f, await makeDisplayCopy(f))),
      );
      const res = await addSourceImages(sourceId, uploaded);
      if (!res.ok) throw new Error(res.error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div>
      {images.length === 0 && <p className="mb-3 text-sm text-muted">No photo attached.</p>}
      <div className="space-y-4">
        {images.map((img, i) =>
          img.kind === "vilna" ? (
            <VilnaSourcePage key={img.id} img={img} sourceId={sourceId} height="h-[80vh]" />
          ) : img.kind === "hebrewbooks" ? (
            <HbSourcePage key={img.id} img={img} sourceId={sourceId} height="h-[80vh]" />
          ) : (
          <figure key={img.id} className="group relative">
            <button
              type="button"
              onClick={() => setOpen(img.id)}
              className="block w-full overflow-hidden rounded-lg border border-line bg-surface"
              aria-label={`Open photo ${i + 1} full screen`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/images/${img.id}`}
                alt={`Source photo ${i + 1}`}
                width={img.width ?? undefined}
                height={img.height ?? undefined}
                className="h-auto w-full"
                loading={i === 0 ? "eager" : "lazy"}
              />
            </button>
            <figcaption className="mt-1.5 flex items-center justify-between text-xs text-faint">
              <span>
                {images.length > 1 ? `Page ${i + 1} of ${images.length} · ` : ""}Tap to view the original
              </span>
              {confirm === img.id ? (
                <span className="flex items-center gap-3">
                  <span className="text-ink">Remove this photo?</span>
                  <button
                    className="text-danger underline"
                    onClick={async () => {
                      await deleteSourceImage(img.id);
                      setConfirm(null);
                      router.refresh();
                    }}
                  >
                    Remove
                  </button>
                  <button className="underline" onClick={() => setConfirm(null)}>
                    Cancel
                  </button>
                </span>
              ) : (
                <button className="inline-flex items-center gap-1 hover:text-danger" onClick={() => setConfirm(img.id)}>
                  <Trash className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </figcaption>
          </figure>
          ),
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => add(e.target.files)} />
      <button className="btn-ghost mt-4" onClick={() => input.current?.click()} disabled={busy}>
        <Plus /> {busy ? "Uploading…" : images.length ? "Add another page" : "Add a photo"}
      </button>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      {open && (
        <Lightbox
          imageId={open}
          originalType={images.find((i) => i.id === open)?.originalType}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
