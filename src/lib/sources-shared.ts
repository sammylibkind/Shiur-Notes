/** Labels shared by server and browser code for Stage 2. */
import type { Relation, SourceType } from "./db/schema";

export const TYPE_LABELS: Record<SourceType, { en: string; he: string; single: string }> = {
  rishon: { en: "Rishonim", he: "ראשונים", single: "Rishon" },
  acharon: { en: "Acharonim", he: "אחרונים", single: "Acharon" },
  gemara: { en: "Parallel Gemaras", he: "גמרות מקבילות", single: "Parallel Gemara" },
  other: { en: "Other sources", he: "מקורות נוספים", single: "Other" },
};

export const TYPE_ORDER: SourceType[] = ["rishon", "acharon", "gemara", "other"];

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

/** Suggestions only; any text is accepted. */
export const SEFER_SUGGESTIONS: Record<SourceType, string[]> = {
  rishon: [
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
    "תוספות רי״ד",
    "רבינו חננאל",
    "ראב״ד",
    "רמ״ה",
    "שיטה מקובצת",
  ],
  acharon: [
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
    "קהילות יעקב",
    "אבני מילואים",
  ],
  gemara: ["בבלי", "ירושלמי", "תוספתא"],
  other: ["שולחן ערוך", "טור", "משנה ברורה", "משנה"],
};
