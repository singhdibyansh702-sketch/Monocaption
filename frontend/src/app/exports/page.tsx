"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { apiFetch, resolveApiUrl } from "@/lib/api";
import type { ExportItem } from "@/lib/types";
import { formatBytes, formatDate, formatDuration } from "@/lib/utils";

export default function ExportsPage() {
  const [items, setItems] = useState<ExportItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadExports = useCallback(async () => {
    try {
      const res = await apiFetch<ExportItem[]>("/api/exports");
      setItems(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExports();
  }, [loadExports]);

  useEffect(() => {
    const hasPending = items.some((e) => e.status === "queued" || e.status === "processing");
    if (!hasPending) return;
    const id = setInterval(loadExports, 2000);
    return () => clearInterval(id);
  }, [items, loadExports]);

  async function handleRetry(exportId: string) {
    await apiFetch(`/api/exports/${exportId}/retry`, { method: "POST" });
    loadExports();
  }

  return (
    <AppShell title="Export History">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-xs text-[var(--muted)]">
            MP4 renders and SRT/VTT subtitle files. Failed exports never deduct credits.
          </p>
          <Button variant="outline" size="sm" onClick={loadExports}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-xs text-[var(--muted)]">Loading export history...</Card>
        ) : items.length === 0 ? (
          <Card className="p-10 text-center text-xs text-[var(--muted)]">
            No exports yet. Open any project in the editor and click Export.
          </Card>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">Export history</caption>
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Project</th>
                  <th scope="col" className="px-4 py-3 font-medium">Format</th>
                  <th scope="col" className="px-4 py-3 font-medium">Aspect</th>
                  <th scope="col" className="px-4 py-3 font-medium">Size</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Credits</th>
                  <th scope="col" className="px-4 py-3 font-medium">Created</th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {items.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/projects/${e.project_id}`} className="hover:underline">
                        {e.project_name}
                      </Link>
                      {e.error_message && (
                        <p className="text-[11px] text-red-500 mt-0.5 max-w-xs truncate">{e.error_message}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 uppercase font-mono">
                      {e.format} {e.format === "mp4" ? `• ${e.resolution}` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono">{e.aspect_ratio}</td>
                    <td className="px-4 py-3 font-mono">
                      {e.file_size_bytes > 0 ? formatBytes(e.file_size_bytes) : formatDuration(e.duration_seconds)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={e.status} />
                        {(e.status === "processing" || e.status === "queued") && (
                          <span className="font-mono text-[11px]">{e.progress}%</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">{e.credits_charged}</td>
                    <td className="px-4 py-3 text-[var(--muted)]">{formatDate(e.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      {e.status === "completed" && e.download_url ? (
                        <a
                          href={resolveApiUrl(e.download_url)}
                          download
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 font-medium hover:opacity-80"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download</span>
                        </a>
                      ) : e.status === "failed" ? (
                        <Button size="sm" variant="outline" onClick={() => handleRetry(e.id)}>
                          Retry
                        </Button>
                      ) : (
                        <span className="text-[var(--muted)]">—</span>
                      )}
                    </td>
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
