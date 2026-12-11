import type { GemaraPassage, Source } from "@/lib/db/schema";
import { dafLabelHe, getMasechta } from "@/lib/masechtos";
import { TYPE_LABELS } from "@/lib/sources-shared";
import { COMMENTARIES } from "@/lib/gemara-shared";

export function sourceTitle(s: Pick<Source, "sefer" | "type">): string {
  return s.sefer.trim() || TYPE_LABELS[s.type].single;
}

/** Location is left out when it's the same daf as the shiur day (`day`), since it would repeat on every card. */
export function sourceSubtitle(
  s: Pick<Source, "dibburHamaschil" | "masechta" | "daf" | "amud" | "reference">,
  day?: { masechta: string; daf: number; amud: string },
): string {
  const parts: string[] = [];
  if (s.dibburHamaschil.trim()) parts.push(`ד״ה ${s.dibburHamaschil.trim()}`);
  const sameAsDay = day && s.masechta === day.masechta && s.daf === day.daf && s.amud === day.amud;
  if (s.masechta && s.daf && s.amud && !sameAsDay) parts.push(`${getMasechta(s.masechta)?.he ?? s.masechta} ${dafLabelHe(s.daf, s.amud)}`);
  if (s.reference.trim()) parts.push(s.reference.trim());
  return parts.join(" · ");
}

/** What kind of text a passage is in, e.g. "Gemara" or "תוספות". */
export function passageKindLabel(p: Pick<GemaraPassage, "textKind">): string {
  return p.textKind === "gemara" ? "Gemara" : COMMENTARIES[p.textKind].he;
}

export function passageTitle(
  p: Pick<GemaraPassage, "label" | "isPrimary" | "daf" | "amud" | "textKind" | "textSnapshot">,
): string {
  const base =
    p.label.trim() ||
    (p.textKind === "gemara"
      ? p.isPrimary
        ? "Main passage"
        : "Passage"
      : `${COMMENTARIES[p.textKind].he} ${snippet(p.textSnapshot, 3)}`);
  return `${base} (${dafLabelHe(p.daf, p.amud)})`;
}

export function snippet(text: string, words = 8): string {
  const w = text.split(" ");
  return w.length > words ? `${w.slice(0, words).join(" ")}…` : text;
}
