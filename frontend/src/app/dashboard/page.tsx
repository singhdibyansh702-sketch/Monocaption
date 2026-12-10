"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Copy,
  Download,
  Edit3,
  Film,
  FolderOpen,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { Button, Card, Input, StatusBadge } from "@/components/ui/primitives";
import { apiFetch, resolveApiUrl } from "@/lib/api";
import type { ExportItem, ProjectSummary } from "@/lib/types";
import { formatDate, formatDuration } from "@/lib/utils";

interface DashboardSummary {
  total_projects: number;
  total_exports: number;
  available_credits: number;
  used_credits: number;
  plan_code: string;
  plan_name: string;
  max_duration_seconds: number;
  max_resolution: string;
  active_jobs: Array<{
    id: string;
    project_id: string;
    job_type: string;
    status: string;
    progress: number;
  }>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [exportsList, setExportsList] = useState<ExportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, projRes, expRes] = await Promise.all([
        apiFetch<DashboardSummary>("/api/projects/dashboard/summary"),
        apiFetch<ProjectSummary[]>("/api/projects"),
        apiFetch<ExportItem[]>("/api/exports"),
      ]);
      setSummary(sumRes);
      setProjects(projRes);
      setExportsList(expRes.slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  // Poll while jobs are active
  useEffect(() => {
    if (!summary || summary.active_jobs.length === 0) return;
    const id = setInterval(loadAll, 2500);
    return () => clearInterval(id);
  }, [summary, loadAll]);

  async function handleRename(projectId: string) {
    if (!renameValue.trim()) return;
    await apiFetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    setRenamingId(null);
    loadAll();
  }

  async function handleDuplicate(projectId: string) {
    const clone = await apiFetch<ProjectSummary>(`/api/projects/${projectId}/duplicate`, {
      method: "POST",
    });
    setProjects((prev) => [clone, ...prev]);
    loadAll();
  }

  async function handleDelete(projectId: string, name: string) {
    if (!window.confirm(`Delete project "${name}" and its uploaded media?`)) return;
    await apiFetch(`/api/projects/${projectId}`, { method: "DELETE" });
    loadAll();
  }

  return (
    <AppShell title="Dashboard">
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Welcome back{user?.full_name ? `, ${user.full_name}` : ""}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Upload a video to generate English, Hindi, or Hinglish captions.
            </p>
          </div>
          <Link href="/projects/new">
            <Button>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Project</span>
            </Button>
          </Link>
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-red-600/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Total Projects</div>
            <div className="mt-1 text-2xl font-semibold">{summary?.total_projects ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Completed Exports</div>
            <div className="mt-1 text-2xl font-semibold">{summary?.total_exports ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Available Credits</div>
            <div className="mt-1 text-2xl font-semibold">{summary?.available_credits ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Subscription</div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-2xl font-semibold">{summary?.plan_name ?? "Free"}</span>
              <Link href="/billing" className="text-xs text-[var(--muted)] underline hover:text-[var(--text)]">
                Manage
              </Link>
            </div>
          </Card>
        </div>

        {/* Active Processing Jobs */}
        {summary && summary.active_jobs.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-3">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Processing Jobs ({summary.active_jobs.length})</span>
            </div>
            <div className="space-y-2">
              {summary.active_jobs.map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <StatusBadge status={job.status} />
                    <span className="capitalize font-medium">{job.job_type}</span>
                    <Link href={`/projects/${job.project_id}`} className="text-[var(--muted)] underline">
                      Open project
                    </Link>
                  </div>
                  <span className="font-mono">{job.progress}%</span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Recent Projects */}
        <section aria-labelledby="recent-projects-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="recent-projects-heading" className="text-sm font-semibold">
              Projects
            </h2>
            <span className="text-xs text-[var(--muted)]">{projects.length} total</span>
          </div>

          {loading ? (
            <Card className="p-8 text-center text-xs text-[var(--muted)]">Loading projects...</Card>
          ) : projects.length === 0 ? (
            <Card className="p-10 text-center space-y-3">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel)]">
                <Film className="h-5 w-5 text-[var(--muted)]" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold">No caption projects yet</h3>
              <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
                Upload your first MP4 or MOV clip to generate word-level captions in English, Hindi, or Hinglish.
              </p>
              <Link href="/projects/new" className="inline-block pt-1">
                <Button size="sm">Create First Project</Button>
              </Link>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <Card key={p.id} className="overflow-hidden flex flex-col">
                  <Link
                    href={`/projects/${p.id}`}
                    className="relative block aspect-video bg-[#111111] border-b border-[var(--border)] overflow-hidden"
                  >
                    {p.thumbnail_url ? (
                      <img
                        src={resolveApiUrl(p.thumbnail_url)}
                        alt={`${p.name} thumbnail`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-xs text-slate-500">
                        No video uploaded
                      </div>
                    )}
                    {p.duration_seconds > 0 && (
                      <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] text-white">
                        {formatDuration(p.duration_seconds)}
                      </span>
                    )}
                  </Link>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      {renamingId === p.id ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="h-8 text-xs"
                            aria-label="New project name"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleRename(p.id);
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                          />
                          <Button size="sm" onClick={() => handleRename(p.id)}>
                            Save
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/projects/${p.id}`} className="font-semibold text-sm hover:underline truncate">
                            {p.name}
                          </Link>
                          <StatusBadge status={p.status} />
                        </div>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--muted)]">
                        <span className="capitalize">{p.language_mode}</span>
                        <span>•</span>
                        <span>{p.aspect_ratio}</span>
                        <span>•</span>
                        <span>{formatDate(p.updated_at)}</span>
                      </div>
                      {p.original_filename && (
                        <p className="mt-1 truncate text-[11px] font-mono text-[var(--muted)]">
                          {p.original_filename}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                      <Button size="sm" variant="secondary" onClick={() => router.push(`/projects/${p.id}`)}>
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open</span>
                      </Button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(p.id);
                            setRenameValue(p.name);
                          }}
                          aria-label={`Rename ${p.name}`}
                          className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(p.id)}
                          aria-label={`Duplicate ${p.name}`}
                          className="p-1.5 rounded text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id, p.name)}
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 rounded text-[var(--muted)] hover:text-red-500 hover:bg-[var(--panel)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Recent Exports */}
        {exportsList.length > 0 && (
          <section aria-labelledby="recent-exports-heading" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="recent-exports-heading" className="text-sm font-semibold">
                Recent Exports
              </h2>
              <Link href="/exports" className="text-xs text-[var(--muted)] underline hover:text-[var(--text)]">
                View all exports
              </Link>
            </div>
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="visually-hidden">Recent exports</caption>
                <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">Project</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Format</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Credits</th>
                    <th scope="col" className="px-4 py-2.5 font-medium text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {exportsList.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2.5 font-medium">{e.project_name}</td>
                      <td className="px-4 py-2.5 uppercase font-mono">
                        {e.format} {e.format === "mp4" ? `(${e.resolution})` : ""}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={e.status} />
                      </td>
                      <td className="px-4 py-2.5 font-mono">{e.credits_charged}</td>
                      <td className="px-4 py-2.5 text-right">
                        {e.download_url ? (
                          <a
                            href={resolveApiUrl(e.download_url)}
                            download
                            className="inline-flex items-center gap-1 font-medium underline hover:opacity-80"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Download</span>
                          </a>
                        ) : (
                          <span className="text-[var(--muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </section>
        )}
      </div>
    </AppShell>
  );
}
