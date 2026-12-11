"use client";

import { useState, useTransition } from "react";
import { updateShiurDetails } from "@/app/actions";
import { getMasechta } from "@/lib/masechtos";

/** Inline-editable day description, date and end daf. Saves when a field loses focus. */
export function DayDetails({
  id,
  date,
  topic,
  masechta,
  daf,
  amud,
  endDaf,
  endAmud,
}: {
  id: string;
  date: string;
  topic: string;
  masechta: string;
  daf: number;
  amud: string;
  endDaf: number | null;
  endAmud: string | null;
}) {
  const [values, setValues] = useState({ date, topic, endDaf: endDaf ? String(endDaf) : "", endAmud: endAmud ?? "b" });
  const [saved, setSaved] = useState(values);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const m = getMasechta(masechta)!;

  const save = (patch: Parameters<typeof updateShiurDetails>[1], next: Partial<typeof values>) =>
    start(async () => {
      const res = await updateShiurDetails(id, patch);
      if (res.ok) {
        setSaved((s) => ({ ...s, ...next }));
        setError(null);
      } else setError(res.error ?? "Couldn't save.");
    });

  const commitRange = (v = values) => {
    if (v.endDaf === saved.endDaf && v.endAmud === saved.endAmud) return;
    save({ endDaf: v.endDaf ? Number(v.endDaf) : null, endAmud: v.endAmud }, { endDaf: v.endDaf, endAmud: v.endAmud });
  };

  return (
    <div className="mt-4 space-y-2">
      <input
        aria-label="Description of the day"
        dir="auto"
        value={values.topic}
        placeholder="Add a short description of the day…"
        onChange={(e) => setValues({ ...values, topic: e.target.value })}
        onBlur={() => values.topic !== saved.topic && save({ topic: values.topic }, { topic: values.topic })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="w-full bg-transparent text-lg outline-none placeholder:text-faint"
        maxLength={300}
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
        <label className="flex items-center gap-2">
          <span>Date</span>
          <input
            type="date"
            value={values.date}
            onChange={(e) => setValues({ ...values, date: e.target.value })}
            onBlur={() => values.date !== saved.date && save({ date: values.date }, { date: values.date })}
            className="bg-transparent text-ink outline-none"
          />
        </label>
        <span className="flex items-center gap-2">
          <span>Through daf</span>
          <input
            aria-label="Last daf learned"
            type="number"
            inputMode="numeric"
            min={daf}
            max={m.lastDaf}
            placeholder="—"
            value={values.endDaf}
            onChange={(e) => setValues({ ...values, endDaf: e.target.value })}
            onBlur={() => commitRange()}
            className="w-14 rounded border border-line bg-surface px-1.5 py-0.5 tabular-nums text-ink"
          />
          <select
            aria-label="Last amud learned"
            value={values.endAmud}
            disabled={!values.endDaf}
            onChange={(e) => {
              const v = { ...values, endAmud: e.target.value };
              setValues(v);
              commitRange(v);
            }}
            className="font-hebrew rounded border border-line bg-surface px-1 py-0.5 text-ink disabled:opacity-40"
          >
            <option value="a">ע״א</option>
            <option value="b">ע״ב</option>
          </select>
          {values.endDaf && (
            <button
              className="text-xs underline hover:text-ink"
              onClick={() => {
                const v = { ...values, endDaf: "" };
                setValues(v);
                commitRange(v);
              }}
            >
              clear
            </button>
          )}
        </span>
        <span className="sr-only">
          Starts at {daf}
          {amud}
        </span>
        {error && <span className="text-danger">{error}</span>}
      </div>
    </div>
  );
}
