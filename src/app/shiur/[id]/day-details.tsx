"use client";

import { useState, useTransition } from "react";
import { updateShiurDetails } from "@/app/actions";

/** Inline-editable topic, sugya and date. Saves when a field loses focus. */
export function DayDetails({ id, date, topic, sugya }: { id: string; date: string; topic: string; sugya: string }) {
  const [values, setValues] = useState({ date, topic, sugya });
  const [saved, setSaved] = useState({ date, topic, sugya });
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const commit = (key: keyof typeof values) => {
    if (values[key] === saved[key]) return;
    start(async () => {
      const res = await updateShiurDetails(id, { [key]: values[key] });
      if (res.ok) {
        setSaved((s) => ({ ...s, [key]: values[key] }));
        setError(null);
      } else setError(res.error ?? "Couldn't save.");
    });
  };

  return (
    <div className="mt-4 space-y-2">
      <input
        aria-label="Topic"
        dir="auto"
        value={values.topic}
        placeholder="Add a topic…"
        onChange={(e) => setValues({ ...values, topic: e.target.value })}
        onBlur={() => commit("topic")}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="w-full bg-transparent text-lg outline-none placeholder:text-faint"
        maxLength={300}
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
        <label className="flex items-center gap-2">
          <span>Sugya</span>
          <input
            dir="auto"
            value={values.sugya}
            placeholder="none"
            onChange={(e) => setValues({ ...values, sugya: e.target.value })}
            onBlur={() => commit("sugya")}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="min-w-0 border-b border-transparent bg-transparent text-ink outline-none placeholder:text-faint hover:border-line focus:border-line-strong"
            maxLength={200}
          />
        </label>
        <label className="flex items-center gap-2">
          <span>Date</span>
          <input
            type="date"
            value={values.date}
            onChange={(e) => setValues({ ...values, date: e.target.value })}
            onBlur={() => commit("date")}
            className="bg-transparent text-ink outline-none"
          />
        </label>
        {error && <span className="text-danger">{error}</span>}
      </div>
    </div>
  );
}
