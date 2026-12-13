"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createSources, prepareUploads, type NewSource } from "@/app/source-actions";
import { Plus } from "@/components/icons";
import { TextSuggest } from "@/components/text-suggest";
import type { SourceVocab } from "@/lib/data";
import type { GemaraPassage, HbBook, Relation, Source } from "@/lib/db/schema";
import { RELATION_LABELS, RELATION_ORDER, SEFER_STARTERS, STARTER_TYPES } from "@/lib/sources-shared";
import { fileType, makeDisplayCopy, uploadPhoto, type DisplayCopy } from "@/lib/upload-client";
import { passageTitle, sourceTitle } from "./names";
import { canScan, Scanner } from "./scanner";
import { HebrewBooksAdd } from "./hebrewbooks-add";

type Draft = {
  key: string;
  file: File;
  copy: DisplayCopy | null;
  type: string;
  sefer: string;
  dh: string;
  target: string; // "" | "p:<id>" | "s:<id>"
  relation: Relation;
  status: "ready" | "uploading" | "done" | "error";
};

/** Choose photos from the packet; each becomes a source (or several pages of one source). */
export function AddSources({
  shiurId,
  passages,
  sources,
  vocab,
  topicId = null,
  label = "Add sources",
  day,
  hbBooks = [],
  parentId = null,
  compact = false,
}: {
  /** Add the new source(s) under this source (e.g. a Gemara quoted by an Acharon). */
  parentId?: string | null;
  /** Smaller buttons, for use inside a source. */
  compact?: boolean;
  day?: { masechta: string; daf: number; amud: string };
  hbBooks?: HbBook[];
  topicId?: string | null;
  label?: string;
  shiurId: string;
  passages: GemaraPassage[];
  sources: Source[];
  vocab: SourceVocab;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [combine, setCombine] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Default first connection: this topic's main passage, else its first passage, else the day's main passage.
  const inTopic = topicId ? passages.filter((p) => p.sugyaId === topicId) : [];
  const primary = inTopic.find((p) => p.isPrimary) ?? inTopic[0] ?? passages.find((p) => p.isPrimary) ?? passages[0];
  const defaultTarget = primary ? `p:${primary.id}` : "";

  const [scanning, setScanning] = useState(false);
  const [hbOpen, setHbOpen] = useState(false);
  const [scanOk, setScanOk] = useState(false);
  const [touch, setTouch] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setScanOk(canScan());
    setTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  /**
   * Adds photos to the sheet. `append` keeps what's already there (taking several
   * photos one after another on a phone).
   */
  const onPick = async (files: FileList | File[] | null, append = false) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 40);
    const fresh: Draft[] = list.map((file, i) => ({
      key: `${Date.now()}-${i}`,
      file,
      copy: null,
      type: "",
      sefer: "",
      dh: "",
      target: defaultTarget,
      relation: "discusses",
      status: "ready",
    }));
    setError(null);
    if (append) setDrafts((cur) => [...cur, ...fresh]);
    else {
      setCombine(false);
      setDrafts(fresh);
    }
    for (const d of fresh) {
      try {
        const copy = await makeDisplayCopy(d.file);
        setDrafts((cur) => cur.map((x) => (x.key === d.key ? { ...x, copy } : x)));
      } catch (e) {
        setDrafts((cur) => cur.filter((x) => x.key !== d.key));
        setError(e instanceof Error ? e.message : "Couldn't read a photo.");
      }
    }
    if (input.current) input.current.value = "";
    if (camera.current) camera.current.value = "";
  };

  const close = () => {
    drafts.forEach((d) => d.copy && URL.revokeObjectURL(d.copy.previewUrl));
    setDrafts([]);
    setError(null);
  };

  const update = (key: string, patch: Partial<Draft>) =>
    setDrafts((cur) => cur.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const editable = combine ? drafts.slice(0, 1) : drafts;
  const ready = drafts.length > 0 && drafts.every((d) => d.copy);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const prep = await prepareUploads(
        shiurId,
        drafts.map((d) => ({ type: fileType(d.file) })),
      );
      if (!prep.ok) throw new Error(prep.error);
      const uploaded = await Promise.all(
        drafts.map(async (d, i) => {
          update(d.key, { status: "uploading" });
          try {
            const img = await uploadPhoto(prep.images[i], d.file, d.copy!);
            update(d.key, { status: "done" });
            return img;
          } catch (e) {
            update(d.key, { status: "error" });
            throw e;
          }
        }),
      );
      const toItem = (d: Draft, images: typeof uploaded): NewSource => ({
        type: d.type.trim(),
        sefer: d.sefer,
        dibburHamaschil: d.dh,
        images,
        connect: d.target
          ? {
              toPassageId: d.target.startsWith("p:") ? d.target.slice(2) : undefined,
              toSourceId: d.target.startsWith("s:") ? d.target.slice(2) : undefined,
              relation: d.relation,
            }
          : null,
      });
      const items = combine ? [toItem(drafts[0], uploaded)] : drafts.map((d, i) => toItem(d, [uploaded[i]]));
      const res = await createSources(shiurId, items, topicId, parentId);
      if (!res.ok) throw new Error(res.error);
      close();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!drafts.length) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drafts.length]);

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => onPick(e.target.files)}
        aria-label="Choose photos"
      />
      {error && drafts.length === 0 && <span className="text-sm text-danger">{error}</span>}
      {/* Opens the phone's camera directly; photos taken this way go only into the app, not the camera roll. */}
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onPick(e.target.files, drafts.length > 0)}
        aria-label="Take a photo"
      />
      <span className="inline-flex flex-wrap justify-end gap-2">
        {day && (
          <button type="button" className={`btn-ghost ${compact ? "!px-2 !py-1 !text-xs" : "!py-1.5"}`} onClick={() => setHbOpen(true)} title="Use a page from HebrewBooks.org">
            <BookIcon /> HebrewBooks
          </button>
        )}
        {touch && (
          <button type="button" className={`btn-ghost ${compact ? "!px-2 !py-1 !text-xs" : "!py-1.5"}`} onClick={() => camera.current?.click()}>
            <CameraIcon /> Take photo
          </button>
        )}
        {scanOk && !touch && (
          <button type="button" className={`btn-ghost ${compact ? "!px-2 !py-1 !text-xs" : "!py-1.5"}`} onClick={() => setScanning(true)} title="Scan pages with the camera">
            <CameraIcon /> Scan
          </button>
        )}
        <button type="button" className={`btn-ghost ${compact ? "!px-2 !py-1 !text-xs" : "!py-1.5"}`} onClick={() => input.current?.click()}>
          <Plus /> {touch ? "Library" : label}
        </button>
      </span>
      {hbOpen && day && (
        <HebrewBooksAdd
          shiurId={shiurId}
          topicId={topicId}
          parentId={parentId}
          day={day}
          books={hbBooks}
          passages={passages}
          sources={sources}
          vocab={vocab}
          onClose={() => setHbOpen(false)}
        />
      )}
      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onDone={(files) => {
            setScanning(false);
            if (files.length) onPick(files);
          }}
        />
      )}

      {drafts.length > 0 && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Add sources">
          <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-xl bg-paper shadow-xl sm:rounded-xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="font-serif text-xl">
                {drafts.length === 1 ? "Add a source" : `Add ${combine ? "1 source" : `${drafts.length} sources`}`}
              </h3>
              <button className="btn-text" onClick={close} disabled={busy}>
                Cancel
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {drafts.length > 1 && (
                <label className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={combine}
                    onChange={(e) => setCombine(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--color-ink)]"
                  />
                  <span>
                    These photos are pages of <b>one</b> source
                    <span className="block text-muted">e.g. a Tosafos that continues onto the next page</span>
                  </span>
                </label>
              )}

              {combine && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {drafts.map((d) => (
                    <Thumb key={d.key} d={d} small />
                  ))}
                </div>
              )}

              {editable.map((d, idx) => (
                <div key={d.key} className="card flex flex-col gap-4 p-4 sm:flex-row">
                  {!combine && <Thumb d={d} />}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <span className="label">Type of source</span>
                        <div className="mt-1">
                          <TextSuggest
                            ariaLabel="Type of source"
                            value={d.type}
                            onChange={(v) => update(d.key, { type: v })}
                            suggestions={[...vocab.types, ...STARTER_TYPES]}
                            placeholder="e.g. ראשון, אחרון, שו״ת"
                            className="field font-hebrew !text-base"
                            max={idx === 0 ? 6 : 4}
                            maxLength={100}
                          />
                        </div>
                      </div>
                      <div>
                        <span className="label">Sefer / author</span>
                        <div className="mt-1">
                          <TextSuggest
                            ariaLabel="Sefer or author"
                            value={d.sefer}
                            onChange={(v) => update(d.key, { sefer: v })}
                            suggestions={[...vocab.sefarim, ...SEFER_STARTERS]}
                            placeholder="Type any sefer"
                            className="field font-hebrew !text-base"
                            max={5}
                          />
                        </div>
                      </div>
                      <label className="block">
                        <span className="label">Dibbur hamaschil</span>
                        <input
                          dir="auto"
                          value={d.dh}
                          onChange={(e) => update(d.key, { dh: e.target.value })}
                          placeholder="optional"
                          className="field mt-1 font-hebrew !text-base"
                          maxLength={300}
                        />
                      </label>
                    </div>
                    <div>
                      <span className="label">Connection</span>
                      <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
                        <select
                          value={d.target ? d.relation : ""}
                          onChange={(e) =>
                            e.target.value
                              ? update(d.key, { relation: e.target.value as Relation, target: d.target || defaultTarget || "" })
                              : update(d.key, { target: "" })
                          }
                          className="field !py-2 text-sm"
                          aria-label="How it connects"
                        >
                          <option value="">No connection yet</option>
                          {RELATION_ORDER.map((r) => (
                            <option key={r} value={r}>
                              {RELATION_LABELS[r].en} · {RELATION_LABELS[r].he}
                            </option>
                          ))}
                        </select>
                        {d.target !== "" && (
                          <select
                            value={d.target}
                            onChange={(e) => update(d.key, { target: e.target.value })}
                            className="field !py-2 text-sm"
                            aria-label="Connects to"
                          >
                            {passages.length > 0 && (
                              <optgroup label="Gemara">
                                {passages.map((p) => (
                                  <option key={p.id} value={`p:${p.id}`}>
                                    {passageTitle(p)}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {sources.length > 0 && (
                              <optgroup label="Sources">
                                {sources.map((s) => (
                                  <option key={s.id} value={`s:${s.id}`}>
                                    {sourceTitle(s)}
                                    {s.dibburHamaschil ? ` — ${s.dibburHamaschil}` : ""}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        )}
                      </div>
                      {passages.length === 0 && sources.length === 0 && (
                        <p className="mt-1 text-xs text-faint">Save a Gemara passage first to connect sources to it.</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {error && <p className="mb-2 text-sm text-danger">{error}</p>}
              {!ready && !busy && (
                <p className="mb-2 text-xs text-muted">
                  Preparing photos…
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {touch && (
                  <button className="btn-ghost mr-auto" onClick={() => camera.current?.click()} disabled={busy}>
                    <CameraIcon /> Take another
                  </button>
                )}
                <button className="btn-primary" onClick={submit} disabled={!ready || busy}>
                  {busy ? "Uploading…" : combine || drafts.length === 1 ? "Add source" : `Add ${drafts.length} sources`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Thumb({ d, small = false }: { d: Draft; small?: boolean }) {
  const size = small ? "h-24 w-20" : "h-40 w-full sm:h-44 sm:w-32";
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-md border border-line bg-surface ${size}`}>
      {d.copy ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.copy.previewUrl} alt="" className="h-full w-full object-cover object-top" />
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-faint">…</div>
      )}
      {d.status !== "ready" && (
        <span
          className={`absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
            d.status === "error" ? "bg-danger text-white" : d.status === "done" ? "bg-ink text-paper" : "bg-paper text-ink"
          }`}
        >
          {d.status === "uploading" ? "Uploading" : d.status === "done" ? "Uploaded" : "Failed"}
        </span>
      )}
    </div>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-4 w-4" aria-hidden>
      <path d="M2.5 5.5h2.2l1.1-1.6h4.4l1.1 1.6h2.2v7h-11z" strokeLinejoin="round" />
      <circle cx="8" cy="9" r="2.2" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-4 w-4" aria-hidden>
      <path d="M8 4.2C6.6 3.2 4.6 3 2.5 3.3v9c2.1-.3 4.1-.1 5.5.9 1.4-1 3.4-1.2 5.5-.9v-9C11.4 3 9.4 3.2 8 4.2zM8 4.2v9" strokeLinejoin="round" />
    </svg>
  );
}
