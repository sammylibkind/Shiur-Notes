"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addVilnaPage, deleteSourceImage, setVilnaPage } from "@/app/source-actions";
import { Plus, Trash } from "@/components/icons";
import { stepAmud } from "@/lib/masechtos";
import { VilnaPageView } from "./hb-page";

/** An amud of Shas inside a Gemara source: flip amudim, add the next amud, or remove it. */
export function VilnaSourcePage({
  img,
  sourceId,
  height,
}: {
  img: { id: string; vilnaMasechta: string | null; vilnaDaf: number | null; vilnaAmud: string | null };
  sourceId: string;
  height?: string;
}) {
  const router = useRouter();
  const [loc, setLoc] = useState({ daf: img.vilnaDaf ?? 2, amud: img.vilnaAmud ?? "a" });
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  if (!img.vilnaMasechta) return null;
  const masechta = img.vilnaMasechta;
  const next = stepAmud(masechta, loc.daf, loc.amud, 1);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  return (
    <div>
      <VilnaPageView
        masechta={masechta}
        daf={loc.daf}
        amud={loc.amud}
        height={height}
        onAmud={(daf, amud) => {
          setLoc({ daf, amud });
          start(async () => void (await setVilnaPage(img.id, daf, amud)));
        }}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        {next ? (
          <button className="btn-text !text-xs" disabled={pending} onClick={() => run(() => addVilnaPage(sourceId, masechta, next.daf, next.amud))}>
            <Plus className="h-3.5 w-3.5" /> Add the next amud too
          </button>
        ) : (
          <span />
        )}
        {confirm ? (
          <span className="flex items-center gap-3">
            <span>Remove this amud?</span>
            <button className="text-danger underline" onClick={() => run(() => deleteSourceImage(img.id))}>
              Remove
            </button>
            <button className="underline" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button className="btn-text !text-xs hover:!text-danger" onClick={() => setConfirm(true)}>
            <Trash className="h-3.5 w-3.5" /> Remove amud
          </button>
        )}
      </div>
    </div>
  );
}
