"use client";

import { useState } from "react";

/**
 * A plain text box with optional suggestions underneath. Anything can be typed;
 * the suggestions (things you've used before first) are only a shortcut.
 */
export function TextSuggest({
  value,
  onChange,
  onCommit,
  suggestions,
  placeholder,
  ariaLabel,
  className = "field",
  max = 6,
  alwaysShow = false,
  maxLength = 200,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Called when the field loses focus or a suggestion is tapped (for auto-saving fields). */
  onCommit?: (v: string) => void;
  suggestions: string[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  max?: number;
  /** Show suggestions even when the box isn't focused (used in the add-source sheet). */
  alwaysShow?: boolean;
  maxLength?: number;
}) {
  const [focused, setFocused] = useState(false);
  const q = value.trim().toLowerCase();
  const seen = new Set<string>();
  const list = suggestions
    .filter((s) => {
      const k = s.trim();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return k !== value.trim() && (!q || k.toLowerCase().includes(q));
    })
    .slice(0, max);
  const show = (focused || alwaysShow) && list.length > 0;

  return (
    <div>
      <input
        dir="auto"
        value={value}
        aria-label={ariaLabel}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onCommit?.(value);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={className}
      />
      {show && (
        <div className="mt-1.5 flex flex-wrap gap-1.5" dir="rtl">
          {list.map((s) => (
            <button
              key={s}
              type="button"
              // Keep focus logic simple: pick on mouse down so the box's blur doesn't swallow the tap.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(s);
                onCommit?.(s);
              }}
              className="font-hebrew rounded-full border border-line bg-surface px-2.5 py-0.5 text-sm text-muted hover:border-line-strong hover:text-ink"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
