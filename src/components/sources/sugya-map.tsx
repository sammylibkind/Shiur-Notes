import Link from "next/link";
import type { Connection, GemaraPassage } from "@/lib/db/schema";
import type { SourceWithImages } from "@/lib/data";
import { dafLabelHe } from "@/lib/masechtos";
import { RELATION_LABELS } from "@/lib/sources-shared";
import { passageKindLabel, snippet, sourceSubtitle, sourceTitle } from "./names";

/**
 * The sugya as a tree: each Gemara passage, the sources that connect to it,
 * and the sources that respond to those sources, with the relationship you
 * entered on every line. A source connected to several things appears under
 * each of them.
 */
export function SugyaMap({
  shiurId,
  passages,
  sources,
  connections,
  day,
  sugyos = [],
}: {
  shiurId: string;
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
  day: { masechta: string; daf: number; amud: string };
  sugyos?: { id: string; title: string }[];
}) {
  if (connections.length === 0)
    return (
      <p className="text-sm text-muted">
        Connections you add between sources and passages appear here as a map of the sugya, e.g. Rashi explains the
        Gemara, Tosafos asks on Rashi, the Rashba answers Tosafos.
      </p>
    );

  const byId = new Map(sources.map((s) => [s.id, s]));
  const childrenOf = (kind: "p" | "s", id: string) =>
    connections.filter((c) => (kind === "p" ? c.toPassageId === id : c.toSourceId === id));

  const connected = new Set(connections.flatMap((c) => [c.fromSourceId, c.toSourceId].filter(Boolean) as string[]));
  // Sources that only point at other sources (never at a passage) still need a place to start.
  const reachable = new Set<string>();
  const walk = (kind: "p" | "s", id: string, seen: Set<string>) => {
    for (const c of childrenOf(kind, id)) {
      if (seen.has(c.fromSourceId)) continue;
      reachable.add(c.fromSourceId);
      walk("s", c.fromSourceId, new Set(seen).add(c.fromSourceId));
    }
  };
  passages.forEach((p) => walk("p", p.id, new Set()));
  const floatingRoots = sources.filter(
    (s) => connected.has(s.id) && !reachable.has(s.id) && childrenOf("s", s.id).length > 0,
  );

  const Branch = ({ kind, id, seen }: { kind: "p" | "s"; id: string; seen: Set<string> }) => {
    const kids = childrenOf(kind, id);
    if (!kids.length) return null;
    return (
      <ul className="ml-3 border-l border-line-strong pl-4 sm:ml-4 sm:pl-5">
        {kids.map((c) => {
          const s = byId.get(c.fromSourceId);
          if (!s) return null;
          const loop = seen.has(s.id);
          return (
            <li key={c.id} className="relative py-1.5">
              <span className="absolute -left-4 top-[1.15rem] h-px w-3 bg-line-strong sm:-left-5 sm:w-4" aria-hidden />
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <Link
                  href={`/shiur/${shiurId}/source/${s.id}`}
                  className="font-hebrew text-lg leading-snug underline-offset-4 hover:underline"
                  dir="rtl"
                >
                  {sourceTitle(s)}
                </Link>
                <span className="text-sm text-muted">
                  {RELATION_LABELS[c.relation].en}
                  <span className="font-hebrew ml-1.5 text-faint">{RELATION_LABELS[c.relation].he}</span>
                </span>
              </div>
              {sourceSubtitle(s, day) && (
                <p className="font-hebrew text-left text-[15px] text-muted" dir="rtl">
                  {sourceSubtitle(s, day)}
                </p>
              )}
              {c.note && (
                <p className="text-left text-sm text-ink/80" dir="auto">
                  {c.note}
                </p>
              )}
              {!loop && <Branch kind="s" id={s.id} seen={new Set(seen).add(s.id)} />}
            </li>
          );
        })}
      </ul>
    );
  };

  const root = (p: GemaraPassage) => (
    <div key={p.id}>
      <div className="rounded-md bg-mark/50 px-3 py-2">
        <p className="text-xs text-muted">
          {p.textKind !== "gemara" && <span className="font-hebrew text-ink">{passageKindLabel(p)} · </span>}
          {p.label || (p.textKind === "gemara" ? (p.isPrimary ? "Main passage" : "Passage") : "")}
          {(p.label || p.textKind === "gemara") && " · "}
          <span className="font-hebrew">{dafLabelHe(p.daf, p.amud)}</span>
        </p>
        <p className={`leading-relaxed ${p.textKind === "gemara" ? "font-hebrew text-lg" : "comm"}`} dir="rtl">
          {snippet(p.textSnapshot, 14)}
        </p>
      </div>
      <Branch kind="p" id={p.id} seen={new Set()} />
    </div>
  );
  const rooted = passages.filter((p) => childrenOf("p", p.id).length > 0);
  const groups = [
    ...sugyos.map((s) => ({ key: s.id, title: s.title as string | null, list: rooted.filter((p) => p.sugyaId === s.id) })),
    { key: "none", title: sugyos.length ? "Not in a sugya" : null, list: rooted.filter((p) => !p.sugyaId || !sugyos.some((s) => s.id === p.sugyaId)) },
  ].filter((g) => g.list.length);

  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.key} className="space-y-4">
          {g.title && (
            <p className="font-hebrew border-b border-line pb-1 text-lg" dir="auto">
              {g.title}
            </p>
          )}
          {g.list.map(root)}
        </div>
      ))}
      {floatingRoots.map((s) => (
        <div key={s.id}>
          <div className="rounded-md border border-line bg-surface px-3 py-2">
            <p className="text-xs text-muted">Not connected to a passage</p>
            <Link href={`/shiur/${shiurId}/source/${s.id}`} className="font-hebrew text-lg hover:underline" dir="rtl">
              {sourceTitle(s)}
            </Link>
          </div>
          <Branch kind="s" id={s.id} seen={new Set([s.id])} />
        </div>
      ))}
    </div>
  );
}
