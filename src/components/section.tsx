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
  toggleText,
  keepMounted = false,
  children,
}: {
  id: string;
  title: React.ReactNode;
  hint?: React.ReactNode;
  defaultOpen?: boolean;
  actions?: React.ReactNode;
  /** Show an explicit "Hide …" / "Show …" button, e.g. toggleText="Gemara". */
  toggleText?: string;
  /** Keep the content in the page while hidden, so it keeps its state. */
  keepMounted?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // Other parts of the page can ask a section to open: window event "section:open" with its id.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) return;
      setOpen(true);
      try {
        localStorage.setItem(`section:${id}`, "1");
      } catch {}
    };
    window.addEventListener("section:open", on);
    return () => window.removeEventListener("section:open", on);
  }, [id]);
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
        {toggleText && (
          <button type="button" onClick={toggle} className="btn-ghost shrink-0 !py-1 text-xs" aria-expanded={open}>
            {open ? `Hide ${toggleText}` : `Show ${toggleText}`}
          </button>
        )}
      </div>
      {keepMounted ? (
        <div className={open ? "pb-8" : "hidden"}>{children}</div>
      ) : (
        open && <div className="pb-8">{children}</div>
      )}
    </section>
  );
}
