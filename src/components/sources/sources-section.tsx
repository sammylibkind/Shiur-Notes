"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { moveSource } from "@/app/source-actions";
import { ChevronDown } from "@/components/icons";
import type { Connection, GemaraPassage, SourceType } from "@/lib/db/schema";
import type { SourceWithImages } from "@/lib/data";
import { RELATION_LABELS, TYPE_LABELS, TYPE_ORDER } from "@/lib/sources-shared";
import { passageTitle, sourceSubtitle, sourceTitle } from "./names";

/** The day's sources, grouped Rishonim / Acharonim / Parallel Gemaras / Other. */
export function SourcesList({
  shiurId,
  sources,
  passages,
  connections,
  day,
}: {
  shiurId: string;
  sources: SourceWithImages[];
  passages: GemaraPassage[];
  connections: Connection[];
  day: { masechta: string; daf: number; amud: string };
}) {
  if (sources.length === 0)
    return (
      <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
        No sources yet. Add photos from the packet: each one becomes a source with its own notes, connected to the
        passage it discusses.
      </p>
    );

  const groups = TYPE_ORDER.map((t) => ({ type: t, list: sources.filter((s) => s.type === t) })).filter((g) => g.list.length);
  return (
    <div className="space-y-7">
      {groups.map((g) => (
        <div key={g.type}>
          <h3 className="mb-2 flex items-baseline gap-2">
            <span className="font-hebrew text-lg">{TYPE_LABELS[g.type].he}</span>
            <span className="text-xs uppercase tracking-[0.08em] text-muted">{TYPE_LABELS[g.type].en}</span>
          </h3>
          <ol className="space-y-2">
            {g.list.map((s, i) => (
              <SourceCard
                key={s.id}
                shiurId={shiurId}
                s={s}
                first={i === 0}
                last={i === g.list.length - 1}
                type={g.type}
                passages={passages}
                sources={sources}
                connections={connections}
                day={day}
              />
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function SourceCard({
  shiurId,
  s,
  first,
  last,
  passages,
  sources,
  connections,
  day,
}: {
  day: { masechta: string; daf: number; amud: string };
  shiurId: string;
  s: SourceWithImages;
  first: boolean;
  last: boolean;
  type: SourceType;
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const out = connections.filter((c) => c.fromSourceId === s.id);
  const incoming = connections.filter((c) => c.toSourceId === s.id).length;
  const cover = s.images[0];
  const sub = sourceSubtitle(s, day);

  const move = (dir: -1 | 1) =>
    start(async () => {
      await moveSource(s.id, dir);
      router.refresh();
    });

  return (
    <li className="card flex items-stretch overflow-hidden transition-colors hover:border-line-strong">
      <Link href={`/shiur/${shiurId}/source/${s.id}`} className="flex min-w-0 flex-1 items-stretch gap-3.5">
        <div className="relative w-16 shrink-0 bg-paper sm:w-20">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/images/${cover.id}`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-[10px] text-faint">no photo</span>
          )}
          {s.images.length > 1 && (
            <span className="absolute bottom-1 right-1 rounded bg-ink/75 px-1 text-[10px] text-paper">{s.images.length}</span>
          )}
        </div>
        <div className="min-w-0 flex-1 py-3 pr-1">
          <p className="font-hebrew truncate text-xl leading-snug" dir="rtl">
            {sourceTitle(s)}
          </p>
          {sub && (
            <p className="font-hebrew truncate text-[15px] text-muted" dir="rtl">
              {sub}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {out.length === 0 && incoming === 0 && <span className="text-xs text-faint">Not connected yet</span>}
            {out.map((c) => {
              const target = c.toPassageId
                ? passages.find((p) => p.id === c.toPassageId)
                : sources.find((x) => x.id === c.toSourceId);
              const name = !target ? "…" : "textSnapshot" in target ? passageTitle(target) : sourceTitle(target);
              return (
                <span key={c.id} className="rounded bg-paper px-1.5 py-0.5 text-[11px] text-muted">
                  {RELATION_LABELS[c.relation].en} <span className="text-ink">{name}</span>
                </span>
              );
            })}
            {incoming > 0 && (
              <span className="rounded bg-paper px-1.5 py-0.5 text-[11px] text-muted">
                {incoming} source{incoming === 1 ? "" : "s"} respond{incoming === 1 ? "s" : ""} to this
              </span>
            )}
          </div>
        </div>
      </Link>
      <div className="flex flex-col justify-center border-l border-line">
        <button
          className="px-2.5 py-2 text-faint hover:text-ink disabled:opacity-20"
          disabled={first || pending}
          onClick={() => move(-1)}
          aria-label="Move up"
          title="Move up"
        >
          <ChevronDown className="h-4 w-4 rotate-180" />
        </button>
        <button
          className="px-2.5 py-2 text-faint hover:text-ink disabled:opacity-20"
          disabled={last || pending}
          onClick={() => move(1)}
          aria-label="Move down"
          title="Move down"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}
