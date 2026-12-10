"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Captions,
  Coins,
  CreditCard,
  Download,
  FolderKanban,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useTheme } from "@/components/ThemeProvider";
import { apiFetch } from "@/lib/api";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: FolderKanban },
  { href: "/projects/new", label: "New Project", icon: Plus },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/exports", label: "Export History", icon: Download },
  { href: "/billing", label: "Billing & Credits", icon: CreditCard },
  { href: "/settings", label: "Account Settings", icon: Settings },
];

function SidebarContent({
  user,
  pathname,
  credits,
  planName,
  onCloseDrawer,
  onLogout,
}: {
  user: User;
  pathname: string;
  credits: number | null;
  planName: string;
  onCloseDrawer: () => void;
  onLogout: () => Promise<void>;
}) {
  const allItems =
    user.role === "admin"
      ? [...NAV_ITEMS, { href: "/admin", label: "Admin Console", icon: ShieldCheck }]
      : NAV_ITEMS;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold text-sm tracking-tight">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel)]">
            <Captions className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>MonoCaption</span>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1 text-[var(--muted)] hover:text-[var(--text)]"
          onClick={onCloseDrawer}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Workspace" className="flex-1 space-y-1 p-3">
        {allItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseDrawer}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-[var(--panel)] text-[var(--text)] font-medium border border-[var(--border)]"
                  : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--panel)]/60 border border-transparent",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[var(--border)] p-3 space-y-2.5">
        <Link
          href="/billing"
          className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs hover:bg-[var(--panel)] transition-colors"
        >
          <span className="flex items-center gap-1.5 text-[var(--muted)]">
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{planName} Plan</span>
          </span>
          <span className="font-semibold text-[var(--text)]">
            {credits !== null ? `${credits} cr` : "—"}
          </span>
        </Link>

        <div className="flex items-center justify-between px-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium">{user.full_name || user.email}</p>
            <p className="truncate text-[11px] text-[var(--muted)]">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            className="p-1.5 rounded-md text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  title,
  actions,
  fullWidth = false,
}: {
  children: React.ReactNode;
  title?: string;
  actions?: React.ReactNode;
  fullWidth?: boolean;
}) {
  const { user, loading, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [credits, setCredits] = useState<number | null>(null);
  const [planName, setPlanName] = useState<string>("Free");
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    apiFetch<{ available_credits: number; plan_name: string }>("/api/projects/dashboard/summary")
      .then((s) => {
        if (active) {
          setCredits(s.available_credits);
          setPlanName(s.plan_name);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-sm text-[var(--muted)]">
        Loading workspace...
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
      <aside className="hidden lg:block w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)]">
        <SidebarContent
          user={user}
          pathname={pathname}
          credits={credits}
          planName={planName}
          onCloseDrawer={() => setDrawerOpen(false)}
          onLogout={handleLogout}
        />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 bg-[var(--surface)] border-r border-[var(--border)]">
            <SidebarContent
              user={user}
              pathname={pathname}
              credits={credits}
              planName={planName}
              onCloseDrawer={() => setDrawerOpen(false)}
              onLogout={handleLogout}
            />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--bg)] px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden rounded-md border border-[var(--border)] p-1.5 text-[var(--muted)] hover:text-[var(--text)]"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            {title && <h1 className="truncate text-base font-semibold tracking-tight">{title}</h1>}
          </div>

          <div className="flex items-center gap-2">
            {actions}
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
            <Link href="/projects/new" className="hidden sm:inline-flex">
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Project</span>
              </Button>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className={cn(
            "flex-1",
            fullWidth ? "p-0 overflow-hidden" : "mx-auto w-full max-w-6xl p-4 sm:p-6",
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
