"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { createShiur, type FormState } from "@/app/actions";
import { getMasechta, hebrewNumeral, isValidAmud, MASECHTOS, SEDARIM } from "@/lib/masechtos";
import { todayLocal } from "@/lib/format";

export function NewShiurForm({
  sugyos,
  defaults,
}: {
  sugyos: { masechta: string; title: string }[];
  defaults?: { masechta: string; daf: number; amud: string };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(createShiur, {});
  const [date, setDate] = useState("");
  const [masechta, setMasechta] = useState(defaults?.masechta ?? "Berakhot");
  const [daf, setDaf] = useState<string>(String(defaults?.daf ?? 2));
  const [amud, setAmud] = useState<"a" | "b">((defaults?.amud as "a" | "b") ?? "a");

  useEffect(() => setDate(todayLocal()), []);

  const m = getMasechta(masechta)!;
  const dafNum = Number(daf);
  const valid = isValidAmud(masechta, dafNum, amud);
  const sugyaOptions = useMemo(() => sugyos.filter((s) => s.masechta === masechta), [sugyos, masechta]);

  return (
    <form action={action} className="mt-8 space-y-6">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <label className="block">
          <span className="label">Date</span>
          <input type="date" name="date" value={date} onChange={(e) => setDate(e.target.value)} required className="field mt-1.5" />
        </label>
        <label className="block">
          <span className="label">Masechta</span>
          <select
            name="masechta"
            value={masechta}
            onChange={(e) => setMasechta(e.target.value)}
            className="field mt-1.5"
          >
            {SEDARIM.map((seder) => (
              <optgroup key={seder} label={`סדר ${seder}`}>
                {MASECHTOS.filter((x) => x.seder === seder).map((x) => (
                  <option key={x.name} value={x.name}>
                    {x.he} — {x.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-[1fr_auto] items-end gap-4">
        <label className="block">
          <span className="label">Daf</span>
          <input
            type="number"
            inputMode="numeric"
            name="daf"
            min={m.firstDaf}
            max={m.lastDaf}
            value={daf}
            onChange={(e) => setDaf(e.target.value)}
            required
            className="field mt-1.5 tabular-nums"
          />
        </label>
        <div>
          <span className="label">Amud</span>
          <input type="hidden" name="amud" value={amud} />
          <div className="mt-1.5 flex rounded-md border border-line bg-surface p-0.5">
            {(["a", "b"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAmud(a)}
                aria-pressed={amud === a}
                className={`font-hebrew min-w-14 rounded px-3 py-1.5 text-lg transition-colors ${amud === a ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
              >
                {a === "a" ? "ע״א" : "ע״ב"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="font-hebrew -mt-2 text-2xl" dir="rtl" aria-live="polite">
        {valid ? (
          <>
            {m.he} {hebrewNumeral(dafNum)}
            {amud === "a" ? "." : ":"}
          </>
        ) : (
          <span className="font-sans text-sm text-danger" dir="ltr">
            {m.name} runs from {m.firstDaf}
            {m.firstAmud} to {m.lastDaf}
            {m.lastAmud}.
          </span>
        )}
      </p>

      <label className="block">
        <span className="label">Topic</span>
        <input
          name="topic"
          dir="auto"
          placeholder="e.g. זמן קריאת שמע של ערבית"
          className="field mt-1.5"
          maxLength={300}
        />
      </label>

      <label className="block">
        <span className="label">
          Sugya <span className="normal-case tracking-normal text-faint">(optional — groups several days)</span>
        </span>
        <input name="sugya" dir="auto" list="sugya-options" className="field mt-1.5" maxLength={200} />
        <datalist id="sugya-options">
          {sugyaOptions.map((s) => (
            <option key={s.title} value={s.title} />
          ))}
        </datalist>
      </label>

      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={pending || !valid || !date}>
        {pending ? "Creating…" : "Create shiur"}
      </button>
    </form>
  );
}
