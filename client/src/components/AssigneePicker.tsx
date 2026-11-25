import { useEffect, useMemo, useRef, useState } from "react";
import type { TeamMember } from "../types";
import { Avatar } from "./Avatar";

// Lowercase and strip accents, so "gab" finds "Gábor".
function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

type Option = { value: string; member: TeamMember | null };

export function AssigneePicker({
  members,
  value,
  onChange,
  allowEmpty = true,
}: {
  members: TeamMember[];
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const selected = members.find((m) => String(m.id) === value);

  // Names starting with the query come first, then names merely containing it.
  const options = useMemo<Option[]>(() => {
    const q = normalize(query.trim());
    if (!q) {
      const all: Option[] = members.map((m) => ({ value: String(m.id), member: m }));
      return allowEmpty ? [{ value: "", member: null }, ...all] : all;
    }
    const starts: Option[] = [];
    const contains: Option[] = [];
    for (const m of members) {
      const name = normalize(m.nickname || "");
      const email = normalize(m.email);
      const opt = { value: String(m.id), member: m };
      if (name.startsWith(q) || name.split(/\s+/).some((w) => w.startsWith(q)) || email.startsWith(q)) {
        starts.push(opt);
      } else if (name.includes(q) || email.includes(q)) {
        contains.push(opt);
      }
    }
    return [...starts, ...contains];
  }, [members, query, allowEmpty]);

  // Typing jumps to the best match; with an empty query, start on the current value.
  useEffect(() => {
    if (!open) return;
    if (query.trim()) {
      setHighlight(0);
    } else {
      const idx = options.findIndex((o) => o.value === value);
      setHighlight(idx >= 0 ? idx : 0);
    }
  }, [query, open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${highlight}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  function openWith(initial: string) {
    setQuery(initial);
    setOpen(true);
  }

  function close(refocus: boolean) {
    setOpen(false);
    setQuery("");
    if (refocus) buttonRef.current?.focus();
  }

  function select(next: string) {
    onChange(next);
    close(true);
  }

  function handleButtonKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 && e.key !== " ") {
      // Start typing on the closed picker: open it with that letter.
      e.preventDefault();
      openWith(e.key);
    } else if (e.key === "ArrowDown" || e.key === "Enter") {
      e.preventDefault();
      openWith("");
    }
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (options.length) setHighlight((h) => (h + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (options.length) setHighlight((h) => (h - 1 + options.length) % options.length);
    } else if (e.key === "Enter") {
      // Don't submit the surrounding form.
      e.preventDefault();
      const opt = options[highlight];
      if (opt) select(opt.value);
    } else if (e.key === "Escape") {
      // Close only the dropdown, not the modal around it.
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close(false) : openWith(""))}
        onKeyDown={handleButtonKeyDown}
        className="flex w-full items-center gap-2 rounded-lg border border-ink-100 bg-surface px-3 py-2 text-left text-sm text-ink-900 outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
      >
        {selected ? (
          <>
            <Avatar
              avatar={selected.avatar}
              name={selected.nickname || selected.email}
              size={22}
            />
            <span className="truncate">{selected.nickname || selected.email}</span>
          </>
        ) : (
          <span className="text-ink-500">Nincs hozzárendelve</span>
        )}
        <svg
          className="ml-auto h-4 w-4 shrink-0 text-ink-500"
          viewBox="0 0 24 24"
          fill="none"
        >
          <path
            d="M6 9l6 6 6-6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-ink-100 bg-surface shadow-panel">
          <div className="border-b border-ink-100 p-1.5">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Kezdd el írni a nevet…"
              aria-label="Felelős keresése"
              autoComplete="off"
              className="w-full rounded-md bg-ink-50/60 px-2.5 py-1.5 text-sm text-ink-900 outline-none placeholder:text-ink-500 focus:bg-surface focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto py-1">
            {options.length === 0 && (
              <div className="px-3 py-2 text-sm text-ink-500">Nincs találat</div>
            )}
            {options.map((o, i) => {
              const active = i === highlight;
              return (
                <button
                  key={o.value || "__none"}
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  data-idx={i}
                  tabIndex={-1}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => select(o.value)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition ${
                    active ? "bg-ink-50" : ""
                  } ${o.member ? "text-ink-900" : "text-ink-500"}`}
                >
                  {o.member ? (
                    <>
                      <Avatar
                        avatar={o.member.avatar}
                        name={o.member.nickname || o.member.email}
                        size={22}
                      />
                      <span className="truncate">{o.member.nickname || o.member.email}</span>
                    </>
                  ) : (
                    "Nincs hozzárendelve"
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
