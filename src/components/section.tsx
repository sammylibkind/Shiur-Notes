"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "./icons";

/** Collapsible section; remembers open/closed per key on this device. */
export function Section({
  id,
  title,
  hint,
  defaultOpen = true,
  actions,
  children,
}: {
  id: string;
  title: React.ReactNode;
  hint?: React.ReactNode;
  defaultOpen?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    try {
      const v = localStorage.getItem(`section:${id}`);
      if (v !== null) setOpen(v === "1");
    } catch {}
  }, [id]);
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(`section:${id}`, o ? "0" : "1");
      } catch {}
      return !o;
    });
  };
  return (
    <section className="border-t border-line">
      <div className="flex items-center gap-3 py-4">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="group flex flex-1 items-center gap-2 text-left"
        >
          <ChevronDown className={`h-4 w-4 text-faint transition-transform ${open ? "" : "-rotate-90"}`} />
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-ink">{title}</h2>
          {hint && <span className="text-sm text-muted">{hint}</span>}
        </button>
        {open && actions}
      </div>
      {open && <div className="pb-8">{children}</div>}
    </section>
  );
}
