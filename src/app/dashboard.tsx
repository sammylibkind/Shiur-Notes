"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "@/components/icons";
import type { ShiurListItem } from "@/lib/data";
import { dafRangeEn, dafRangeHe, getMasechta, MASECHTOS } from "@/lib/masechtos";
import { formatDate, formatMonth } from "@/lib/format";

type View = "masechta" | "date";

export function Dashboard({ items }: { items: ShiurListItem[] }) {
  const [view, setView] = useState<View>("masechta");
  useEffect(() => {
    try {
      const v = localStorage.getItem("dashboard:view");
      if (v === "date" || v === "masechta") setView(v);
    } catch {}
  }, []);
  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem("dashboard:view", v);
    } catch {}
  };

  const byMasechta = useMemo(() => {
    const groups = new Map<string, ShiurListItem[]>();
    for (const it of items) groups.set(it.masechta, [...(groups.get(it.masechta) ?? []), it]);
    const order = (n: string) => MASECHTOS.findIndex((x) => x.name === n);
    return [...groups.entries()]
      .sort((a, b) => order(a[0]) - order(b[0]))
      .map(([name, list]) => ({
        name,
        list: [...list].sort((a, b) => a.daf - b.daf || a.amud.localeCompare(b.amud) || a.date.localeCompare(b.date)),
      }));
  }, [items]);

  const byMonth = useMemo(() => {
    const groups = new Map<string, ShiurListItem[]>();
    for (const it of items) {
      const k = it.date.slice(0, 7);
      groups.set(k, [...(groups.get(k) ?? []), it]);
    }
    return [...groups.entries()];
  }, [items]);

  const latest = items[0];

  return (
    <div>
      {latest && (
        <Link
          href={`/shiur/${latest.id}`}
          className="card mb-10 block p-5 transition-colors hover:border-line-strong sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-4">
            <span className="label">Most recent · {formatDate(latest.date)}</span>
            <span className="shrink-0 text-sm text-muted">{latest.passageCount} passage{latest.passageCount === 1 ? "" : "s"}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-hebrew text-2xl" dir="rtl">
              {getMasechta(latest.masechta)?.he} {dafRangeHe(latest.daf, latest.amud, latest.endDaf, latest.endAmud)}
            </span>
            <span className="text-muted">
              {latest.masechta} {dafRangeEn(latest.daf, latest.amud, latest.endDaf, latest.endAmud)}
            </span>
          </div>
          {latest.sugyaTitles && (
            <p className="font-hebrew mt-1 text-lg" dir="auto">
              {latest.sugyaTitles}
            </p>
          )}
          {latest.topic && (
            <p className="mt-1 text-[15px]" dir="auto">
              {latest.topic}
            </p>
          )}
          {latest.primaryText && (
            <p className="font-hebrew mt-4 line-clamp-2 text-lg leading-relaxed text-ink/80" dir="rtl">
              {latest.primaryText}
            </p>
          )}
        </Link>
      )}

      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-[13px] font-semibold uppercase tracking-[0.1em]">All shiurim</h1>
        <div className="flex rounded-md border border-line bg-surface p-0.5 text-sm" role="tablist">
          {(["masechta", "date"] as View[]).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => choose(v)}
              className={`rounded px-3 py-1 transition-colors ${view === v ? "bg-ink text-paper" : "text-muted hover:text-ink"}`}
            >
              {v === "masechta" ? "By masechta" : "By date"}
            </button>
          ))}
        </div>
      </div>

      {view === "masechta"
        ? byMasechta.map((g) => (
            <Group key={g.name} title={<MasechtaTitle name={g.name} />} count={g.list.length} storageKey={`m:${g.name}`}>
              {g.list.map((it) => (
                <Row key={it.id} item={it} showMasechta={false} />
              ))}
            </Group>
          ))
        : byMonth.map(([month, list]) => (
            <Group key={month} title={<span className="font-medium">{formatMonth(month)}</span>} count={list.length} storageKey={`d:${month}`}>
              {list.map((it) => (
                <Row key={it.id} item={it} showMasechta />
              ))}
            </Group>
          ))}
    </div>
  );
}

function MasechtaTitle({ name }: { name: string }) {
  const m = getMasechta(name);
  return (
    <span className="flex items-baseline gap-2">
      <span className="font-hebrew text-xl" dir="rtl">
        {m?.he}
      </span>
      <span className="text-sm text-muted">{name}</span>
    </span>
  );
}

function Group({
  title,
  count,
  storageKey,
  children,
}: {
  title: React.ReactNode;
  count: number;
  storageKey: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(`group:${storageKey}`) === "0") setOpen(false);
    } catch {}
  }, [storageKey]);
  return (
    <div className="border-t border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          try {
            localStorage.setItem(`group:${storageKey}`, next ? "1" : "0");
          } catch {}
        }}
        className="flex w-full items-center gap-2 py-3 text-left"
      >
        <ChevronDown className={`h-4 w-4 text-faint transition-transform ${open ? "" : "-rotate-90"}`} />
        {title}
        <span className="ml-auto text-xs text-faint">{count}</span>
      </button>
      {open && <ul className="pb-3">{children}</ul>}
    </div>
  );
}

function Row({ item, showMasechta }: { item: ShiurListItem; showMasechta: boolean }) {
  const m = getMasechta(item.masechta);
  return (
    <li>
      <Link
        href={`/shiur/${item.id}`}
        className="grid grid-cols-[4.5rem_1fr] items-baseline gap-x-4 gap-y-0.5 rounded-md px-2 py-2.5 transition-colors hover:bg-surface sm:grid-cols-[7rem_9rem_1fr]"
      >
        <span className="text-sm tabular-nums text-muted">{formatDate(item.date, true)}</span>
        <span className="flex items-baseline gap-2">
          <span className="font-hebrew text-lg" dir="rtl">
            {showMasechta ? `${m?.he} ` : ""}
            {dafRangeHe(item.daf, item.amud, item.endDaf, item.endAmud)}
          </span>
          <span className="text-xs text-faint">{dafRangeEn(item.daf, item.amud, item.endDaf, item.endAmud)}</span>
        </span>
        <span className="col-start-2 min-w-0 sm:col-start-3">
          <span className="font-hebrew block truncate text-[17px]" dir="auto">
            {item.sugyaTitles || item.topic || <span className="font-sans text-[15px] text-faint">No sugya yet</span>}
          </span>
          {item.sugyaTitles && item.topic && (
            <span className="block truncate text-xs text-muted" dir="auto">
              {item.topic}
            </span>
          )}
          {item.primaryText && (
            <span className="font-hebrew block truncate text-[15px] text-muted" dir="rtl">
              {item.primaryText}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
