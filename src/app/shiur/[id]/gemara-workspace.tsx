"use client";

import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { savePassage } from "@/app/actions";
import { ChevronDown, ChevronLeft, ChevronRight } from "@/components/icons";
import type { DaySugya } from "@/lib/data";
import type { GemaraPassage, TextKind } from "@/lib/db/schema";
import {
  COMMENTARIES,
  GEMARA_VERSIONS,
  splitWords,
  type AmudText,
  type CommentaryKind,
  type CommentaryText,
} from "@/lib/gemara-shared";
import { dafLabelHe, getMasechta, hebrewNumeral, stepAmud } from "@/lib/masechtos";
import { vilnaPageUrl } from "@/lib/vilna";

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
}: {
  shiurId: string;
  masechta: string;
  initial: Loc;
  initialText: AmudText | null;
  initialError: string | null;
  passages: GemaraPassage[];
  sugyos: DaySugya[];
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
  const [expanded, setExpanded] = useState<Set<number>>(new Set()); // lines whose Rashi is open (phone)
  const [tosOpen, setTosOpen] = useState<Set<number>>(new Set()); // lines whose Tosafos is open (closed by default)
  const [anchor, setAnchor] = useState<Sel | null>(null);
  const [end, setEnd] = useState<Sel | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [lastSugya, setLastSugya] = useState<string | null>(sugyos[0]?.sugyaId ?? null);
  const textRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<HTMLDivElement>(null);

  const [pageView, setPageView] = useState(false); // show the printed Vilna page instead of the text
  useEffect(() => {
    setShowComm(readPref("reader:commentary", true));
    setPageView(readPref("reader:page", false));
  }, []);
  const togglePage = () => {
    const next = !pageView;
    setPageView(next);
    writePref("reader:page", next);
    setAnchor(null);
    setEnd(null);
  };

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
      setTosOpen(new Set());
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
    if (pageView) {
      setPageView(false);
      writePref("reader:page", false);
    }
    const target = { daf: p.daf, amud: p.amud, version: p.textKind === "gemara" ? p.versionTitle : loc.version };
    if (p.textKind !== "gemara" && !showComm) {
      setShowComm(true);
      writePref("reader:commentary", true);
    }
    if (locKey(target) !== locKey(loc)) await load(target);
    if (p.textKind === "rashi") setExpanded((s) => new Set(s).add(p.startSegment));
    if (p.textKind === "tosafot") setTosOpen((s) => new Set(s).add(p.startSegment));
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

  // "Show in text" from a topic below.
  const locateRef = useRef(locate);
  locateRef.current = locate;
  useEffect(() => {
    const on = (e: Event) => {
      const p = passages.find((x) => x.id === (e as CustomEvent<string>).detail);
      if (p) locateRef.current(p);
    };
    window.addEventListener("shiur:locate", on);
    return () => window.removeEventListener("shiur:locate", on);
  }, [passages]);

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

  const toggleIn = (set: React.Dispatch<React.SetStateAction<Set<number>>>, si: number) =>
    set((s) => {
      const n = new Set(s);
      if (n.has(si)) n.delete(si);
      else n.add(si);
      return n;
    });

  /** Lines whose Tosafos holds one of your highlights, so the closed button can show a dot. */
  const tosHighlighted = useMemo(
    () => new Set(here.filter((p) => p.textKind === "tosafot").map((p) => p.startSegment)),
    [here],
  );

  return (
    <div>


      <div className="card overflow-hidden" ref={readerRef}>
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
          <span className="min-w-0">
            {pageView ? "The printed Vilna page" : anchor && !end ? "Now tap the last word" : "Tap the first word, then the last"}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={togglePage}
              aria-pressed={pageView}
              title="Show the printed Vilna page"
              className={`font-hebrew whitespace-nowrap rounded border px-2 py-0.5 text-[13px] ${pageView ? "border-ink bg-ink text-paper" : "border-line hover:text-ink"}`}
            >
              צורת הדף
            </button>
            <button
              hidden={pageView}
              onClick={toggleComm}
              aria-pressed={showComm}
              className={`font-hebrew whitespace-nowrap rounded border px-2 py-0.5 text-[13px] ${showComm ? "border-ink bg-ink text-paper" : "border-line hover:text-ink"}`}
            >
              רש״י ותוספות
            </button>
            <div className={`${pageView ? "hidden" : "flex"} shrink-0 rounded border border-line p-0.5`} role="group" aria-label="Text version">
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
          {pageView ? (
            <VilnaPage masechta={masechta} daf={loc.daf} amud={loc.amud} />
          ) : error ? (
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
                    const rOpen = expanded.has(si);
                    const tOpen = tosOpen.has(si);
                    const comments = (k: CommentaryKind, list: { text: string; dh: number }[]) => (
                      <div className="mt-2 border-r-2 border-line pr-3 lg:mt-1.5 lg:border-0 lg:pr-0">
                        <span className="comm-label lg:hidden">{COMMENTARIES[k].he}</span>
                        {list.map((c, ci) => (
                          <p key={ci} className="comm">
                            {renderWords(commWords[k]?.[si]?.[ci] ?? [], { k, s: si, c: ci }, c.dh)}
                          </p>
                        ))}
                      </div>
                    );
                    const toggle = (k: CommentaryKind, open: boolean, count: number, display = "inline-flex") => (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleIn(k === "rashi" ? setExpanded : setTosOpen, si);
                        }}
                        aria-expanded={open}
                        aria-label={`${open ? "Hide" : "Show"} ${COMMENTARIES[k].en} on line ${si + 1}`}
                        className={`font-hebrew ${display} items-center gap-1 rounded border px-1.5 py-0.5 text-[13px] transition-colors ${
                          open ? "border-line-strong bg-paper text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink"
                        }`}
                      >
                        {k === "rashi" ? "רש״י" : "תוס׳"}
                        {count > 1 ? ` ${count}` : ""}
                        {k === "tosafot" && tosHighlighted.has(si) && (
                          <span className="h-1.5 w-1.5 rounded-full bg-mark-strong" aria-label="has your highlight" />
                        )}
                        <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
                      </button>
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
                        {/* Phone: one button per commentary under the line */}
                        {(rashi.length > 0 || tos.length > 0) && (
                          <div className="mt-1 flex gap-2 lg:hidden">
                            {rashi.length > 0 && toggle("rashi", rOpen, rashi.length)}
                            {tos.length > 0 && toggle("tosafot", tOpen, tos.length)}
                          </div>
                        )}
                        {/* Rashi: always beside the Gemara on a computer; opened per line on a phone */}
                        <div className={`${rOpen ? "block" : "hidden"} min-w-0 lg:order-1 lg:block`}>
                          {rashi.length > 0 && comments("rashi", rashi)}
                        </div>
                        {/* Tosafos: closed by default everywhere, opened per line */}
                        <div className={`${tOpen ? "block" : "hidden"} min-w-0 lg:order-3 lg:block`}>
                          {tos.length > 0 && toggle("tosafot", tOpen, tos.length, "hidden lg:mt-1 lg:inline-flex")}
                          {tos.length > 0 && tOpen && comments("tosafot", tos)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {text && !pageView && (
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
                <select value={sugya} onChange={(e) => setSugya(e.target.value)} className="field !py-2" aria-label="Topic">
                  {sugyos.map((s) => (
                    <option key={s.sugyaId} value={s.sugyaId}>
                      Topic: {s.title}
                    </option>
                  ))}
                  <option value="">Not in a topic</option>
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

/** The printed Vilna page for the amud, shown from HebrewBooks.org (not copied into the app). */
function VilnaPage({ masechta, daf, amud }: { masechta: string; daf: number; amud: string }) {
  const url = vilnaPageUrl(masechta, daf, amud);
  if (!url) return <p className="py-10 text-center text-muted">The printed page isn&apos;t available for this masechta.</p>;
  return (
    <div>
      <div className="relative overflow-hidden rounded-md border border-line bg-paper">
        <p className="absolute inset-x-0 top-1/3 text-center text-sm text-faint">Loading the page from HebrewBooks…</p>
        <iframe
          key={url}
          src={url}
          title={`Vilna page, ${masechta} ${daf}${amud}`}
          className="relative h-[78vh] w-full bg-transparent"
        />
      </div>
      <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-faint">
        <span>Page image: Vilna Shas (Romm), via HebrewBooks.org.</span>
        <a href={url} target="_blank" rel="noreferrer" className="btn-text !text-xs underline">
          Doesn&apos;t show? Open the page in a new tab ↗
        </a>
      </p>
    </div>
  );
}
