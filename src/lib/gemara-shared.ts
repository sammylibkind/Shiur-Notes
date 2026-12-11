/** Shared between server and browser code. */

export const GEMARA_VERSIONS = [
  { title: "William Davidson Edition - Aramaic", label: "בלי ניקוד" },
  { title: "William Davidson Edition - Vocalized Aramaic", label: "מנוקד" },
] as const;

export const DEFAULT_VERSION: string = GEMARA_VERSIONS[0].title;

export type AmudText = {
  ref: string;
  heRef: string;
  versionTitle: string;
  license: string;
  versionSource: string;
  segments: string[];
  sample?: boolean; // true only for the offline development sample
};

export function splitWords(segment: string): string[] {
  return segment.split(" ").filter(Boolean);
}

export type Pos = { seg: number; word: number };

export function cmp(a: Pos, b: Pos): number {
  return a.seg - b.seg || a.word - b.word;
}

export function snapshotOf(words: string[][], s: Pos, e: Pos): string {
  const parts: string[] = [];
  for (let seg = s.seg; seg <= e.seg; seg++) {
    const w = words[seg];
    if (!w) break;
    const from = seg === s.seg ? s.word : 0;
    const to = seg === e.seg ? e.word : w.length - 1;
    parts.push(w.slice(from, to + 1).join(" "));
  }
  return parts.join(" ");
}

export const COMMENTARIES = {
  rashi: { sefaria: "Rashi", he: "רש״י", en: "Rashi" },
  tosafot: { sefaria: "Tosafot", he: "תוספות", en: "Tosafos" },
} as const;
export type CommentaryKind = keyof typeof COMMENTARIES;
export const COMMENTARY_VERSION = "Vilna Edition";

export type CommentaryText = {
  kind: CommentaryKind;
  ref: string;
  versionTitle: string;
  license: string;
  lines: { text: string; dh: number }[][];
};
