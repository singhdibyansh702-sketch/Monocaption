"use client";

import React from "react";
import Link from "next/link";
import { Captions, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/primitives";

export function PublicHeader() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-xs">
      <a href="#main-content" className="skip-link visually-hidden focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-[var(--primary-bg)] focus:px-3 focus:py-2 focus:text-xs focus:text-[var(--primary-fg)]">
        Skip to main content
      </a>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-sm">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel)]">
            <Captions className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>MonoCaption</span>
        </Link>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm text-[var(--muted)]">
          <Link href="/features" className="hover:text-[var(--text)] transition-colors">
            Features
          </Link>
          <Link href="/pricing" className="hover:text-[var(--text)] transition-colors">
            Pricing
          </Link>
          <Link href="/#languages" className="hover:text-[var(--text)] transition-colors">
            Hinglish &amp; Hindi
          </Link>
          <Link href="/#faq" className="hover:text-[var(--text)] transition-colors">
            FAQ
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <Link href="/dashboard">
              <Button size="sm">Open Studio</Button>
            </Link>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm">Get Started Free</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-auto">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Captions className="h-4 w-4" aria-hidden="true" />
              <span>MonoCaption Studio</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
              Precision AI captioning for English, Hindi (Devanagari), and Hinglish creators.
            </p>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Product</h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
              <li><Link href="/features" className="hover:text-[var(--text)]">Features</Link></li>
              <li><Link href="/pricing" className="hover:text-[var(--text)]">Pricing</Link></li>
              <li><Link href="/signup" className="hover:text-[var(--text)]">Start Free</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Languages</h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
              <li><span>English Captions</span></li>
              <li><span>Hindi (Devanagari)</span></li>
              <li><span>Hinglish (Roman Mixed)</span></li>
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Legal</h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
              <li><Link href="/privacy" className="hover:text-[var(--text)]">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-[var(--text)]">Terms of Service</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-[var(--border)] pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <span>&copy; 2026 MonoCaption Studio. All rights reserved.</span>
          <span>Built for creators in India and worldwide.</span>
        </div>
      </div>
    </footer>
  );
}
