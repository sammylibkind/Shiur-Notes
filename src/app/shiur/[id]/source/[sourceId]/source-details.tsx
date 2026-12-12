"use client";

import { useState, useTransition } from "react";
import { updateSource } from "@/app/source-actions";
import { TextSuggest } from "@/components/text-suggest";
import type { SourceVocab } from "@/lib/data";
import { getMasechta, isValidAmud, MASECHTOS } from "@/lib/masechtos";
import { SEFER_STARTERS, STARTER_TYPES } from "@/lib/sources-shared";

type Details = {
  id: string;
  type: string;
  sefer: string;
  dibburHamaschil: string;
  reference: string;
  masechta: string | null;
  daf: number | null;
  amud: string | null;
};

/** Editable title, dibbur hamaschil, type and location. Each field saves when it loses focus. */
export function SourceDetails({ source, vocab }: { source: Details; vocab: SourceVocab }) {
  const [v, setV] = useState(source);
  const [saved, setSaved] = useState(source);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  const commit = (patch: Parameters<typeof updateSource>[1], next: Partial<Details>) =>
    start(async () => {
      const res = await updateSource(source.id, patch);
      if (res.ok) {
        setSaved((s) => ({ ...s, ...next }));
        setError(null);
      } else setError(res.error ?? "Couldn't save.");
    });

  const commitText = (key: "sefer" | "dibburHamaschil" | "reference" | "type", value = v[key]) => {
    if (value !== saved[key]) commit({ [key]: value }, { [key]: value });
  };

  const commitLocation = (next: Details) => {
    setV(next);
    if (!next.masechta) return commit({ location: null }, { masechta: null, daf: null, amud: null });
    if (next.daf && next.amud && isValidAmud(next.masechta, next.daf, next.amud))
      commit({ location: { masechta: next.masechta, daf: next.daf, amud: next.amud } }, next);
  };

  const m = v.masechta ? getMasechta(v.masechta) : null;
  const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => e.key === "Enter" && e.currentTarget.blur();

  return (
    <div className="mt-2 space-y-3">
      <TextSuggest
        ariaLabel="Sefer / author"
        value={v.sefer}
        onChange={(sefer) => setV({ ...v, sefer })}
        onCommit={(sefer) => commitText("sefer", sefer)}
        suggestions={[...vocab.sefarim, ...SEFER_STARTERS]}
        placeholder="Sefer / author"
        className="font-hebrew w-full bg-transparent text-4xl leading-tight outline-none placeholder:text-faint"
      />
      <label className="flex items-baseline gap-2" dir="rtl">
        <span className="font-hebrew shrink-0 text-lg text-muted">ד״ה</span>
        <input
          aria-label="Dibbur hamaschil"
          dir="rtl"
          value={v.dibburHamaschil}
          placeholder="דיבור המתחיל"
          onChange={(e) => setV({ ...v, dibburHamaschil: e.target.value })}
          onBlur={() => commitText("dibburHamaschil")}
          onKeyDown={blurOnEnter}
          className="font-hebrew w-full bg-transparent text-xl outline-none placeholder:text-faint"
          maxLength={300}
        />
      </label>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-1 text-sm text-muted">
        <div className="flex items-start gap-2">
          <span className="pt-1">Type</span>
          <div className="w-44">
            <TextSuggest
              ariaLabel="Type of source"
              value={v.type}
              onChange={(type) => setV({ ...v, type })}
              onCommit={(type) => commitText("type", type)}
              suggestions={[...vocab.types, ...STARTER_TYPES]}
              placeholder="e.g. ראשון"
              className="font-hebrew w-full rounded border border-line bg-surface px-2 py-1 text-ink"
              max={4}
              maxLength={100}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>On</span>
          <select
            aria-label="Masechta"
            value={v.masechta ?? ""}
            onChange={(e) => {
              const masechta = e.target.value || null;
              const ms = masechta ? getMasechta(masechta) : null;
              commitLocation({
                ...v,
                masechta,
                daf: ms ? (v.daf && v.daf <= ms.lastDaf ? v.daf : ms.firstDaf) : null,
                amud: ms ? (v.amud ?? "a") : null,
              });
            }}
            className="rounded border border-line bg-surface px-2 py-1 text-ink"
          >
            <option value="">— no daf —</option>
            {MASECHTOS.map((x) => (
              <option key={x.name} value={x.name}>
                {x.he}
              </option>
            ))}
          </select>
          {m && (
            <>
              <input
                aria-label="Daf"
                type="number"
                inputMode="numeric"
                min={m.firstDaf}
                max={m.lastDaf}
                value={v.daf ?? ""}
                onChange={(e) => setV({ ...v, daf: Number(e.target.value) || null })}
                onBlur={() => commitLocation(v)}
                className="w-16 rounded border border-line bg-surface px-2 py-1 tabular-nums text-ink"
              />
              <select
                aria-label="Amud"
                value={v.amud ?? "a"}
                onChange={(e) => commitLocation({ ...v, amud: e.target.value })}
                className="font-hebrew rounded border border-line bg-surface px-2 py-1 text-ink"
              >
                <option value="a">ע״א</option>
                <option value="b">ע״ב</option>
              </select>
            </>
          )}
        </div>

        <label className="flex min-w-0 basis-full items-center gap-2 sm:basis-auto sm:flex-1">
          <span className="shrink-0">Reference</span>
          <input
            dir="auto"
            value={v.reference}
            placeholder="e.g. סימן שמ ס״ק א"
            onChange={(e) => setV({ ...v, reference: e.target.value })}
            onBlur={() => commitText("reference")}
            onKeyDown={blurOnEnter}
            className="min-w-0 flex-1 border-b border-transparent bg-transparent text-ink outline-none placeholder:text-faint hover:border-line focus:border-line-strong"
            maxLength={200}
          />
        </label>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
