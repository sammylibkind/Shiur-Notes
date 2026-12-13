"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { hbPageUrl } from "@/lib/hebrewbooks";
import { dafLabelHe, getMasechta, stepAmud } from "@/lib/masechtos";
import { vilnaPageUrl } from "@/lib/vilna";

/**
 * One page of a sefer, shown from HebrewBooks.org, with page flipping.
 * Hebrew books turn right-to-left, so "next page" is on the left.
 */
export function HbPageView({
  bookId,
  page,
  onPage,
  height = "h-[70vh]",
  title,
}: {
  bookId: number;
  page: number;
  onPage?: (page: number) => void;
  height?: string;
  title?: string;
}) {
  const [input, setInput] = useState(String(page));
  useEffect(() => setInput(String(page)), [page]);
  const url = hbPageUrl(bookId, page);
  const go = (p: number) => onPage && p >= 1 && onPage(p);

  return (
    <div>
      {onPage && (
        <div className="mb-2 flex items-center justify-between gap-2" dir="rtl">
          <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page">
            <ChevronRight /> <span className="text-xs">Previous</span>
          </button>
          <label className="flex items-center gap-1.5 text-xs text-muted" dir="ltr">
            Page
            <input
              aria-label="Page number"
              inputMode="numeric"
              value={input}
              onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))}
              onBlur={() => Number(input) >= 1 && Number(input) !== page && go(Number(input))}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="w-16 rounded border border-line bg-surface px-1.5 py-0.5 text-center tabular-nums text-ink"
            />
          </label>
          <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => go(page + 1)} aria-label="Next page">
            <span className="text-xs">Next</span> <ChevronLeft />
          </button>
        </div>
      )}
      <div className="relative overflow-hidden rounded-md border border-line bg-paper">
        <p className="absolute inset-x-0 top-1/3 text-center text-sm text-faint">Loading the page from HebrewBooks…</p>
        <iframe key={url} src={url} title={title ?? `HebrewBooks ${bookId}, page ${page}`} className={`relative w-full ${height}`} />
      </div>
      <p className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-faint">
        <span>
          HebrewBooks #{bookId} · page {page}
        </span>
        <a href={url} target="_blank" rel="noreferrer" className="underline hover:text-muted">
          Open in HebrewBooks ↗
        </a>
      </p>
    </div>
  );
}

/** An amud of Shas as the printed Vilna page (from HebrewBooks), with amud flipping. */
export function VilnaPageView({
  masechta,
  daf,
  amud,
  onAmud,
  height = "h-[70vh]",
}: {
  masechta: string;
  daf: number;
  amud: string;
  onAmud?: (daf: number, amud: "a" | "b") => void;
  height?: string;
}) {
  const url = vilnaPageUrl(masechta, daf, amud);
  const prev = stepAmud(masechta, daf, amud, -1);
  const next = stepAmud(masechta, daf, amud, 1);
  const m = getMasechta(masechta);
  if (!url) return <p className="py-6 text-center text-sm text-muted">The printed page isn&apos;t available for this masechta.</p>;
  return (
    <div>
      {onAmud && (
        <div className="mb-2 flex items-center justify-between gap-2" dir="rtl">
          <button type="button" className="btn-ghost !px-2 !py-1" disabled={!prev} onClick={() => prev && onAmud(prev.daf, prev.amud)} aria-label="Previous amud">
            <ChevronRight /> <span className="font-hebrew text-sm">{prev ? dafLabelHe(prev.daf, prev.amud) : ""}</span>
          </button>
          <span className="font-hebrew text-lg">
            {m?.he} {dafLabelHe(daf, amud)}
          </span>
          <button type="button" className="btn-ghost !px-2 !py-1" disabled={!next} onClick={() => next && onAmud(next.daf, next.amud)} aria-label="Next amud">
            <span className="font-hebrew text-sm">{next ? dafLabelHe(next.daf, next.amud) : ""}</span> <ChevronLeft />
          </button>
        </div>
      )}
      <div className="relative overflow-hidden rounded-md border border-line bg-paper">
        <p className="absolute inset-x-0 top-1/3 text-center text-sm text-faint">Loading the page from HebrewBooks…</p>
        <iframe key={url} src={url} title={`Vilna page, ${masechta} ${daf}${amud}`} className={`relative w-full ${height}`} />
      </div>
      <p className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-faint">
        <span>Vilna Shas, via HebrewBooks</span>
        <a href={url} target="_blank" rel="noreferrer" className="underline hover:text-muted">
          Open in HebrewBooks ↗
        </a>
      </p>
    </div>
  );
}
