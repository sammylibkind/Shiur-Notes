"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveShiurNotes, saveTopicNotes } from "@/app/actions";
import { saveSourceNotes } from "@/app/source-actions";

type Status = "idle" | "dirty" | "saving" | "saved" | "error";

/**
 * Auto-saving notes. Saves 700 ms after typing stops, when the field loses
 * focus, and when the tab is hidden. Each line's direction follows its own
 * first strong character, so Hebrew and English lines both align correctly.
 */
export function NotesEditor({
  id,
  initial,
  kind = "shiur",
  placeholder,
  minHeight = 180,
}: {
  id: string;
  initial: string;
  kind?: "shiur" | "source" | "topic";
  minHeight?: number;
  placeholder?: string;
}) {
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<Status>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const lastSaved = useRef(initial);
  const latest = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<void> | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (inflight.current) await inflight.current;
    const toSave = latest.current;
    if (toSave === lastSaved.current) return;
    setStatus("saving");
    const p = (kind === "source" ? saveSourceNotes : kind === "topic" ? saveTopicNotes : saveShiurNotes)(id, toSave)
      .then((res) => {
        if (!res.ok) throw new Error();
        lastSaved.current = toSave;
        setSavedAt(new Date(res.savedAt!));
        setStatus(latest.current === toSave ? "saved" : "dirty");
      })
      .catch(() => setStatus("error"));
    inflight.current = p;
    await p;
    inflight.current = null;
  }, [id, kind]);

  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    const onUnload = (e: BeforeUnloadEvent) => {
      if (latest.current !== lastSaved.current) {
        flush();
        e.preventDefault();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [flush]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minHeight)}px`;
  }, [value, minHeight]);

  return (
    <div>
      <textarea
        ref={ref}
        dir="auto"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          latest.current = e.target.value;
          // Lets the notes document at the bottom of the day update as you type.
          window.dispatchEvent(new CustomEvent("notes:change", { detail: { kind, id, value: e.target.value } }));
          setStatus("dirty");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 700);
        }}
        onBlur={flush}
        placeholder={placeholder ?? "Main ideas, the Maggid Shiur's questions, explanations, takeaways…\nכתוב בעברית או באנגלית"}
        className="notes card w-full resize-none px-4 py-3 text-[15px] leading-7 outline-none placeholder:text-faint focus:border-line-strong"
      />
      <p className="mt-2 h-4 text-xs text-faint" aria-live="polite">
        {status === "saving" && "Saving…"}
        {status === "dirty" && "Editing…"}
        {status === "saved" && savedAt && `Saved ${savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
        {status === "error" && (
          <button className="text-danger underline" onClick={flush}>
            Not saved — tap to retry
          </button>
        )}
      </p>
    </div>
  );
}
