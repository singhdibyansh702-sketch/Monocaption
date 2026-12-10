"use client";

import React, { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import type { ThemePreference } from "@/lib/types";

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  setTheme: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
});

function subscribeSystemTheme(callback: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSystemThemeSnapshot(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getSystemThemeServer(): "light" | "dark" {
  return "dark";
}

function subscribeStoredTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("mcs-theme-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("mcs-theme-change", callback);
  };
}

function getStoredThemeSnapshot(): ThemePreference {
  try {
    const val = localStorage.getItem("color-scheme");
    if (val === "light" || val === "dark") return val;
  } catch {
    // ignore
  }
  return "system";
}

function getStoredThemeServer(): ThemePreference {
  return "system";
}

function applyMetaScheme(pref: ThemePreference) {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", pref === "system" ? "light dark" : pref);
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemTheme = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemThemeSnapshot,
    getSystemThemeServer,
  );
  const theme = useSyncExternalStore(
    subscribeStoredTheme,
    getStoredThemeSnapshot,
    getStoredThemeServer,
  );

  useEffect(() => {
    applyMetaScheme(theme);
  }, [theme]);

  const resolvedTheme: "light" | "dark" = theme === "system" ? systemTheme : theme;

  const setTheme = useCallback((next: ThemePreference) => {
    applyMetaScheme(next);
    try {
      if (next === "system") {
        localStorage.removeItem("color-scheme");
      } else {
        localStorage.setItem("color-scheme", next);
      }
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("mcs-theme-change"));
  }, []);

  const toggleTheme = useCallback(() => {
    const target = resolvedTheme === "dark" ? "light" : "dark";
    if (target === systemTheme) {
      setTheme("system");
    } else {
      setTheme(target);
    }
  }, [resolvedTheme, systemTheme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
