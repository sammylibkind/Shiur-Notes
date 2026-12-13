"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createSources, updateHbBook } from "@/app/source-actions";
import { TextSuggest } from "@/components/text-suggest";
import type { SourceVocab } from "@/lib/data";
import type { GemaraPassage, HbBook, Relation, Source } from "@/lib/db/schema";
import { estimatePage, parseHebrewBooksLink } from "@/lib/hebrewbooks";
import { dafLabelHe, getMasechta } from "@/lib/masechtos";
import { RELATION_LABELS, RELATION_ORDER, SEFER_STARTERS, STARTER_TYPES } from "@/lib/sources-shared";
import { HbPageView } from "./hb-page";
import { passageTitle, sourceTitle } from "./names";

type Day = { masechta: string; daf: number; amud: string };

/**
 * Add a source from a page of a sefer on HebrewBooks: pick a sefer you've used
 * before (or paste a link), flip to the right page, then label it like any source.
 */
export function HebrewBooksAdd({
  shiurId,
  topicId,
  day,
  books,
  passages,
  sources,
  vocab,
  onClose,
}: {
  shiurId: string;
  topicId: string | null;
  day: Day;
  books: HbBook[];
  passages: GemaraPassage[];
  sources: Source[];
  vocab: SourceVocab;
  onClose: () => void;
}) {
  const router = useRouter();
  const [book, setBook] = useState<{ bookId: number; title: string; known: boolean; anchors: HbBook["anchors"] } | null>(null);
  const [page, setPage] = useState(1);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [type, setType] = useState("");
  const [sefer, setSefer] = useState("");
  const [dh, setDh] = useState("");
  const [byDaf, setByDaf] = useState(false);
  const inTopic = topicId ? passages.filter((p) => p.sugyaId === topicId) : [];
  const primary = inTopic.find((p) => p.isPrimary) ?? inTopic[0] ?? passages.find((p) => p.isPrimary) ?? passages[0];
  const [target, setTarget] = useState(primary ? `p:${primary.id}` : "");
  const [relation, setRelation] = useState<Relation>("discusses");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const m = getMasechta(day.masechta);
  const dayLabel = `${m?.he ?? day.masechta} ${dafLabelHe(day.daf, day.amud)}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [busy, onClose]);

  const pickKnown = (b: HbBook) => {
    const est = estimatePage(b.anchors, day.masechta, day.daf, day.amud);
    setBook({ bookId: b.bookId, title: b.title, known: true, anchors: b.anchors });
    setPage(est ?? b.lastPage);
    setTitle(b.title);
    setSefer((s) => s || b.title);
    setByDaf(b.anchors.length > 0);
  };

  const openLink = () => {
    const parsed = parseHebrewBooksLink(link);
    if (!parsed) {
      setLinkError("That doesn't look like a HebrewBooks link. Copy the address of the page from HebrewBooks and paste it here.");
      return;
    }
    const known = books.find((b) => b.bookId === parsed.bookId);
    setLinkError(null);
    setBook({ bookId: parsed.bookId, title: known?.title ?? "", known: Boolean(known), anchors: known?.anchors ?? [] });
    setPage(parsed.page);
    setTitle(known?.title ?? "");
    setSefer((s) => s || known?.title || "");
    setByDaf(Boolean(known?.anchors.length));
  };

  const estimate = book ? estimatePage(book.anchors, day.masechta, day.daf, day.amud) : null;

  const save = async () => {
    if (!book) return;
    setBusy(true);
    setError(null);
    const res = await createSources(
      shiurId,
      [
        {
          type: type.trim(),
          sefer: sefer.trim() || title.trim(),
          dibburHamaschil: dh,
          images: [{ kind: "hebrewbooks", bookId: book.bookId, page }],
          hbTitle: title.trim() || sefer.trim(),
          hbAnchor: byDaf ? day : null,
          connect: target
            ? {
                toPassageId: target.startsWith("p:") ? target.slice(2) : undefined,
                toSourceId: target.startsWith("s:") ? target.slice(2) : undefined,
                relation,
              }
            : null,
        },
      ],
      topicId,
    );
    setBusy(false);
    if (!res.ok) return setError(res.error ?? "Couldn't add the source.");
    router.refresh();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Add from HebrewBooks">
      <div className="flex max-h-[94dvh] w-full max-w-3xl flex-col rounded-t-xl bg-paper shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="font-serif text-xl">Add from HebrewBooks</h3>
          <div className="flex items-center gap-4">
            {book && (
              <button className="btn-text" onClick={() => setBook(null)} disabled={busy}>
                ← Back
              </button>
            )}
            <button className="btn-text" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>

        {!book ? (
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {books.length > 0 && (
              <div>
                <p className="label mb-2">Your sefarim</p>
                <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                  {books.map((b) => {
                    const est = estimatePage(b.anchors, day.masechta, day.daf, day.amud);
                    return (
                      <li key={b.id} className="flex items-center gap-3 px-4 py-2.5">
                        <button type="button" onClick={() => pickKnown(b)} className="min-w-0 flex-1 text-right" dir="rtl">
                          <span className="font-hebrew block truncate text-lg">{b.title}</span>
                          <span className="block text-xs text-muted" dir="ltr">
                            {est ? (
                              <>
                                Opens near <bdi dir="rtl">{dayLabel}</bdi> (page {est})
                              </>
                            ) : (
                              `Last page ${b.lastPage}`
                            )}{" "}
                            · #{b.bookId}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="text-xs text-faint hover:text-danger"
                          onClick={async () => {
                            await updateHbBook(b.id, { remove: true });
                            router.refresh();
                          }}
                          title="Forget this sefer"
                        >
                          Forget
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div>
              <p className="label mb-2">{books.length ? "Or paste a HebrewBooks link" : "Paste a HebrewBooks link"}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && openLink()}
                  placeholder="https://hebrewbooks.org/pdfpager.aspx?req=…&pgnum=…"
                  className="field sm:flex-1"
                  aria-label="HebrewBooks link"
                  dir="ltr"
                />
                <button className="btn-primary" onClick={openLink} disabled={!link.trim()}>
                  Open
                </button>
              </div>
              {linkError && <p className="mt-1.5 text-sm text-danger">{linkError}</p>}
              <p className="mt-2 text-sm text-muted">
                Find the sefer on{" "}
                <a href="https://hebrewbooks.org" target="_blank" rel="noreferrer" className="underline">
                  HebrewBooks.org
                </a>
                , open the page you need, copy the page&apos;s address and paste it here. Next time it&apos;ll be in
                your list.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div>
                {estimate && estimate !== page && (
                  <button className="btn-text mb-2 text-xs underline" onClick={() => setPage(estimate)}>
                    Jump to the estimated page for{" "}
                    <bdi dir="rtl" className="font-hebrew">
                      {dayLabel}
                    </bdi>{" "}
                    (page {estimate})
                  </button>
                )}
                <HbPageView bookId={book.bookId} page={page} onPage={setPage} height="h-[52vh] lg:h-[64vh]" />
              </div>
              <div className="space-y-3">
                {!book.known && (
                  <label className="block">
                    <span className="label">Name for this sefer</span>
                    <input
                      dir="auto"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. קצות החושן ח״ב"
                      className="field mt-1 font-hebrew !text-base"
                      maxLength={200}
                    />
                    <span className="mt-1 block text-xs text-faint">So you can pick it from your list next time.</span>
                  </label>
                )}
                <div>
                  <span className="label">Type of source</span>
                  <div className="mt-1">
                    <TextSuggest
                      ariaLabel="Type of source"
                      value={type}
                      onChange={setType}
                      suggestions={[...vocab.types, ...STARTER_TYPES]}
                      placeholder="e.g. ראשון, אחרון"
                      className="field font-hebrew !text-base"
                      max={5}
                      maxLength={100}
                    />
                  </div>
                </div>
                <div>
                  <span className="label">Sefer / author</span>
                  <div className="mt-1">
                    <TextSuggest
                      ariaLabel="Sefer or author"
                      value={sefer}
                      onChange={setSefer}
                      suggestions={[...vocab.sefarim, ...SEFER_STARTERS]}
                      placeholder="Type any sefer"
                      className="field font-hebrew !text-base"
                      max={4}
                    />
                  </div>
                </div>
                <label className="block">
                  <span className="label">Dibbur hamaschil</span>
                  <input dir="auto" value={dh} onChange={(e) => setDh(e.target.value)} placeholder="optional" className="field mt-1 font-hebrew !text-base" maxLength={300} />
                </label>
                <div>
                  <span className="label">Connection</span>
                  <select
                    value={target ? relation : ""}
                    onChange={(e) => (e.target.value ? (setRelation(e.target.value as Relation), setTarget(target || (primary ? `p:${primary.id}` : ""))) : setTarget(""))}
                    className="field mt-1 !py-2 text-sm"
                    aria-label="How it connects"
                  >
                    <option value="">No connection yet</option>
                    {RELATION_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {RELATION_LABELS[r].en} · {RELATION_LABELS[r].he}
                      </option>
                    ))}
                  </select>
                  {target && (
                    <select value={target} onChange={(e) => setTarget(e.target.value)} className="field mt-2 !py-2 text-sm" aria-label="Connects to">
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
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}
                </div>
                <label className="flex items-start gap-2 text-sm text-muted">
                  <input type="checkbox" checked={byDaf} onChange={(e) => setByDaf(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-ink)]" />
                  <span>
                    This sefer goes by daf, and this page is on{" "}
                    <bdi className="font-hebrew text-ink" dir="rtl">
                      {dayLabel}
                    </bdi>
                    <span className="block text-xs text-faint">Helps the app open near the right page next time.</span>
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {book && (
          <div className="flex items-center justify-end gap-3 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {error && <p className="mr-auto text-sm text-danger">{error}</p>}
            <button className="btn-primary" onClick={save} disabled={busy || (!book.known && !title.trim() && !sefer.trim())}>
              {busy ? "Adding…" : `Add page ${page} as a source`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
