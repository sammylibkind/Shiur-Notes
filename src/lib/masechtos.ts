/** Talmud Bavli tractates, using Sefaria's book names. Last daf per the Vilna Shas. */
export type Masechta = {
  name: string; // Sefaria book name
  he: string;
  seder: string;
  firstDaf: number;
  firstAmud: "a" | "b";
  lastDaf: number;
  lastAmud: "a" | "b";
};

const m = (
  name: string,
  he: string,
  seder: string,
  lastDaf: number,
  lastAmud: "a" | "b",
  firstDaf = 2,
  firstAmud: "a" | "b" = "a",
): Masechta => ({ name, he, seder, firstDaf, firstAmud, lastDaf, lastAmud });

export const MASECHTOS: Masechta[] = [
  m("Berakhot", "ברכות", "זרעים", 64, "a"),
  m("Shabbat", "שבת", "מועד", 157, "b"),
  m("Eruvin", "עירובין", "מועד", 105, "a"),
  m("Pesachim", "פסחים", "מועד", 121, "b"),
  m("Rosh Hashanah", "ראש השנה", "מועד", 35, "a"),
  m("Yoma", "יומא", "מועד", 88, "a"),
  m("Sukkah", "סוכה", "מועד", 56, "b"),
  m("Beitzah", "ביצה", "מועד", 40, "b"),
  m("Taanit", "תענית", "מועד", 31, "a"),
  m("Megillah", "מגילה", "מועד", 32, "a"),
  m("Moed Katan", "מועד קטן", "מועד", 29, "a"),
  m("Chagigah", "חגיגה", "מועד", 27, "a"),
  m("Yevamot", "יבמות", "נשים", 122, "b"),
  m("Ketubot", "כתובות", "נשים", 112, "b"),
  m("Nedarim", "נדרים", "נשים", 91, "b"),
  m("Nazir", "נזיר", "נשים", 66, "b"),
  m("Sotah", "סוטה", "נשים", 49, "b"),
  m("Gittin", "גיטין", "נשים", 90, "b"),
  m("Kiddushin", "קידושין", "נשים", 82, "b"),
  m("Bava Kamma", "בבא קמא", "נזיקין", 119, "b"),
  m("Bava Metzia", "בבא מציעא", "נזיקין", 119, "a"),
  m("Bava Batra", "בבא בתרא", "נזיקין", 176, "b"),
  m("Sanhedrin", "סנהדרין", "נזיקין", 113, "b"),
  m("Makkot", "מכות", "נזיקין", 24, "b"),
  m("Shevuot", "שבועות", "נזיקין", 49, "b"),
  m("Avodah Zarah", "עבודה זרה", "נזיקין", 76, "b"),
  m("Horayot", "הוריות", "נזיקין", 14, "a"),
  m("Zevachim", "זבחים", "קדשים", 120, "b"),
  m("Menachot", "מנחות", "קדשים", 110, "a"),
  m("Chullin", "חולין", "קדשים", 142, "a"),
  m("Bekhorot", "בכורות", "קדשים", 61, "a"),
  m("Arakhin", "ערכין", "קדשים", 34, "a"),
  m("Temurah", "תמורה", "קדשים", 34, "a"),
  m("Keritot", "כריתות", "קדשים", 28, "b"),
  m("Meilah", "מעילה", "קדשים", 22, "a"),
  m("Tamid", "תמיד", "קדשים", 33, "b", 25, "b"),
  m("Niddah", "נדה", "טהרות", 73, "a"),
];

export const SEDARIM = ["זרעים", "מועד", "נשים", "נזיקין", "קדשים", "טהרות"];

export function getMasechta(name: string): Masechta | undefined {
  return MASECHTOS.find((x) => x.name === name);
}

/** Hebrew numerals for daf numbers (handles 15/16 as ט״ו / ט״ז). */
export function hebrewNumeral(n: number): string {
  if (n <= 0) return String(n);
  const ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
  const tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
  const hundreds = ["", "ק", "ר", "ש", "ת"];
  let out = "";
  let rest = n;
  while (rest >= 400) {
    out += "ת";
    rest -= 400;
  }
  out += hundreds[Math.floor(rest / 100)];
  rest %= 100;
  if (rest === 15) out += "טו";
  else if (rest === 16) out += "טז";
  else out += tens[Math.floor(rest / 10)] + ones[rest % 10];
  return out;
}

export function dafLabelHe(daf: number, amud: string): string {
  return `${hebrewNumeral(daf)}${amud === "a" ? "." : ":"}`;
}

export function dafLabelEn(daf: number, amud: string): string {
  return `${daf}${amud}`;
}

/** Sefaria-style amud ref, e.g. "Bava_Metzia.2a" → we use "Bava Metzia.2a". */
export function amudRef(masechta: string, daf: number, amud: string): string {
  return `${masechta}.${daf}${amud}`;
}

export function isValidAmud(name: string, daf: number, amud: string): boolean {
  const ms = getMasechta(name);
  if (!ms || (amud !== "a" && amud !== "b") || !Number.isInteger(daf)) return false;
  const pos = daf * 2 + (amud === "b" ? 1 : 0);
  const first = ms.firstDaf * 2 + (ms.firstAmud === "b" ? 1 : 0);
  const last = ms.lastDaf * 2 + (ms.lastAmud === "b" ? 1 : 0);
  return pos >= first && pos <= last;
}

export function stepAmud(
  name: string,
  daf: number,
  amud: string,
  dir: 1 | -1,
): { daf: number; amud: "a" | "b" } | null {
  const pos = daf * 2 + (amud === "b" ? 1 : 0) + dir;
  const d = Math.floor(pos / 2);
  const a = pos % 2 === 0 ? "a" : "b";
  return isValidAmud(name, d, a) ? { daf: d, amud: a } : null;
}

/** "ב." or "ב.–ג:" for a day that covers several amudim. */
export function dafRangeHe(daf: number, amud: string, endDaf?: number | null, endAmud?: string | null): string {
  const start = dafLabelHe(daf, amud);
  return endDaf && endAmud ? `${start}–${dafLabelHe(endDaf, endAmud)}` : start;
}

export function dafRangeEn(daf: number, amud: string, endDaf?: number | null, endAmud?: string | null): string {
  const start = dafLabelEn(daf, amud);
  return endDaf && endAmud ? `${start}–${dafLabelEn(endDaf, endAmud)}` : start;
}
