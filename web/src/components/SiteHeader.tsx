import React from "react";
import { plainClick } from "../api";

export function SiteHeader({
  theme,
  setTheme,
  visit,
}: {
  theme: string;
  setTheme: (theme: string) => void;
  visit: (url: string) => void;
}) {
  return (
    <header className="site-header">
      <a
        href="/"
        onClick={(e) => {
          if (plainClick(e)) {
            e.preventDefault();
            visit("/");
          }
        }}
      >
        <svg
          aria-hidden="true"
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
        >
          <rect width="32" height="32" rx="9" fill="var(--accent)" />
          <path
            d="M8 22V9m0 8 4-4a2 2 0 0 1 3 2v7m3 0V9m0 8 4-4a2 2 0 0 1 3 2v7"
            stroke="var(--surface)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        heheserver <span>Gallery</span>
      </a>
      <select
        aria-label="Theme"
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
      >
        <option value="auto">System theme</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </header>
  );
}
