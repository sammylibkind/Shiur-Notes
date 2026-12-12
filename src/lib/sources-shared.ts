/** Labels and helpers shared by server and browser code for sources. */
import type { Relation } from "./db/schema";

/** Read as "<source> <phrase> <target>". */
export const RELATION_LABELS: Record<Relation, { en: string; he: string }> = {
  explains: { en: "explains", he: "מפרש" },
  asks_on: { en: "asks a question on", he: "מקשה על" },
  answers: { en: "answers", he: "מתרץ" },
  disagrees_with: { en: "disagrees with", he: "חולק על" },
  agrees_with: { en: "agrees with", he: "מסכים עם" },
  discusses: { en: "discusses", he: "דן ב" },
  quotes: { en: "quotes", he: "מביא" },
  related: { en: "is related to", he: "קשור ל" },
};

export const RELATION_ORDER: Relation[] = [
  "explains",
  "discusses",
  "asks_on",
  "answers",
  "disagrees_with",
  "agrees_with",
  "quotes",
  "related",
];

/* ───────────── Source type: free text ───────────── */

/** Offered first when you haven't typed anything yet. */
export const STARTER_TYPES = ["ראשון", "אחרון", "גמרא", "שו״ת", "מדרש", "פוסק"];

/** Spellings that mean the same group, so ראשון / ראשונים / Rishonim sort together. */
const SYNONYMS: [RegExp, string][] = [
  [/^(ראשון|ראשונים|rishon|rishonim)$/i, "ראשון"],
  [/^(אחרון|אחרונים|acharon|acharonim|achron|achronim)$/i, "אחרון"],
  [/^(גמרא|גמרות|גמרא מקבילה|גמרות מקבילות|gemara|parallel gemara)$/i, "גמרא"],
];

/** The key sources are grouped by: trimmed, case-insensitive, with known synonyms merged. */
export function typeKey(type: string): string {
  const t = type.trim().replace(/\s+/g, " ");
  for (const [re, key] of SYNONYMS) if (re.test(t)) return key;
  return t.toLowerCase();
}

/** Group heading for a type key. */
export function typeHeading(key: string): string {
  if (key === "ראשון") return "ראשונים";
  if (key === "אחרון") return "אחרונים";
  if (key === "גמרא") return "גמרות";
  return key || "Other sources";
}

/** Rishonim, Acharonim and Gemaras come first; anything else follows in the order it was added. */
export function typeRank(key: string): number {
  return ["ראשון", "אחרון", "גמרא"].indexOf(key) + 1 || 99;
}

/** Parallel Gemaras sit on another daf, so they don't get the day's daf by default. */
export function looksLikeGemara(type: string): boolean {
  return typeKey(type) === "גמרא" || /ירושלמי|yerushalmi|bavli|בבלי/i.test(type);
}

/** Starter list for the sefer box, used only to fill in suggestions. Any text is accepted. */
export const SEFER_STARTERS = [
  "רש״י",
  "תוספות",
  "רשב״א",
  "ריטב״א",
  "רמב״ן",
  "ר״ן",
  "רא״ש",
  "רי״ף",
  "רמב״ם",
  "מאירי",
  "נמוקי יוסף",
  "רבינו חננאל",
  "שיטה מקובצת",
  "מהרש״א",
  "פני יהושע",
  "רבי עקיבא איגר",
  "קצות החושן",
  "נתיבות המשפט",
  "שערי יושר",
  "קובץ שיעורים",
  "חידושי רבי חיים",
  "אבי עזרי",
  "אור שמח",
  "חזון איש",
  "ברכת שמואל",
  "אבני מילואים",
];
