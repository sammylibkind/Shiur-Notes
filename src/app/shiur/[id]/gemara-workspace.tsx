"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deletePassage, savePassage, updatePassage } from "@/app/actions";
import { ChevronLeft, ChevronRight, Locate, Star, Trash } from "@/components/icons";
import type { GemaraPassage } from "@/lib/db/schema";
import {
  cmp,
  GEMARA_VERSIONS,
  snapshotOf,
  splitWords,
  type AmudText,
  type Pos,
} from "@/lib/gemara-shared";
import { dafLabelHe, getMasechta, hebrewNumeral, stepAmud } from "@/lib/masechtos";

type Loc = { daf: number; amud: string; version: string };
const key = (l: Loc) => `${l.daf}${l.amud}|${l.version}`;

export function GemaraWorkspace({
  shiurId,
  masechta,
  initial,
  initialText,
  initialError,
  passages,
  connectionCounts = {},
}: {
  shiurId: string;
  masechta: string;
  initial: Loc;
  initialText: AmudText | null;
  initialError: string | null;
  passages: GemaraPassage[];
  connectionCounts?: Record<string, number>;
}) {
  const router = useRouter();
  const m = getMasechta(masechta)!;
  const cache = useRef(new Map<string, AmudText>(initialText ? [[key(initial), initialText]] : []));
  const [loc, setLoc] = useState<Loc>(initial);
  const [text, setText] = useState<AmudText | null>(initialText);
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);
  const [anchor, setAnchor] = useState<Pos | null>(null);
  const [end, setEnd] = useState<Pos | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const textRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (next: Loc) => {
    setLoc(next);
    setAnchor(null);
    setEnd(null);
    const k = key(next);
    const hit = cache.current.get(k);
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
      cache.current.set(k, data);
      setText(data);
      return data as AmudText;
    } catch (e) {
      setText(null);
      setError(e instanceof Error ? e.message : "Could not load the text.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [masechta]);

  const words = useMemo(() => (text ? text.segments.map(splitWords) : []), [text]);

  const here = useMemo(
    () => passages.filter((p) => p.daf === loc.daf && p.amud === loc.amud && p.versionTitle === loc.version),
    [passages, loc],
  );

  // Which saved passages cover each word on this amud.
  const marks = useMemo(() => {
    const map = new Map<string, { primary: boolean; ids: string[] }>();
    for (const p of here) {
      const s = { seg: p.startSegment, word: p.startWord };
      const e = { seg: p.endSegment, word: p.endWord };
      for (let seg = s.seg; seg <= e.seg && seg < words.length; seg++) {
        const from = seg === s.seg ? s.word : 0;
        const to = seg === e.seg ? e.word : words[seg].length - 1;
        for (let w = from; w <= to; w++) {
          const k = `${seg}:${w}`;
          const cur = map.get(k) ?? { primary: false, ids: [] };
          cur.ids.push(p.id);
          cur.primary ||= p.isPrimary;
          map.set(k, cur);
        }
      }
    }
    return map;
  }, [here, words]);

  const range = useMemo(() => {
    if (!anchor) return null;
    const b = end ?? anchor;
    return cmp(anchor, b) <= 0 ? { s: anchor, e: b } : { s: b, e: anchor };
  }, [anchor, end]);

  const selectionText = range && end ? snapshotOf(words, range.s, range.e) : "";

  const onWord = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(".w[data-s]");
    if (!el) return;
    const pos = { seg: Number(el.dataset.s), word: Number(el.dataset.w) };
    setFocusId(null);
    if (anchor && (e.shiftKey || !end)) setEnd(pos);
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

  const locate = async (p: GemaraPassage) => {
    const target = { daf: p.daf, amud: p.amud, version: p.versionTitle };
    if (key(target) !== key(loc)) await load(target);
    setFocusId(p.id);
    requestAnimationFrame(() => {
      textRef.current
        ?.querySelector(`[data-s="${p.startSegment}"][data-w="${p.startWord}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const focusRange = useMemo(() => {
    const p = here.find((x) => x.id === focusId);
    return p ? { s: { seg: p.startSegment, word: p.startWord }, e: { seg: p.endSegment, word: p.endWord } } : null;
  }, [here, focusId]);

  const wordClasses = (si: number, wi: number): string[] => {
    const pos = { seg: si, word: wi };
    const mk = marks.get(`${si}:${wi}`);
    const inSel = range && end && cmp(range.s, pos) <= 0 && cmp(pos, range.e) <= 0;
    const inFocus = focusRange && cmp(focusRange.s, pos) <= 0 && cmp(pos, focusRange.e) <= 0;
    const out = ["w"];
    if (mk) out.push("marked");
    if (mk?.primary) out.push("primary");
    if (inFocus) out.push("focus");
    if (inSel) out.push("selecting");
    if (anchor && !end && cmp(anchor, pos) === 0) out.push("anchor");
    return out;
  };

  const prevAmud = stepAmud(masechta, loc.daf, loc.amud, -1);
  const nextAmud = stepAmud(masechta, loc.daf, loc.amud, 1);

  return (
    <div>
      <PassageList
        passages={passages}
        currentWords={words}
        loc={loc}
        masechtaHe={m.he}
        onLocate={locate}
        focusId={focusId}
        connectionCounts={connectionCounts}
        onChanged={() => router.refresh()}
      />

      <div className="mt-6 card overflow-hidden">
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
          <div className="flex flex-col items-center">
            <span className="font-hebrew text-xl leading-tight">
              {m.he} {dafLabelHe(loc.daf, loc.amud)}
            </span>
          </div>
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

        <div className="flex items-center justify-between gap-3 px-4 pt-3 text-xs text-muted sm:px-6">
          <span className="min-w-0">{anchor && !end ? "Now tap the last word" : "Tap the first word, then the last"}</span>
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

        <div className="px-4 pb-6 pt-3 sm:px-8" aria-busy={loading}>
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
              className={`gemara select-none transition-opacity ${loading ? "opacity-40" : ""}`}
              dir="rtl"
              lang="he"
              onClick={onWord}
            >
              {words.map((seg, si) => (
                <span key={si}>
                  <span className="seg-num">{hebrewNumeral(si + 1)}</span>
                  {seg.map((w, wi) => {
                    const cls = wordClasses(si, wi);
                    // Shade the space too when the next word carries the same mark, so a passage reads as one band.
                    const nxt = wi + 1 < seg.length ? wordClasses(si, wi + 1) : [];
                    const gap = cls.filter((c) => c !== "anchor" && c !== "w" && nxt.includes(c));
                    return (
                      <span key={wi}>
                        <span className={cls.join(" ")} data-s={si} data-w={wi}>
                          {w}
                        </span>
                        <span className={gap.length ? `w gap ${gap.join(" ")}` : undefined}> </span>
                      </span>
                    );
                  })}
                </span>
              ))}
            </div>
          )}
        </div>

        {text && (
          <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-faint sm:px-6">
            {text.sample ? (
              <span className="text-danger">Development sample text — Sefaria was unreachable.</span>
            ) : (
              <>
                Text: {text.versionTitle}, via{" "}
                <a
                  className="underline hover:text-muted"
                  href={`https://www.sefaria.org/${encodeURIComponent(text.ref)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Sefaria
                </a>
                . License: {text.license}.
              </>
            )}
          </p>
        )}
      </div>

      {anchor && (
        <SelectionBar
          ready={Boolean(end)}
          preview={selectionText}
          hasPassages={passages.length > 0}
          onCancel={() => {
            setAnchor(null);
            setEnd(null);
          }}
          onSave={async (label, isPrimary) => {
            if (!range || !end) return { ok: false, error: "Select the last word first." };
            const res = await savePassage({
              shiurId,
              masechta,
              daf: loc.daf,
              amud: loc.amud,
              versionTitle: loc.version,
              startSegment: range.s.seg,
              startWord: range.s.word,
              endSegment: range.e.seg,
              endWord: range.e.word,
              label,
              isPrimary,
            });
            if (res.ok) {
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

function SelectionBar({
  ready,
  preview,
  hasPassages,
  onCancel,
  onSave,
}: {
  ready: boolean;
  preview: string;
  hasPassages: boolean;
  onCancel: () => void;
  onSave: (label: string, isPrimary: boolean) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [label, setLabel] = useState("");
  const [primary, setPrimary] = useState(!hasPassages);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const wordCount = preview ? preview.split(" ").length : 0;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="card mx-auto max-w-3xl p-4 shadow-[0_8px_30px_rgba(31,27,22,0.14)]">
        {ready ? (
          <>
            <p className="font-hebrew line-clamp-2 text-lg leading-relaxed" dir="rtl">
              {preview}
            </p>
            <p className="mt-1 text-xs text-faint">{wordCount} words</p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                dir="auto"
                placeholder="Label (optional) — e.g. הקושיא, the Mishnah"
                className="field !py-2 sm:flex-1"
                maxLength={200}
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && !pending && start(async () => {
                  const r = await onSave(label, primary);
                  if (!r.ok) setError(r.error ?? "Couldn't save.");
                })}
              />
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={primary}
                  onChange={(e) => setPrimary(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-ink)]"
                />
                Main passage of the day
              </label>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Tap the last word of the passage. Tap the same word to mark just one word.</p>
        )}
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          {ready && (
            <button
              className="btn-primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await onSave(label, primary);
                  if (!r.ok) setError(r.error ?? "Couldn't save.");
                })
              }
            >
              {pending ? "Saving…" : "Save passage"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PassageList({
  passages,
  currentWords,
  loc,
  masechtaHe,
  onLocate,
  focusId,
  connectionCounts,
  onChanged,
}: {
  passages: GemaraPassage[];
  currentWords: string[][];
  loc: Loc;
  masechtaHe: string;
  onLocate: (p: GemaraPassage) => void;
  focusId: string | null;
  connectionCounts: Record<string, number>;
  onChanged: () => void;
}) {
  if (passages.length === 0)
    return (
      <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
        No passage saved yet. Mark the exact lines learned in the text below — the first one becomes the main passage
        of the day.
      </p>
    );
  return (
    <ol className="space-y-3">
      {passages.map((p) => (
        <PassageCard
          key={p.id}
          p={p}
          masechtaHe={masechtaHe}
          focused={focusId === p.id}
          connected={connectionCounts[p.id] ?? 0}
          stale={
            p.daf === loc.daf &&
            p.amud === loc.amud &&
            p.versionTitle === loc.version &&
            currentWords.length > 0 &&
            snapshotOf(currentWords, { seg: p.startSegment, word: p.startWord }, { seg: p.endSegment, word: p.endWord }) !==
              p.textSnapshot
          }
          onLocate={() => onLocate(p)}
          onChanged={onChanged}
        />
      ))}
    </ol>
  );
}

function PassageCard({
  p,
  masechtaHe,
  focused,
  connected,
  stale,
  onLocate,
  onChanged,
}: {
  p: GemaraPassage;
  masechtaHe: string;
  focused: boolean;
  connected: number;
  stale: boolean;
  onLocate: () => void;
  onChanged: () => void;
}) {
  const [label, setLabel] = useState(p.label);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => setLabel(p.label), [p.label]);

  return (
    <li
      className={`card relative px-4 py-3.5 transition-colors ${focused ? "border-mark-strong" : ""} ${p.isPrimary ? "border-l-[3px] border-l-mark-strong" : ""}`}
    >
      <div className="flex items-center gap-2 text-xs text-muted">
        {p.isPrimary ? (
          <span className="font-medium uppercase tracking-[0.08em] text-ink">Main passage</span>
        ) : (
          <span className="uppercase tracking-[0.08em]">Passage</span>
        )}
        <span className="font-hebrew text-sm text-ink/70" dir="rtl">
          {masechtaHe} {dafLabelHe(p.daf, p.amud)}
        </span>
        <span className="hidden text-faint sm:inline">{p.sefariaRef}</span>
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
            <IconBtn
              label="Make main passage"
              disabled={pending}
              onClick={() => start(async () => void (await updatePassage(p.id, { isPrimary: true }), onChanged()))}
            >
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
        onBlur={() => label !== p.label && start(async () => void (await updatePassage(p.id, { label }), onChanged()))}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="mt-1 w-full bg-transparent text-[15px] font-medium outline-none placeholder:font-normal placeholder:text-faint"
        maxLength={200}
      />
      <button type="button" onClick={onLocate} className="mt-1 block w-full text-right">
        <p className="font-hebrew line-clamp-3 text-lg leading-relaxed text-ink/85" dir="rtl">
          {p.textSnapshot}
        </p>
      </button>
      {stale && (
        <p className="mt-2 text-xs text-danger">
          The text on Sefaria has changed since this was saved. The words above are what you originally marked.
        </p>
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
          <button
            className="btn-ghost !border-danger !py-1 !text-danger"
            disabled={pending}
            onClick={() => start(async () => void (await deletePassage(p.id), onChanged()))}
          >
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
      className="rounded p-1.5 text-faint transition-colors hover:bg-paper hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  );
}
