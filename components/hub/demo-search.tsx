"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";

interface SearchItem {
  title: string;
  detail: string;
  keywords: string;
  href: string;
}

export function DemoSearch({ items }: { items: SearchItem[] }) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const results = items.filter((item) => {
    const text = [item.title, item.detail, item.keywords]
      .join(" ")
      .toLowerCase();
    const words = text.split(/[^a-z0-9]+/);

    return terms.every((term) => words.some((word) => word.startsWith(term)));
  });

  // A matching title comes before incidental mentions in descriptions.
  if (terms.length) {
    const primary = (item: SearchItem) =>
      terms.every((term) => item.title.toLowerCase().includes(term));

    results.sort((a, b) => Number(primary(b)) - Number(primary(a)));
  }
  const selected = open && results[active];

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
        setOpen(true);
      }
    }
    document.addEventListener("keydown", focusSearch);

    return () => document.removeEventListener("keydown", focusSearch);
  }, []);

  useEffect(() => {
    if (open)
      list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open, query]);

  function go(href: string) {
    setOpen(false);
    input.current?.blur();
    router.push(href);
  }

  return (
    <div
      className="hub-search"
      id="demo-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Search aria-hidden size={20} />
      <input
        ref={input}
        aria-activedescendant={selected ? `demo-${active}` : undefined}
        aria-autocomplete="list"
        aria-controls="hub-results"
        aria-expanded={open}
        aria-label="Search demos"
        autoComplete="off"
        placeholder={`Search ${items.length} demos…`}
        role="combobox"
        type="text"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            setOpen(false);
            input.current?.blur();
          } else if (event.key === "Enter" && selected) {
            event.preventDefault();
            go(selected.href);
          } else if (
            ["ArrowDown", "ArrowUp"].includes(event.key) &&
            results.length
          ) {
            event.preventDefault();
            setOpen(true);
            setActive(
              (active + (event.key === "ArrowDown" ? 1 : -1) + results.length) %
                results.length,
            );
          }
        }}
      />
      {query ? (
        <button
          aria-label="Clear search"
          type="button"
          onClick={() => {
            setQuery("");
            setActive(0);
            input.current?.focus();
          }}
        >
          <X size={18} />
        </button>
      ) : (
        <kbd aria-hidden>⌘ K</kbd>
      )}
      <div className="hub-popup" hidden={!open}>
        <div ref={list} aria-label="Demos" id="hub-results" role="listbox">
          {results.map((item, index) => (
            <button
              key={item.href}
              aria-selected={active === index}
              id={`demo-${index}`}
              role="option"
              tabIndex={-1}
              type="button"
              onClick={() => go(item.href)}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(index)}
            >
              <span>{item.title}</span>
              <small>{item.detail}</small>
              <ArrowRight aria-hidden size={16} />
            </button>
          ))}
        </div>
        {!results.length && (
          <p role="status">No demos found. Try “KYC”, “age” or “bank”.</p>
        )}
      </div>
    </div>
  );
}
