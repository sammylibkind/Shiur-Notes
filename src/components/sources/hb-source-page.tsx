"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addHbPage, deleteSourceImage, setHbPage } from "@/app/source-actions";
import { Plus, Trash } from "@/components/icons";
import { HbPageView } from "./hb-page";

/** A HebrewBooks page inside a source: flip it to the right page, add the next page, or remove it. */
export function HbSourcePage({
  img,
  sourceId,
  height,
}: {
  img: { id: string; hbBook: number | null; hbPage: number | null };
  sourceId: string;
  height?: string;
}) {
  const router = useRouter();
  const [page, setPage] = useState(img.hbPage ?? 1);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  if (!img.hbBook) return null;
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  return (
    <div>
      <HbPageView
        bookId={img.hbBook}
        page={page}
        height={height}
        onPage={(p) => {
          setPage(p);
          start(async () => void (await setHbPage(img.id, p)));
        }}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <button className="btn-text !text-xs" disabled={pending} onClick={() => run(() => addHbPage(sourceId, img.hbBook!, page + 1))}>
          <Plus className="h-3.5 w-3.5" /> Add the next page too
        </button>
        {confirm ? (
          <span className="flex items-center gap-3">
            <span>Remove this page?</span>
            <button className="text-danger underline" onClick={() => run(() => deleteSourceImage(img.id))}>
              Remove
            </button>
            <button className="underline" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button className="btn-text !text-xs hover:!text-danger" onClick={() => setConfirm(true)}>
            <Trash className="h-3.5 w-3.5" /> Remove page
          </button>
        )}
      </div>
    </div>
  );
}
