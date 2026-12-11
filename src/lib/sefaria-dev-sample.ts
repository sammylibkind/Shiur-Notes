import type { AmudText } from "./gemara-shared";

/**
 * DEVELOPMENT ONLY. Used when SEFARIA_DEV_SAMPLE=1 and Sefaria can't be
 * reached (e.g. in an offline build sandbox). Never cached, never used in
 * production. Text: opening of the Mishnah, Berakhot 2a (public domain).
 */
const SAMPLE = [
  "מאימתי קורין את שמע בערבין משעה שהכהנים נכנסים לאכול בתרומתן עד סוף האשמורה הראשונה דברי רבי אליעזר",
  "וחכמים אומרים עד חצות",
  "רבן גמליאל אומר עד שיעלה עמוד השחר",
  "מעשה ובאו בניו מבית המשתה אמרו לו לא קרינו את שמע אמר להם אם לא עלה עמוד השחר חייבין אתם לקרות",
  "ולא זו בלבד אמרו אלא כל מה שאמרו חכמים עד חצות מצותן עד שיעלה עמוד השחר",
  "הקטר חלבים ואברים מצותן עד שיעלה עמוד השחר וכל הנאכלים ליום אחד מצותן עד שיעלה עמוד השחר",
  "אם כן למה אמרו חכמים עד חצות כדי להרחיק אדם מן העבירה",
  "גמ׳ תנא היכא קאי דקתני מאימתי ותו מאי שנא דתני בערבית ברישא לתני דשחרית ברישא",
];

export function devSample(ref: string, versionTitle: string): AmudText {
  return {
    ref,
    heRef: ref,
    versionTitle,
    license: "DEV SAMPLE",
    versionSource: "",
    segments: SAMPLE,
    sample: true,
  };
}
