"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  addSugyaToDay,
  deletePassage,
  moveSugyaInDay,
  removeSugyaFromDay,
  renameSugya,
  savePassage,
  updatePassage,
} from "@/app/actions";
import { ChevronDown, ChevronLeft, ChevronRight, Locate, Plus, Star, Trash } from "@/components/icons";
import { passageKindLabel } from "@/components/sources/names";
import type { DaySugya } from "@/lib/data";
import type { GemaraPassage, TextKind } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import {
  COMMENTARIES,
  GEMARA_VERSIONS,
  splitWords,
  type AmudText,
  type CommentaryKind,
  type CommentaryText,
} from "@/lib/gemara-shared";
import { dafLabelHe, getMasechta, hebrewNumeral, stepAmud } from "@/lib/masechtos";

type Loc = { daf: number; amud: string; version: string };
const locKey = (l: Loc) => `${l.daf}${l.amud}|${l.version}`;

/** A word position in the Gemara (c = -1) or in one Rashi/Tosafos comment. */
type Sel = { k: TextKind; s: number; c: number; w: number };
const sameUnit = (a: Sel, b: Sel) => a.k === b.k && (a.k === "gemara" || (a.s === b.s && a.c === b.c));
const order = (a: Sel, b: Sel) => a.s - b.s || a.w - b.w;
type Range = { s: Sel; e: Sel };
const inRange = (p: Sel, r: Range | null) => !!r && sameUnit(p, r.s) && order(r.s, p) <= 0 && order(p, r.e) <= 0;
const passageRange = (p: GemaraPassage): Range => {
  const c = p.textKind === "gemara" ? -1 : (p.commentIndex ?? 0);
  return {
    s: { k: p.textKind, s: p.startSegment, c, w: p.startWord },
    e: { k: p.textKind, s: p.endSegment, c, w: p.endWord },
  };
};

function readPref(key: string, fallback: boolean) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}
function writePref(key: string, v: boolean) {
  try {
    localStorage.setItem(key, v ? "1" : "0");
  } catch {}
}

export function GemaraWorkspace({
  shiurId,
  masechta,
  initial,
  initialText,
  initialError,
  passages,
  sugyos,
  knownSugyos,
  connectionCounts = {},
}: {
  shiurId: string;
  masechta: string;
  initial: Loc;
  initialText: AmudText | null;
  initialError: string | null;
  passages: GemaraPassage[];
  sugyos: DaySugya[];
  knownSugyos: string[];
  connectionCounts?: Record<string, number>;
}) {
  const router = useRouter();
  const m = getMasechta(masechta)!;
  const textCache = useRef(new Map<string, AmudText>(initialText ? [[locKey(initial), initialText]] : []));
  const commCache = useRef(new Map<string, CommentaryText>());
  const [loc, setLoc] = useState<Loc>(initial);
  const [text, setText] = useState<AmudText | null>(initialText);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);
  const [showComm, setShowComm] = useState(true);
  const [comm, setComm] = useState<Partial<Record<CommentaryKind, CommentaryText>>>({});
  const [commError, setCommError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [anchor, setAnchor] = useState<Sel | null>(null);
  const [end, setEnd] = useState<Sel | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [lastSugya, setLastSugya] = useState<string | null>(sugyos[0]?.sugyaId ?? null);
  const textRef = useRef<HTMLDivElement>(null);

  useEffect(() => setShowComm(readPref("reader:commentary", true)), []);

  const loadComm = useCallback(
    async (daf: number, amud: string) => {
      const out: Partial<Record<CommentaryKind, CommentaryText>> = {};
      setCommError(null);
      await Promise.all(
        (Object.keys(COMMENTARIES) as CommentaryKind[]).map(async (k) => {
          const key = `${k}|${daf}${amud}`;
          const hit = commCache.current.get(key);
          if (hit) {
            out[k] = hit;
            return;
          }
          try {
            const res = await fetch(`/api/sefaria?m=${encodeURIComponent(masechta)}&d=${daf}&a=${amud}&k=${k}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            commCache.current.set(key, data);
            out[k] = data;
          } catch (e) {
            setCommError(e instanceof Error && e.message ? e.message : "Couldn't load Rashi and Tosafos.");
          }
        }),
      );
      setComm(out);
    },
    [masechta],
  );

  useEffect(() => {
    if (showComm) loadComm(loc.daf, loc.amud);
  }, [showComm, loc.daf, loc.amud, loadComm]);

  const load = useCallback(
    async (next: Loc) => {
      setLoc(next);
      setAnchor(null);
      setEnd(null);
      setExpanded(new Set());
      const hit = textCache.current.get(locKey(next));
      if (hit) {
        setText(hit);
        setError(null);
        return hit;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/sefaria?m=${encodeURIComponent(masechta)}&d=${next.daf}&a=${next.amud}&v=${encodeURIComponent(next.version)}`,
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not load the text.");
        textCache.current.set(locKey(next), data);
        setText(data);
        return data as AmudText;
      } catch (e) {
        setText(null);
        setError(e instanceof Error ? e.message : "Could not load the text.");
        return null;
      } finally {
        setLoading(false);
      }
    },
    [masechta],
  );

  const words = useMemo(() => (text ? text.segments.map(splitWords) : []), [text]);
  const commWords = useMemo(() => {
    const out: Partial<Record<CommentaryKind, string[][][]>> = {};
    for (const k of Object.keys(comm) as CommentaryKind[])
      out[k] = comm[k]!.lines.map((line) => line.map((c) => splitWords(c.text)));
    return out;
  }, [comm]);

  /** Passages whose words are on screen now. */
  const here = useMemo(
    () =>
      passages.filter(
        (p) =>
          p.daf === loc.daf &&
          p.amud === loc.amud &&
          (p.textKind === "gemara" ? p.versionTitle === loc.version : showComm),
      ),
    [passages, loc, showComm],
  );

  const marks = useMemo(() => {
    const map = new Map<string, { primary: boolean }>();
    const mark = (key: string, primary: boolean) => map.set(key, { primary: (map.get(key)?.primary ?? false) || primary });
    for (const p of here) {
      const r = passageRange(p);
      if (p.textKind === "gemara") {
        for (let seg = r.s.s; seg <= r.e.s && seg < words.length; seg++) {
          const from = seg === r.s.s ? r.s.w : 0;
          const to = seg === r.e.s ? r.e.w : words[seg].length - 1;
          for (let w = from; w <= to; w++) mark(`gemara:${seg}:-1:${w}`, p.isPrimary);
        }
      } else {
        for (let w = r.s.w; w <= r.e.w; w++) mark(`${p.textKind}:${r.s.s}:${r.s.c}:${w}`, p.isPrimary);
      }
    }
    return map;
  }, [here, words]);

  const range: Range | null = useMemo(() => {
    if (!anchor) return null;
    const b = end ?? anchor;
    return order(anchor, b) <= 0 ? { s: anchor, e: b } : { s: b, e: anchor };
  }, [anchor, end]);

  const focusRange = useMemo(() => {
    const p = here.find((x) => x.id === focusId);
    return p ? passageRange(p) : null;
  }, [here, focusId]);

  const snapshot = (r: Range) => {
    const parts: string[] = [];
    for (let seg = r.s.s; seg <= r.e.s; seg++) {
      const line = r.s.k === "gemara" ? words[seg] : commWords[r.s.k]?.[seg]?.[r.s.c];
      if (!line) continue;
      const from = seg === r.s.s ? r.s.w : 0;
      const to = seg === r.e.s ? r.e.w : line.length - 1;
      parts.push(line.slice(from, to + 1).join(" "));
    }
    return parts.join(" ");
  };

  const onWord = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(".w[data-s]");
    if (!el) return;
    const pos: Sel = {
      k: (el.dataset.k as TextKind) ?? "gemara",
      s: Number(el.dataset.s),
      c: el.dataset.c !== undefined ? Number(el.dataset.c) : -1,
      w: Number(el.dataset.w),
    };
    setFocusId(null);
    if (anchor && (e.shiftKey || !end) && sameUnit(anchor, pos)) setEnd(pos);
    else {
      setAnchor(pos);
      setEnd(null);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAnchor(null);
        setEnd(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleComm = () => {
    const next = !showComm;
    setShowComm(next);
    writePref("reader:commentary", next);
    setAnchor(null);
    setEnd(null);
  };

  const locate = async (p: GemaraPassage) => {
    const target = { daf: p.daf, amud: p.amud, version: p.textKind === "gemara" ? p.versionTitle : loc.version };
    if (p.textKind !== "gemara" && !showComm) {
      setShowComm(true);
      writePref("reader:commentary", true);
    }
    if (locKey(target) !== locKey(loc)) await load(target);
    if (p.textKind !== "gemara") setExpanded((s) => new Set(s).add(p.startSegment));
    setFocusId(p.id);
    setTimeout(() => {
      const sel =
        p.textKind === "gemara"
          ? `[data-k="gemara"][data-s="${p.startSegment}"][data-w="${p.startWord}"]`
          : `[data-k="${p.textKind}"][data-s="${p.startSegment}"][data-c="${p.commentIndex}"][data-w="${p.startWord}"]`;
      const els = Array.from(textRef.current?.querySelectorAll<HTMLElement>(sel) ?? []);
      (els.find((el) => el.offsetParent !== null) ?? els[0])?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 400);
  };

  const cls = (pos: Sel): string[] => {
    const mk = marks.get(`${pos.k}:${pos.s}:${pos.c}:${pos.w}`);
    const out = ["w"];
    if (mk) out.push("marked");
    if (mk?.primary) out.push("primary");
    if (inRange(pos, focusRange)) out.push("focus");
    if (end && inRange(pos, range)) out.push("selecting");
    if (anchor && !end && sameUnit(anchor, pos) && order(anchor, pos) === 0) out.push("anchor");
    return out;
  };

  /** Words of one unit (a Gemara line or one comment); the space between two marked words is shaded too. */
  const renderWords = (list: string[], base: Omit<Sel, "w">, dhCount = 0) =>
    list.map((w, wi) => {
      const c = cls({ ...base, w: wi });
      const nxt = wi + 1 < list.length ? cls({ ...base, w: wi + 1 }) : [];
      const gap = c.filter((x) => x !== "anchor" && x !== "w" && nxt.includes(x));
      return (
        <Fragment key={wi}>
          <span
            className={`${c.join(" ")}${wi < dhCount ? " dh" : ""}`}
            data-k={base.k}
            data-s={base.s}
            data-w={wi}
            {...(base.c >= 0 ? { "data-c": base.c } : {})}
          >
            {w}
          </span>
          <span className={gap.length ? `w gap ${gap.join(" ")}` : undefined}> </span>
        </Fragment>
      );
    });

  const commentsFor = (k: CommentaryKind, si: number) => comm[k]?.lines[si] ?? [];

  const prevAmud = stepAmud(masechta, loc.daf, loc.amud, -1);
  const nextAmud = stepAmud(masechta, loc.daf, loc.amud, 1);
  const selText = range && end ? snapshot(range) : "";
  const wholeComment =
    anchor && !end && anchor.k !== "gemara" ? (commWords[anchor.k]?.[anchor.s]?.[anchor.c]?.length ?? 0) : 0;

  const markWholeComment = () => {
    if (!anchor || anchor.k === "gemara" || wholeComment === 0) return;
    setAnchor({ ...anchor, w: 0 });
    setEnd({ ...anchor, w: wholeComment - 1 });
  };

  const toggleRow = (si: number) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(si)) n.delete(si);
      else n.add(si);
      return n;
    });

  return (
    <div>
      <SugyaGroups
        shiurId={shiurId}
        sugyos={sugyos}
        knownSugyos={knownSugyos}
        passages={passages}
        masechtaHe={m.he}
        focusId={focusId}
        connectionCounts={connectionCounts}
        onLocate={locate}
        onChanged={() => router.refresh()}
      />

      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-line px-2 py-2 sm:px-3" dir="rtl">
          <button
            className="btn-text rounded px-2 py-1 hover:bg-paper"
            disabled={!prevAmud || loading}
            onClick={() => prevAmud && load({ ...loc, ...prevAmud })}
            aria-label="Previous amud"
          >
            <ChevronRight />
            <span className="font-hebrew text-base">{prevAmud ? dafLabelHe(prevAmud.daf, prevAmud.amud) : ""}</span>
          </button>
          <span className="font-hebrew text-xl leading-tight">
            {m.he} {dafLabelHe(loc.daf, loc.amud)}
          </span>
          <button
            className="btn-text rounded px-2 py-1 hover:bg-paper"
            disabled={!nextAmud || loading}
            onClick={() => nextAmud && load({ ...loc, ...nextAmud })}
            aria-label="Next amud"
          >
            <span className="font-hebrew text-base">{nextAmud ? dafLabelHe(nextAmud.daf, nextAmud.amud) : ""}</span>
            <ChevronLeft />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-xs text-muted sm:px-6">
          <span className="min-w-0">{anchor && !end ? "Now tap the last word" : "Tap the first word, then the last"}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleComm}
              aria-pressed={showComm}
              className={`font-hebrew whitespace-nowrap rounded border px-2 py-0.5 text-[13px] ${showComm ? "border-ink bg-ink text-paper" : "border-line hover:text-ink"}`}
            >
              רש״י ותוספות
            </button>
            <div className="flex shrink-0 rounded border border-line p-0.5" role="group" aria-label="Text version">
              {GEMARA_VERSIONS.map((v) => (
                <button
                  key={v.title}
                  onClick={() => v.title !== loc.version && load({ ...loc, version: v.title })}
                  aria-pressed={loc.version === v.title}
                  className={`font-hebrew whitespace-nowrap rounded px-2 py-0.5 text-[13px] ${loc.version === v.title ? "bg-ink text-paper" : "hover:text-ink"}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-4 pb-6 pt-3 sm:px-6" aria-busy={loading}>
          {error ? (
            <div className="py-10 text-center">
              <p className="text-danger">{error}</p>
              <button className="btn-ghost mt-4" onClick={() => load(loc)}>
                Try again
              </button>
            </div>
          ) : !text ? (
            <p className="py-10 text-center text-muted">Loading…</p>
          ) : (
            <div
              ref={textRef}
              className={`select-none transition-opacity ${loading ? "opacity-40" : ""}`}
              dir="rtl"
              lang="he"
              onClick={onWord}
            >
              {!showComm ? (
                <div className="gemara">
                  {words.map((seg, si) => (
                    <span key={si}>
                      <span className="seg-num">{hebrewNumeral(si + 1)}</span>
                      {renderWords(seg, { k: "gemara", s: si, c: -1 })}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="gemara">
                  <div className="mb-1 hidden grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)] gap-x-6 lg:grid">
                    <span className="comm-label">רש״י</span>
                    <span />
                    <span className="comm-label">תוספות</span>
                  </div>
                  {words.map((seg, si) => {
                    const rashi = commentsFor("rashi", si);
                    const tos = commentsFor("tosafot", si);
                    const open = expanded.has(si);
                    const column = (k: CommentaryKind, list: { text: string; dh: number }[], lgOrder: string) => (
                      <div className={`${open ? "block" : "hidden"} min-w-0 lg:block ${lgOrder}`}>
                        {list.length > 0 && (
                          <div className="mt-2 border-r-2 border-line pr-3 lg:mt-1.5 lg:border-0 lg:pr-0">
                            <span className="comm-label lg:hidden">{COMMENTARIES[k].he}</span>
                            {list.map((c, ci) => (
                              <p key={ci} className="comm">
                                {renderWords(commWords[k]?.[si]?.[ci] ?? [], { k, s: si, c: ci }, c.dh)}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                    return (
                      <div
                        key={si}
                        className="seg-row border-b border-line/70 py-2.5 last:border-0 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-x-6"
                      >
                        <div className="gemara-seg min-w-0 lg:order-2">
                          <span className="seg-num">{hebrewNumeral(si + 1)}</span>
                          {renderWords(seg, { k: "gemara", s: si, c: -1 })}
                        </div>
                        {(rashi.length > 0 || tos.length > 0) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleRow(si);
                            }}
                            className="font-hebrew mt-1 inline-flex items-center gap-2 rounded px-1.5 py-0.5 text-[13px] text-muted hover:bg-paper hover:text-ink lg:hidden"
                            aria-expanded={open}
                          >
                            {rashi.length > 0 && <span>רש״י{rashi.length > 1 ? ` (${rashi.length})` : ""}</span>}
                            {tos.length > 0 && <span>תוס׳{tos.length > 1 ? ` (${tos.length})` : ""}</span>}
                            <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
                          </button>
                        )}
                        {column("rashi", rashi, "lg:order-1")}
                        {column("tosafot", tos, "lg:order-3")}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {text && (
          <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-faint sm:px-6">
            {text.sample ? (
              <span className="text-danger">Development sample text — Sefaria was unreachable.</span>
            ) : (
              <>
                Gemara: {text.versionTitle} ({text.license}).
                {showComm && comm.rashi && (
                  <>
                    {" "}
                    Rashi &amp; Tosafos: {comm.rashi.versionTitle} ({comm.rashi.license}).
                  </>
                )}{" "}
                Via{" "}
                <a
                  className="underline hover:text-muted"
                  href={`https://www.sefaria.org/${encodeURIComponent(text.ref)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Sefaria
                </a>
                .
              </>
            )}
            {showComm && commError && <span className="ml-1 text-danger">{commError}</span>}
          </p>
        )}
      </div>

      {anchor && (
        <SelectionBar
          key={`${anchor.k}:${anchor.s}:${anchor.c}`}
          ready={Boolean(end)}
          kind={anchor.k}
          preview={selText}
          hasPassages={passages.length > 0}
          sugyos={sugyos}
          defaultSugya={lastSugya}
          canMarkWhole={wholeComment > 0}
          onWholeComment={markWholeComment}
          onCancel={() => {
            setAnchor(null);
            setEnd(null);
          }}
          onSave={async (label, isPrimary, sugyaId) => {
            if (!range || !end) return { ok: false, error: "Select the last word first." };
            const res = await savePassage({
              shiurId,
              masechta,
              daf: loc.daf,
              amud: loc.amud,
              versionTitle: loc.version,
              startSegment: range.s.s,
              startWord: range.s.w,
              endSegment: range.e.s,
              endWord: range.e.w,
              textKind: range.s.k,
              commentIndex: range.s.k === "gemara" ? null : range.s.c,
              label,
              isPrimary,
              sugyaId,
            });
            if (res.ok) {
              setLastSugya(sugyaId);
              setAnchor(null);
              setEnd(null);
              router.refresh();
            }
            return res;
          }}
        />
      )}
    </div>
  );
}

/* ───────────────────────── Sugyos and their passages ───────────────────────── */

function SugyaGroups({
  shiurId,
  sugyos,
  knownSugyos,
  passages,
  masechtaHe,
  focusId,
  connectionCounts,
  onLocate,
  onChanged,
}: {
  shiurId: string;
  sugyos: DaySugya[];
  knownSugyos: string[];
  passages: GemaraPassage[];
  masechtaHe: string;
  focusId: string | null;
  connectionCounts: Record<string, number>;
  onLocate: (p: GemaraPassage) => void;
  onChanged: () => void;
}) {
  const unassigned = passages.filter((p) => !p.sugyaId || !sugyos.some((s) => s.sugyaId === p.sugyaId));
  const card = (p: GemaraPassage) => (
    <PassageCard
      key={p.id}
      p={p}
      masechtaHe={masechtaHe}
      sugyos={sugyos}
      focused={focusId === p.id}
      connected={connectionCounts[p.id] ?? 0}
      onLocate={() => onLocate(p)}
      onChanged={onChanged}
    />
  );

  return (
    <div className="space-y-6">
      {sugyos.map((s, i) => {
        const list = passages.filter((p) => p.sugyaId === s.sugyaId);
        return (
          <div key={s.linkId}>
            <SugyaHeader s={s} first={i === 0} last={i === sugyos.length - 1} onChanged={onChanged} />
            {list.length ? (
              <ol className="mt-3 space-y-3">{list.map(card)}</ol>
            ) : (
              <p className="mt-2 text-sm text-faint">No passages in this sugya yet. Mark them in the text below.</p>
            )}
          </div>
        );
      })}

      {unassigned.length > 0 && (
        <div>
          {sugyos.length > 0 && <p className="label mb-2">Not in a sugya</p>}
          <ol className="space-y-3">{unassigned.map(card)}</ol>
        </div>
      )}

      {passages.length === 0 && sugyos.length === 0 && (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
          Add the sugyos learned today, then mark the exact lines — in the Gemara, Rashi or Tosafos — in the text below.
        </p>
      )}

      <AddSugya
        shiurId={shiurId}
        known={knownSugyos.filter((k) => !sugyos.some((s) => s.title === k))}
        onChanged={onChanged}
      />
    </div>
  );
}

function SugyaHeader({ s, first, last, onChanged }: { s: DaySugya; first: boolean; last: boolean; onChanged: () => void }) {
  const [title, setTitle] = useState(s.title);
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setTitle(s.title), [s.title]);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      onChanged();
    });
  return (
    <div className="border-b border-line-strong pb-1.5">
      <div className="flex items-center gap-1">
        <span className="label mr-1 shrink-0">Sugya</span>
        <input
          aria-label="Sugya name"
          dir="auto"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== s.title && run(() => renameSugya(s.sugyaId, title))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="font-hebrew min-w-0 flex-1 bg-transparent text-xl outline-none"
          maxLength={200}
        />
        <Link href={`/sugya/${s.sugyaId}`} className="btn-text shrink-0 px-1 text-xs" title="Everything learned in this sugya">
          All days
        </Link>
        <IconBtn label="Move sugya up" disabled={first || pending} onClick={() => run(() => moveSugyaInDay(s.linkId, -1))}>
          <ChevronDown className="h-4 w-4 rotate-180" />
        </IconBtn>
        <IconBtn label="Move sugya down" disabled={last || pending} onClick={() => run(() => moveSugyaInDay(s.linkId, 1))}>
          <ChevronDown className="h-4 w-4" />
        </IconBtn>
        <IconBtn label="Remove sugya from this day" onClick={() => setConfirm(true)}>
          <Trash />
        </IconBtn>
      </div>
      {s.otherDays.length > 0 && (
        <p className="text-xs text-muted">
          Also learned{" "}
          {s.otherDays.map((d, i) => (
            <Fragment key={d.shiurId}>
              {i > 0 && ", "}
              <Link href={`/shiur/${d.shiurId}`} className="underline underline-offset-2 hover:text-ink">
                {formatDate(d.date, true)}
              </Link>
            </Fragment>
          ))}
        </p>
      )}
      {confirm && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <span>Remove this sugya from today? Its passages stay on the day.</span>
          <button className="btn-ghost !border-danger !py-1 !text-danger" onClick={() => run(() => removeSugyaFromDay(s.linkId))}>
            Remove
          </button>
          <button className="btn-text" onClick={() => setConfirm(false)}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function AddSugya({ shiurId, known, onChanged }: { shiurId: string; known: string[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const res = await addSugyaToDay(shiurId, title);
      if (!res.ok) {
        setError(res.error ?? "Couldn't add.");
        return;
      }
      setTitle("");
      setOpen(false);
      setError(null);
      onChanged();
    });
  if (!open)
    return (
      <button className="btn-text" onClick={() => setOpen(true)}>
        <Plus /> Add a sugya
      </button>
    );
  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          autoFocus
          dir="auto"
          list="known-sugyos"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && title.trim() && submit()}
          placeholder="Sugya name — or pick an earlier one to continue it"
          className="field !py-2 sm:flex-1"
          maxLength={200}
          aria-label="New sugya name"
        />
        <datalist id="known-sugyos">
          {known.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        <div className="flex gap-2">
          <button className="btn-primary !py-2" disabled={!title.trim() || pending} onClick={submit}>
            Add
          </button>
          <button className="btn-ghost" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

/* ───────────────────────── Selection bar ───────────────────────── */

function SelectionBar({
  ready,
  kind,
  preview,
  hasPassages,
  sugyos,
  defaultSugya,
  canMarkWhole,
  onWholeComment,
  onCancel,
  onSave,
}: {
  ready: boolean;
  kind: TextKind;
  preview: string;
  hasPassages: boolean;
  sugyos: DaySugya[];
  defaultSugya: string | null;
  canMarkWhole: boolean;
  onWholeComment: () => void;
  onCancel: () => void;
  onSave: (label: string, isPrimary: boolean, sugyaId: string | null) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [label, setLabel] = useState("");
  const [primary, setPrimary] = useState(!hasPassages);
  const [sugya, setSugya] = useState<string>(
    defaultSugya && sugyos.some((s) => s.sugyaId === defaultSugya) ? defaultSugya : (sugyos[0]?.sugyaId ?? ""),
  );
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const wordCount = preview ? preview.split(" ").length : 0;
  const save = () =>
    start(async () => {
      const r = await onSave(label, primary, sugya || null);
      if (!r.ok) setError(r.error ?? "Couldn't save.");
    });

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="card mx-auto max-w-3xl p-4 shadow-[0_8px_30px_rgba(31,27,22,0.14)]">
        {ready ? (
          <>
            <p className={`line-clamp-2 leading-relaxed ${kind === "gemara" ? "font-hebrew text-lg" : "comm"}`} dir="rtl">
              {preview}
            </p>
            <p className="mt-1 text-xs text-faint">
              {kind !== "gemara" && <span className="font-hebrew">{COMMENTARIES[kind].he} · </span>}
              {wordCount} words
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                dir="auto"
                placeholder="Label (optional) — e.g. הקושיא"
                className="field !py-2"
                maxLength={200}
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && !pending && save()}
              />
              {sugyos.length > 0 && (
                <select value={sugya} onChange={(e) => setSugya(e.target.value)} className="field !py-2" aria-label="Sugya">
                  {sugyos.map((s) => (
                    <option key={s.sugyaId} value={s.sugyaId}>
                      Sugya: {s.title}
                    </option>
                  ))}
                  <option value="">Not in a sugya</option>
                </select>
              )}
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={primary}
                onChange={(e) => setPrimary(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-ink)]"
              />
              Main passage of the day
            </label>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">Tap the last word. Tap the same word to mark just one word.</p>
            {canMarkWhole && (
              <button className="btn-ghost !py-1.5" onClick={onWholeComment}>
                Mark the whole <span className="font-hebrew">{COMMENTARIES[kind as CommentaryKind].he}</span>
              </button>
            )}
          </div>
        )}
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          {ready && (
            <button className="btn-primary" disabled={pending} onClick={save}>
              {pending ? "Saving…" : "Save passage"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Passage card ───────────────────────── */

function PassageCard({
  p,
  masechtaHe,
  sugyos,
  focused,
  connected,
  onLocate,
  onChanged,
}: {
  p: GemaraPassage;
  masechtaHe: string;
  sugyos: DaySugya[];
  focused: boolean;
  connected: number;
  onLocate: () => void;
  onChanged: () => void;
}) {
  const [label, setLabel] = useState(p.label);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => setLabel(p.label), [p.label]);
  const isComm = p.textKind !== "gemara";
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      onChanged();
    });

  return (
    <li
      className={`card relative px-4 py-3.5 transition-colors ${focused ? "border-mark-strong" : ""} ${p.isPrimary ? "border-l-[3px] border-l-mark-strong" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        {p.isPrimary && <span className="font-medium uppercase tracking-[0.08em] text-ink">Main passage</span>}
        <span className={isComm ? "font-hebrew text-sm text-ink" : p.isPrimary ? "hidden" : "uppercase tracking-[0.08em]"}>
          {passageKindLabel(p)}
        </span>
        <span className="font-hebrew text-sm text-ink/70" dir="rtl">
          {masechtaHe} {dafLabelHe(p.daf, p.amud)}
        </span>
        {connected > 0 && (
          <span className="rounded bg-paper px-1.5 py-0.5 text-[11px]">
            {connected} source{connected === 1 ? "" : "s"}
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          <IconBtn label="Show in text" onClick={onLocate}>
            <Locate />
          </IconBtn>
          {!p.isPrimary && (
            <IconBtn label="Make main passage" disabled={pending} onClick={() => run(() => updatePassage(p.id, { isPrimary: true }))}>
              <Star />
            </IconBtn>
          )}
          <IconBtn label="Delete passage" onClick={() => setConfirmDelete(true)}>
            <Trash />
          </IconBtn>
        </div>
      </div>
      <input
        aria-label="Passage label"
        dir="auto"
        value={label}
        placeholder="Add a label…"
        onChange={(e) => setLabel(e.target.value)}
        onBlur={() => label !== p.label && run(() => updatePassage(p.id, { label }))}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="mt-1 w-full bg-transparent text-[15px] font-medium outline-none placeholder:font-normal placeholder:text-faint"
        maxLength={200}
      />
      <button type="button" onClick={onLocate} className="mt-1 block w-full text-right">
        <p className={`line-clamp-3 leading-relaxed text-ink/85 ${isComm ? "comm" : "font-hebrew text-lg"}`} dir="rtl">
          {p.textSnapshot}
        </p>
      </button>
      {sugyos.length > 1 && (
        <label className="mt-2 flex items-center gap-2 text-xs text-muted">
          Sugya
          <select
            value={p.sugyaId ?? ""}
            onChange={(e) => run(() => updatePassage(p.id, { sugyaId: e.target.value || null }))}
            className="rounded border border-line bg-surface px-1.5 py-0.5 text-ink"
          >
            {sugyos.map((s) => (
              <option key={s.sugyaId} value={s.sugyaId}>
                {s.title}
              </option>
            ))}
            <option value="">Not in a sugya</option>
          </select>
        </label>
      )}
      {confirmDelete && (
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-sm">
          <span>
            Delete this passage?
            {connected > 0 && (
              <span className="block text-danger">
                {connected} source connection{connected === 1 ? "" : "s"} to it will be removed too.
              </span>
            )}
          </span>
          <button className="btn-ghost !border-danger !py-1 !text-danger" disabled={pending} onClick={() => run(() => deletePassage(p.id))}>
            Delete
          </button>
          <button className="btn-text" onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </div>
      )}
    </li>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded p-1.5 text-faint transition-colors hover:bg-paper hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}
