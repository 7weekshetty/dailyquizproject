"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Mode = "light" | "dark";

/** Switches between the light (brand) and dark colour modes and remembers the choice in this browser. */
export function ThemeToggle({ withLabel = false }: { withLabel?: boolean }) {
  const [mode, setMode] = useState<Mode>("light");

  useEffect(() => {
    setMode(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const toggle = () => {
    const next: Mode = mode === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("dq-theme", next);
    } catch {
      // private browsing: the choice just lasts for this page view
    }
    setMode(next);
  };

  const target = mode === "light" ? "dark" : "light";
  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${target} mode`} title={`Switch to ${target} mode`}>
      {mode === "light" ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
      {withLabel && <span>{mode === "light" ? "Dark mode" : "Light mode"}</span>}
    </button>
  );
}
