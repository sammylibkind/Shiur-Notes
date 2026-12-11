import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { amudRef, isValidAmud } from "./masechtos";
import {
  COMMENTARIES,
  COMMENTARY_VERSION,
  DEFAULT_VERSION,
  GEMARA_VERSIONS,
  splitWords,
  type AmudText,
  type CommentaryKind,
  type CommentaryText,
} from "./gemara-shared";

export { DEFAULT_VERSION, GEMARA_VERSIONS, splitWords, type AmudText } from "./gemara-shared";

/**
 * Gemara text comes from the Sefaria API (https://developers.sefaria.org/).
 * Each version on Sefaria carries its own license; we store it with the text
 * and show it under the reader. Both versions offered here are CC-BY-NC
 * (William Davidson Edition / Koren–Steinsaltz): free for non-commercial use
 * with attribution.
 */

export class SefariaError extends Error {}

export function cleanSegment(html: string): string {
  return html
    .replace(/<sup[^>]*class="footnote-marker"[^>]*>[\s\S]*?<\/sup>/g, "")
    .replace(/<i[^>]*class="footnote"[^>]*>[\s\S]*?<\/i>/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchFromSefaria(ref: string, versionTitle: string): Promise<AmudText> {
  const url = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=${encodeURIComponent(
    `hebrew|${versionTitle}`,
  )}`;
  const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new SefariaError(`Sefaria returned ${res.status} for ${ref}`);
  const data = await res.json();
  const v = data?.versions?.[0];
  if (!v || !Array.isArray(v.text) || v.text.length === 0) {
    throw new SefariaError(`Sefaria has no text for ${ref} in “${versionTitle}”.`);
  }
  const segments = (v.text as unknown[]).map((s) => cleanSegment(typeof s === "string" ? s : ""));
  return {
    ref,
    heRef: data.heRef ?? ref,
    versionTitle: v.versionTitle ?? versionTitle,
    license: v.license ?? "unknown",
    versionSource: v.versionSource ?? "",
    segments,
  };
}

export async function getAmudText(
  masechta: string,
  daf: number,
  amud: string,
  versionTitle: string = DEFAULT_VERSION,
): Promise<AmudText> {
  if (!isValidAmud(masechta, daf, amud)) throw new SefariaError("That amud does not exist in this masechta.");
  if (!GEMARA_VERSIONS.some((v) => v.title === versionTitle)) versionTitle = DEFAULT_VERSION;
  const ref = amudRef(masechta, daf, amud);
  const db = await getDb();
  const t = schema.sefariaTexts;

  const cached = await db
    .select()
    .from(t)
    .where(and(eq(t.ref, ref), eq(t.versionTitle, versionTitle)))
    .limit(1);
  if (cached[0]) {
    const c = cached[0];
    return {
      ref: c.ref,
      heRef: c.heRef,
      versionTitle: c.versionTitle,
      license: c.license,
      versionSource: c.versionSource,
      segments: c.segments,
    };
  }

  let text: AmudText;
  try {
    text = await fetchFromSefaria(ref, versionTitle);
  } catch (err) {
    if (process.env.NODE_ENV !== "production" && process.env.SEFARIA_DEV_SAMPLE === "1") {
      const { devSample } = await import("./sefaria-dev-sample");
      return devSample(ref, versionTitle);
    }
    throw err instanceof SefariaError ? err : new SefariaError("Could not reach Sefaria. Check your connection and try again.");
  }

  await db.insert(t).values(text).onConflictDoNothing();
  return text;
}

/** Splits off the dibbur hamaschil: Sefaria marks it in bold, or it ends at a dash. */
export function parseComment(html: string): { text: string; dh: number } {
  const bold = html.match(/^\s*<b>([\s\S]*?)<\/b>/);
  const text = cleanSegment(html);
  if (bold) {
    const dhText = cleanSegment(bold[1]);
    if (dhText) return { text, dh: splitWords(dhText).length };
  }
  const words = splitWords(text);
  const dash = words.slice(0, 16).findIndex((w) => w === "-" || w === "–" || w === "—");
  return { text, dh: dash > 0 ? dash : 0 };
}

/**
 * Rashi or Tosafos on one amud, from Sefaria's Vilna Edition (public domain).
 * Returned as one array of comments per Gemara line, aligned with the Gemara's lines.
 */
export async function getCommentary(
  kind: CommentaryKind,
  masechta: string,
  daf: number,
  amud: string,
): Promise<CommentaryText> {
  if (!isValidAmud(masechta, daf, amud)) throw new SefariaError("That amud does not exist in this masechta.");
  const ref = `${COMMENTARIES[kind].sefaria} on ${amudRef(masechta, daf, amud)}`;
  const db = await getDb();
  const t = schema.sefariaCommentary;
  const [cached] = await db
    .select()
    .from(t)
    .where(and(eq(t.ref, ref), eq(t.versionTitle, COMMENTARY_VERSION)))
    .limit(1);
  if (cached) return { kind, ref, versionTitle: cached.versionTitle, license: cached.license, lines: cached.lines };

  let row: { lines: { text: string; dh: number }[][]; license: string; versionSource: string; versionTitle: string };
  try {
    const url = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=${encodeURIComponent(
      `hebrew|${COMMENTARY_VERSION}`,
    )}`;
    const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
    if (!res.ok) throw new SefariaError(`Sefaria returned ${res.status} for ${ref}`);
    const data = await res.json();
    const v = data?.versions?.[0];
    const raw: unknown = v?.text;
    const lines = Array.isArray(raw)
      ? raw.map((line) =>
          (Array.isArray(line) ? line : typeof line === "string" ? [line] : [])
            .filter((c): c is string => typeof c === "string" && c.trim() !== "")
            .map(parseComment),
        )
      : [];
    row = {
      lines,
      license: v?.license ?? "unknown",
      versionSource: v?.versionSource ?? "",
      versionTitle: v?.versionTitle ?? COMMENTARY_VERSION,
    };
  } catch (err) {
    if (process.env.NODE_ENV !== "production" && process.env.SEFARIA_DEV_SAMPLE === "1") {
      const { devCommentary } = await import("./sefaria-dev-sample");
      return devCommentary(kind, ref);
    }
    throw err instanceof SefariaError ? err : new SefariaError("Could not reach Sefaria. Check your connection and try again.");
  }
  // An amud with no comments is cached too (as empty lines), so we don't refetch it every time.
  await db
    .insert(t)
    .values({ ref, versionTitle: COMMENTARY_VERSION, lines: row.lines, license: row.license, versionSource: row.versionSource })
    .onConflictDoNothing();
  return { kind, ref, versionTitle: row.versionTitle, license: row.license, lines: row.lines };
}
