"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { Button, Card, Input, Label, StatusBadge } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import type { PlanConfig } from "@/lib/types";
import { formatDate } from "@/lib/utils";

interface AdminOverview {
  total_users: number;
  active_subscribers: number;
  free_users: number;
  paid_users: number;
  mrr_inr: number;
  total_exports: number;
  transcription_jobs: number;
  rendering_jobs: number;
  failed_jobs: number;
}

interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  plan_code: string;
  available_credits: number;
  used_credits: number;
  created_at: string;
}

interface AdminJob {
  id: string;
  project_id: string;
  user_id: string;
  job_type: string;
  status: string;
  progress: number;
  attempts: number;
  error_message?: string | null;
  created_at: string;
}

interface AdminLogItem {
  id: string;
  action: string;
  level: string;
  details: Record<string, unknown>;
  created_at: string;
}

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"users" | "plans" | "jobs" | "logs">("users");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [plans, setPlans] = useState<PlanConfig[]>([]);
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);
  const [creditDelta, setCreditDelta] = useState<Record<string, string>>({});
  const [creditReason, setCreditReason] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = useCallback(async () => {
    try {
      const [ov, us, pl, jb, lg] = await Promise.all([
        apiFetch<AdminOverview>("/api/admin/overview"),
        apiFetch<AdminUser[]>("/api/admin/users"),
        apiFetch<PlanConfig[]>("/api/billing/plans"),
        apiFetch<AdminJob[]>("/api/admin/jobs"),
        apiFetch<AdminLogItem[]>("/api/admin/logs"),
      ]);
      setOverview(ov);
      setUsers(us);
      setPlans(pl);
      setJobs(jb);
      setLogs(lg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin console");
    }
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") return;
    const id = setTimeout(() => {
      void loadAdmin();
    }, 0);
    return () => clearTimeout(id);
  }, [user, loadAdmin]);

  if (user && user.role !== "admin") {
    return (
      <AppShell title="Admin Console">
        <Card className="p-8 text-center text-sm text-[var(--muted)]">
          Administrator access is required to view this console.
        </Card>
      </AppShell>
    );
  }

  async function handleAdjustCredits(userId: string) {
    setError(null);
    setMsg(null);
    const delta = Number(creditDelta[userId] || 0);
    const reason = (creditReason[userId] || "Manual admin credit adjustment").trim();
    if (!delta) {
      setError("Enter a non-zero credit delta.");
      return;
    }
    try {
      await apiFetch(`/api/admin/users/${userId}/credits`, {
        method: "POST",
        body: JSON.stringify({ delta, reason }),
      });
      setMsg(`Adjusted credits by ${delta > 0 ? `+${delta}` : delta}.`);
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Credit adjustment failed");
    }
  }

  async function handleSavePlan(plan: PlanConfig) {
    setError(null);
    setMsg(null);
    try {
      await apiFetch(`/api/admin/plans/${plan.code}`, {
        method: "PATCH",
        body: JSON.stringify({
          price_inr: plan.price_inr,
          monthly_credits: plan.monthly_credits,
          max_duration_seconds: plan.max_duration_seconds,
          max_resolution: plan.max_resolution,
          allow_4k: plan.allow_4k,
        }),
      });
      setMsg(`Updated ${plan.name} plan configuration.`);
      loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Plan update failed");
    }
  }

  return (
    <AppShell title="Admin Console">
      <div className="space-y-6">
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-600/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {msg && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{msg}</span>
          </div>
        )}

        {/* KPI Overview */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Total Users</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.total_users ?? "—"}</div>
            <div className="text-[11px] text-[var(--muted)] mt-0.5">
              {overview ? `${overview.free_users} free / ${overview.paid_users} paid` : ""}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Active Subscribers</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.active_subscribers ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Estimated MRR</div>
            <div className="mt-1 text-2xl font-semibold">₹{overview?.mrr_inr ?? 0}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Completed Exports</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.total_exports ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Jobs (ASR / Render / Failed)</div>
            <div className="mt-1 text-lg font-semibold font-mono">
              {overview ? `${overview.transcription_jobs} / ${overview.rendering_jobs} / ${overview.failed_jobs}` : "—"}
            </div>
          </Card>
        </div>

        {/* Admin Tabs */}
        <div className="flex gap-2 border-b border-[var(--border)] pb-2 text-xs">
          {(
            [
              { id: "users", label: "Users & Credits" },
              { id: "plans", label: "Plan Limits & Pricing" },
              { id: "jobs", label: "Job Queue Monitor" },
              { id: "logs", label: "System & Audit Logs" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 font-medium border cursor-pointer ${
                tab === t.id
                  ? "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)]"
                  : "bg-[var(--card)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "users" && (
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">Users and credit management</caption>
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">User</th>
                  <th scope="col" className="px-4 py-3 font-medium">Role</th>
                  <th scope="col" className="px-4 py-3 font-medium">Plan</th>
                  <th scope="col" className="px-4 py-3 font-medium">Credits</th>
                  <th scope="col" className="px-4 py-3 font-medium">Adjust Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{u.full_name || "—"}</div>
                      <div className="text-[11px] text-[var(--muted)]">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">{u.role}</td>
                    <td className="px-4 py-3 uppercase font-mono">{u.plan_code}</td>
                    <td className="px-4 py-3 font-mono">
                      {u.available_credits} avail / {u.used_credits} used
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          placeholder="+10"
                          aria-label={`Credit delta for ${u.email}`}
                          value={creditDelta[u.id] || ""}
                          onChange={(e) => setCreditDelta({ ...creditDelta, [u.id]: e.target.value })}
                          className="h-7 w-20 text-xs"
                        />
                        <Input
                          placeholder="Audit reason"
                          aria-label={`Audit reason for ${u.email}`}
                          value={creditReason[u.id] || ""}
                          onChange={(e) => setCreditReason({ ...creditReason, [u.id]: e.target.value })}
                          className="h-7 w-40 text-xs"
                        />
                        <Button size="sm" variant="secondary" onClick={() => handleAdjustCredits(u.id)}>
                          Apply
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === "plans" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {plans.map((p, idx) => (
              <Card key={p.code} className="p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{p.name} ({p.code})</h2>
                  <Button size="sm" onClick={() => handleSavePlan(p)}>Save Plan</Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Price (INR)</Label>
                    <Input
                      type="number"
                      value={p.price_inr}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, price_inr: Number(e.target.value) || 0 };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div>
                    <Label>Monthly Credits</Label>
                    <Input
                      type="number"
                      value={p.monthly_credits}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, monthly_credits: Number(e.target.value) || 0 };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div>
                    <Label>Max Duration (sec)</Label>
                    <Input
                      type="number"
                      value={p.max_duration_seconds}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, max_duration_seconds: Number(e.target.value) || 60 };
                        setPlans(next);
                      }}
                    />
                  </div>
                  <div>
                    <Label>Max Resolution</Label>
                    <Input
                      value={p.max_resolution}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = { ...p, max_resolution: e.target.value };
                        setPlans(next);
                      }}
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={p.allow_4k}
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = { ...p, allow_4k: e.target.checked };
                      setPlans(next);
                    }}
                  />
                  <span>Allow 4K Exports</span>
                </label>
              </Card>
            ))}
          </div>
        )}

        {tab === "jobs" && (
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">Transcription and rendering jobs</caption>
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Progress</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Attempts</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Error</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="px-4 py-2.5 capitalize font-medium">{j.job_type}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={j.status} /></td>
                    <td className="px-4 py-2.5 font-mono">{j.progress}%</td>
                    <td className="px-4 py-2.5 font-mono">{j.attempts}</td>
                    <td className="px-4 py-2.5 text-red-500 max-w-xs truncate">{j.error_message || "—"}</td>
                    <td className="px-4 py-2.5 text-[var(--muted)]">{formatDate(j.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {tab === "logs" && (
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">System and admin audit logs</caption>
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Level</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Action</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Details</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5"><StatusBadge status={l.level} /></td>
                    <td className="px-4 py-2.5 font-mono">{l.action}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] max-w-md truncate">
                      {JSON.stringify(l.details)}
                    </td>
                    <td className="px-4 py-2.5 text-[var(--muted)]">{formatDate(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
