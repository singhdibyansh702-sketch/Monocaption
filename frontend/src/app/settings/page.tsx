"use client";

import React, { useState } from "react";
import { CheckCircle2, Monitor, Moon, Sun } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { useTheme } from "@/components/ThemeProvider";
import { Button, Card, Input, Label } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import type { ThemePreference, User } from "@/lib/types";

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [fullNameOverride, setFullNameOverride] = useState<string | null>(null);
  const fullName = fullNameOverride ?? user?.full_name ?? "";
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiFetch<User>("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ full_name: fullName, theme_preference: theme }),
      });
      await refreshUser();
      setSavedMsg("Profile and appearance preferences saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleThemeChange(next: ThemePreference) {
    setTheme(next);
    try {
      await apiFetch("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ theme_preference: next }),
      });
    } catch {
      // localStorage persistence still applies
    }
  }

  return (
    <AppShell title="Account Settings">
      <div className="mx-auto max-w-2xl space-y-6">
        {savedMsg && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{savedMsg}</span>
          </div>
        )}

        <Card className="p-6">
          <h2 className="text-sm font-semibold">Profile</h2>
          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div>
              <Label htmlFor="set-email">Email</Label>
              <Input id="set-email" value={user?.email || ""} disabled />
            </div>
            <div>
              <Label htmlFor="set-name">Full name</Label>
              <Input
                id="set-name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullNameOverride(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </form>
        </Card>

        <Card className="p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold">Theme Preference</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Choose an explicit appearance or follow your operating system setting.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                id: "system" as ThemePreference,
                label: `System (Currently ${resolvedTheme})`,
                icon: Monitor,
              },
              { id: "light" as ThemePreference, label: "Light", icon: Sun },
              { id: "dark" as ThemePreference, label: "Dark", icon: Moon },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleThemeChange(opt.id)}
                  className={`flex items-center gap-2.5 rounded-md border p-3 text-xs font-medium text-left cursor-pointer ${
                    active
                      ? "border-[var(--text)] bg-[var(--panel)]"
                      : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
