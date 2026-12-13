"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { passageKindLabel, sourceSubtitle, sourceTitle } from "@/components/sources/names";
import type { DaySugya, SourceWithImages } from "@/lib/data";
import type { Connection, GemaraPassage } from "@/lib/db/schema";
import { dafLabelHe } from "@/lib/masechtos";
import { RELATION_LABELS } from "@/lib/sources-shared";

type Day = { masechta: string; daf: number; amud: string };

/**
 * One organized document of everything written for the day: general notes,
 * then each topic with its highlighted text, notes, sources (nested ones
 * indented) and how they connect. It doesn't rewrite anything; it gathers your
 * notes in order and updates as you type.
 */
export function NotesDocument({
  shiurId,
  heading,
  subheading,
  description,
  day,
  generalNotes,
  topics,
  passages,
  sources,
  connections,
}: {
  shiurId: string;
  heading: string;
  subheading: string;
  description: string;
  day: Day;
  generalNotes: string;
  topics: DaySugya[];
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
}) {
  // Notes typed since the page loaded, keyed "kind:id" (they arrive from the note boxes as you type).
  const [live, setLive] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const { kind, id, value } = (e as CustomEvent<{ kind: string; id: string; value: string }>).detail;
      setLive((l) => ({ ...l, [`${kind}:${id}`]: value }));
    };
    window.addEventListener("notes:change", on);
    return () => window.removeEventListener("notes:change", on);
  }, []);
  const note = (kind: string, id: string, saved: string) => live[`${kind}:${id}`] ?? saved;

  const ids = new Set(topics.map((t) => t.sugyaId));
  const groups = useMemo(
    () => [
      ...topics.map((t) => ({ key: t.linkId, title: t.title, notes: () => note("topic", t.linkId, t.notes), sugyaId: t.sugyaId })),
      { key: "none", title: topics.length ? "Not in a topic" : "", notes: () => "", sugyaId: null as string | null },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topics, live],
  );
  const inGroup = (sugyaId: string | null) => <T extends { sugyaId: string | null }>(x: T) =>
    sugyaId ? x.sugyaId === sugyaId : !x.sugyaId || !ids.has(x.sugyaId);

  const general = note("shiur", shiurId, generalNotes);
  const anything =
    general.trim() ||
    passages.length ||
    sources.length ||
    topics.some((t) => note("topic", t.linkId, t.notes).trim());

  const copy = async () => {
    const text = docRef.current?.innerText ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  if (!anything)
    return <p className="text-sm text-faint">As you write notes and add sources, they&apos;ll be gathered here in order.</p>;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        <button className="btn-ghost !py-1.5" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
        <button className="btn-ghost !py-1.5" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>
      <article id="notes-doc" ref={docRef} className="card px-5 py-6 sm:px-8 sm:py-8">
        <header className="border-b border-line pb-4">
          <h2 className="font-hebrew text-3xl leading-tight" dir="rtl">
            {heading}
          </h2>
          <p className="mt-1 text-sm text-muted">{subheading}</p>
          {description.trim() && (
            <p className="mt-2" dir="auto">
              {description}
            </p>
          )}
        </header>

        {general.trim() && (
          <section className="mt-6">
            <h3 className="doc-h3">General notes</h3>
            <Paragraphs text={general} />
          </section>
        )}

        {groups.map((g) => {
          const ps = passages.filter(inGroup(g.sugyaId));
          const ss = sources.filter(inGroup(g.sugyaId));
          const tn = g.notes();
          if (!ps.length && !ss.length && !tn.trim()) return null;
          const roots = ss.filter((s) => !s.parentSourceId || !ss.some((x) => x.id === s.parentSourceId));
          const groupIds = new Set([...ps.map((p) => p.id), ...ss.map((s) => s.id)]);
          const lines = connections.filter((c) => groupIds.has(c.fromSourceId));
          return (
            <section key={g.key} className="mt-8">
              {g.title && (
                <h3 className="font-hebrew border-b border-line pb-1 text-2xl" dir="auto">
                  {g.title}
                </h3>
              )}

              {ps.length > 0 && (
                <div className="mt-3 space-y-3">
                  {ps.map((p) => (
                    <div key={p.id}>
                      <p className="text-xs text-muted">
                        <bdi dir="rtl" className="font-hebrew text-sm">
                          {p.textKind === "gemara" ? "גמרא" : passageKindLabel(p)} · {dafLabelHe(p.daf, p.amud)}
                        </bdi>
                        {p.label && <span className="text-ink"> · {p.label}</span>}
                      </p>
                      <blockquote
                        dir="rtl"
                        className={`border-r-[3px] border-mark-strong pr-3 ${p.textKind === "gemara" ? "font-hebrew text-[1.15rem] leading-[1.85]" : "comm"}`}
                      >
                        {p.textSnapshot}
                      </blockquote>
                    </div>
                  ))}
                </div>
              )}

              {tn.trim() && (
                <div className="mt-4">
                  <p className="doc-h4">Notes</p>
                  <Paragraphs text={tn} />
                </div>
              )}

              {roots.length > 0 && (
                <div className="mt-5">
                  <p className="doc-h4">Sources</p>
                  <SourceList list={roots} all={ss} day={day} note={note} depth={0} />
                </div>
              )}

              {lines.length > 0 && (
                <div className="mt-5">
                  <p className="doc-h4">How they connect</p>
                  <ul className="mt-1 space-y-0.5 text-[15px]">
                    {lines.map((c) => {
                      const from = sources.find((s) => s.id === c.fromSourceId);
                      const to = c.toPassageId
                        ? passages.find((p) => p.id === c.toPassageId)
                        : sources.find((s) => s.id === c.toSourceId);
                      if (!from || !to) return null;
                      const toName =
                        "textSnapshot" in to
                          ? `${to.textKind === "gemara" ? "the Gemara" : passageKindLabel(to)} (${dafLabelHe(to.daf, to.amud)})`
                          : sourceTitle(to);
                      return (
                        <li key={c.id}>
                          <bdi className="font-hebrew">{sourceTitle(from)}</bdi> {RELATION_LABELS[c.relation].en}{" "}
                          <bdi className="font-hebrew">{toName}</bdi>
                          {c.note && <span className="text-muted"> — {c.note}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          );
        })}
      </article>
    </div>
  );
}

function SourceList({
  list,
  all,
  day,
  note,
  depth,
}: {
  list: SourceWithImages[];
  all: SourceWithImages[];
  day: Day;
  note: (kind: string, id: string, saved: string) => string;
  depth: number;
}) {
  return (
    <ol className={depth ? "mt-2 space-y-3 border-r-2 border-line pr-4" : "mt-2 space-y-4"} dir="rtl">
      {list.map((s) => {
        const sub = sourceSubtitle(s, day);
        const n = note("source", s.id, s.notes);
        const kids = all.filter((x) => x.parentSourceId === s.id);
        return (
          <li key={s.id}>
            <p className="font-hebrew text-lg leading-snug">
              {sourceTitle(s)}
              {s.type.trim() && s.sefer.trim() && <span className="mr-2 text-sm text-muted">({s.type})</span>}
            </p>
            {sub && <p className="font-hebrew text-[15px] text-muted">{sub}</p>}
            {n.trim() && <Paragraphs text={n} />}
            {kids.length > 0 && <SourceList list={kids} all={all} day={day} note={note} depth={depth + 1} />}
          </li>
        );
      })}
    </ol>
  );
}

/** Notes as paragraphs; each line keeps its own direction (Hebrew right, English left). */
function Paragraphs({ text }: { text: string }) {
  return (
    <div className="mt-1 space-y-1 text-[15px] leading-7">
      {text.split("\n").map((line, i) =>
        line.trim() ? (
          <p key={i} dir="auto">
            {line}
          </p>
        ) : (
          <div key={i} className="h-2" />
        ),
      )}
    </div>
  );
}
