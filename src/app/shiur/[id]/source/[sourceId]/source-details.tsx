"use client";

import { useState, useTransition } from "react";
import { updateSource } from "@/app/source-actions";
import type { SourceType } from "@/lib/db/schema";
import { getMasechta, isValidAmud, MASECHTOS } from "@/lib/masechtos";
import { SEFER_SUGGESTIONS, TYPE_LABELS, TYPE_ORDER } from "@/lib/sources-shared";

type Details = {
  id: string;
  type: SourceType;
  sefer: string;
  dibburHamaschil: string;
  reference: string;
  masechta: string | null;
  daf: number | null;
  amud: string | null;
};

/** Editable title, dibbur hamaschil, type and location. Each field saves when it loses focus. */
export function SourceDetails({ source, knownSefarim }: { source: Details; knownSefarim: string[] }) {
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

  const commitText = (key: "sefer" | "dibburHamaschil" | "reference") => {
    if (v[key] !== saved[key]) commit({ [key]: v[key] }, { [key]: v[key] });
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
      <input
        aria-label="Sefer / author"
        dir="auto"
        list="sefer-suggestions"
        value={v.sefer}
        placeholder={TYPE_LABELS[v.type].single}
        onChange={(e) => setV({ ...v, sefer: e.target.value })}
        onBlur={() => commitText("sefer")}
        onKeyDown={blurOnEnter}
        className="font-hebrew w-full bg-transparent text-4xl leading-tight outline-none placeholder:text-faint"
        maxLength={200}
      />
      <datalist id="sefer-suggestions">
        {[...new Set([...knownSefarim, ...SEFER_SUGGESTIONS[v.type]])].map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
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
        <label className="flex items-center gap-2">
          <span>Type</span>
          <select
            value={v.type}
            onChange={(e) => {
              const type = e.target.value as SourceType;
              setV({ ...v, type });
              commit({ type }, { type });
            }}
            className="rounded border border-line bg-surface px-2 py-1 text-ink"
          >
            {TYPE_ORDER.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t].single}
              </option>
            ))}
          </select>
        </label>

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
