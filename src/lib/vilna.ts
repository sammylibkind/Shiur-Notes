/**
 * The printed Vilna page (צורת הדף) for an amud, as a one-page PDF on HebrewBooks.org.
 * The app only links to / displays HebrewBooks' file; it does not copy or store it.
 *
 * HebrewBooks numbers the masechtos in Vilna Shas order, counting Shekalim (5).
 * Confirmed: Berakhot 1, Pesachim 4, Sukkah 7, Bava Metzia 22, Sanhedrin 24,
 * Zevachim 29, Niddah 37. The rest follow the same order. Kinnim/Tamid are bound
 * with Meilah (36) and continue its daf numbering, so Tamid uses 36.
 */
const HEBREWBOOKS_NUMBER: Record<string, number> = {
  Berakhot: 1,
  Shabbat: 2,
  Eruvin: 3,
  Pesachim: 4,
  // Shekalim: 5 (Yerushalmi, not in this app's list)
  Yoma: 6,
  Sukkah: 7,
  Beitzah: 8,
  "Rosh Hashanah": 9,
  Taanit: 10,
  Megillah: 11,
  "Moed Katan": 12,
  Chagigah: 13,
  Yevamot: 14,
  Ketubot: 15,
  Nedarim: 16,
  Nazir: 17,
  Sotah: 18,
  Gittin: 19,
  Kiddushin: 20,
  "Bava Kamma": 21,
  "Bava Metzia": 22,
  "Bava Batra": 23,
  Sanhedrin: 24,
  Makkot: 25,
  Shevuot: 26,
  "Avodah Zarah": 27,
  Horayot: 28,
  Zevachim: 29,
  Menachot: 30,
  Chullin: 31,
  Bekhorot: 32,
  Arakhin: 33,
  Temurah: 34,
  Keritot: 35,
  Meilah: 36,
  Tamid: 36,
  Niddah: 37,
};

/** e.g. Sanhedrin 22a → https://hebrewbooks.org/shas.aspx?mesechta=24&daf=22&format=pdf (22b → daf=22b). */
export function vilnaPageUrl(masechta: string, daf: number, amud: string): string | null {
  const n = HEBREWBOOKS_NUMBER[masechta];
  if (!n) return null;
  return `https://hebrewbooks.org/shas.aspx?mesechta=${n}&daf=${daf}${amud === "b" ? "b" : ""}&format=pdf`;
}
