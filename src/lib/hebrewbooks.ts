/** HebrewBooks.org helpers shared by server and browser. The app links to / shows pages; it doesn't copy them. */
import type { HbAnchor } from "./db/schema";

/**
 * Reads the book and page from anything pasted: a pdfpager link
 * (…/pdfpager.aspx?req=50656&st=&pgnum=243), a book link (hebrewbooks.org/50656),
 * or just "50656" / "50656 243".
 */
export function parseHebrewBooksLink(input: string): { bookId: number; page: number } | null {
  const s = input.trim();
  if (!s) return null;
  const req = s.match(/[?&]req=(\d+)/i);
  if (req) {
    const pg = s.match(/[?&]pgnum=(\d+)/i);
    return { bookId: Number(req[1]), page: pg ? Math.max(1, Number(pg[1])) : 1 };
  }
  const path = s.match(/hebrewbooks\.org\/(\d+)(?:[/?#]|$)/i);
  if (path) return { bookId: Number(path[1]), page: 1 };
  const nums = s.match(/^(\d{2,7})(?:\s*[,/ ]\s*(\d{1,5}))?$/);
  if (nums) return { bookId: Number(nums[1]), page: nums[2] ? Math.max(1, Number(nums[2])) : 1 };
  return null;
}

/** HebrewBooks' page viewer for one page of a book. */
export function hbPageUrl(bookId: number, page: number): string {
  return `https://hebrewbooks.org/pdfpager.aspx?req=${bookId}&st=&pgnum=${page}`;
}

const amudIndex = (daf: number, amud: string) => daf * 2 + (amud === "b" ? 1 : 0);

/**
 * Estimates the page for a daf in a sefer arranged by daf, from pages you've
 * already placed (anchors) in the same masechta. With one anchor it opens
 * there; with two or more it interpolates or extrapolates.
 */
export function estimatePage(anchors: HbAnchor[], masechta: string, daf: number, amud: string): number | null {
  const pts = anchors
    .filter((a) => a.masechta === masechta)
    .map((a) => ({ x: amudIndex(a.daf, a.amud), y: a.page }))
    .sort((a, b) => a.x - b.x);
  if (!pts.length) return null;
  const x = amudIndex(daf, amud);
  const exact = pts.find((p) => p.x === x);
  if (exact) return exact.y;
  if (pts.length === 1) return pts[0].y;
  let lo = pts[0];
  let hi = pts[pts.length - 1];
  if (x < lo.x) hi = pts[1];
  else if (x > hi.x) lo = pts[pts.length - 2];
  else
    for (let i = 0; i < pts.length - 1; i++)
      if (pts[i].x < x && x < pts[i + 1].x) {
        lo = pts[i];
        hi = pts[i + 1];
      }
  if (hi.x === lo.x) return lo.y;
  const y = lo.y + ((hi.y - lo.y) * (x - lo.x)) / (hi.x - lo.x);
  return Math.max(1, Math.round(y));
}
