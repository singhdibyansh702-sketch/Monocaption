"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, X } from "lucide-react";
import { apiFetch, resolveApiUrl } from "@/lib/api";
import type { AspectRatio, ExportItem } from "@/lib/types";
import { Button, Label, Select } from "@/components/ui/primitives";

export function ExportDialog({
  open,
  onClose,
  projectId,
  aspectRatio,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  aspectRatio: AspectRatio;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<"mp4" | "srt" | "vtt">("mp4");
  const [resolution, setResolution] = useState<"720p" | "1080p" | "4k">("720p");
  const [creditsQuote, setCreditsQuote] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [exportId, setExportId] = useState<string | null>(null);
  const [jobState, setJobState] = useState<{ status: string; progress: number; error_message?: string | null } | null>(null);
  const [completedExport, setCompletedExport] = useState<ExportItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      setError(null);
      setJobId(null);
      setExportId(null);
      setJobState(null);
      setCompletedExport(null);
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    apiFetch<{ credits_needed: number }>(
      `/api/projects/${projectId}/export-quote?format=${format}&resolution=${resolution}`,
    )
      .then((q) => setCreditsQuote(q.credits_needed))
      .catch(() => {});
  }, [open, projectId, format, resolution]);

  useEffect(() => {
    if (!jobId) return;
    const id = setInterval(async () => {
      try {
        const j = await apiFetch<{ status: string; progress: number; error_message?: string | null }>(
          `/api/jobs/${jobId}`,
        );
        setJobState(j);
        if (j.status === "completed") {
          clearInterval(id);
          const all = await apiFetch<ExportItem[]>("/api/exports");
          const match = all.find((x) => x.id === exportId);
          if (match) setCompletedExport(match);
        } else if (j.status === "failed" || j.status === "cancelled") {
          clearInterval(id);
          setError(j.error_message || "Export failed. No credits were deducted.");
        }
      } catch {
        // ignore transient poll error
      }
    }, 1200);
    return () => clearInterval(id);
  }, [jobId, exportId]);

  async function handleStartExport() {
    setSubmitting(true);
    setError(null);
    setCompletedExport(null);
    try {
      const res = await apiFetch<{ export_id: string; job_id: string; status: string }>(
        `/api/projects/${projectId}/exports`,
        {
          method: "POST",
          body: JSON.stringify({
            format,
            resolution,
            aspect_ratio: aspectRatio,
          }),
        },
      );
      setExportId(res.export_id);
      setJobId(res.job_id);
      setJobState({ status: res.status, progress: 5 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not queue export");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="export-dialog-title"
      className="m-auto w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--card)] p-0 text-[var(--text)] backdrop:bg-black/60"
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
        <h2 id="export-dialog-title" className="text-sm font-semibold">
          Export Captions
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close export modal"
          className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-5 space-y-4 text-xs">
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-red-600/30 bg-red-500/10 p-3 text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <Label htmlFor="exp-fmt">Format</Label>
          <Select
            id="exp-fmt"
            value={format}
            onChange={(e) => setFormat(e.target.value as "mp4" | "srt" | "vtt")}
            disabled={Boolean(jobId && jobState?.status === "processing")}
          >
            <option value="mp4">MP4 Video (Burned-in Captions • {aspectRatio})</option>
            <option value="srt">SRT Subtitle File (Free)</option>
            <option value="vtt">WebVTT Subtitle File (Free)</option>
          </Select>
        </div>

        {format === "mp4" && (
          <div>
            <Label htmlFor="exp-res">Resolution</Label>
            <Select
              id="exp-res"
              value={resolution}
              onChange={(e) => setResolution(e.target.value as "720p" | "1080p" | "4k")}
              disabled={Boolean(jobId && jobState?.status === "processing")}
            >
              <option value="720p">720p HD (Free &amp; Paid plans)</option>
              <option value="1080p">1080p Full HD (Creator+ plans)</option>
              <option value="4k">4K UHD (Pro &amp; Agency plans)</option>
            </Select>
          </div>
        )}

        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 flex items-center justify-between">
          <span className="text-[var(--muted)]">Estimated credit charge</span>
          <span className="font-semibold">
            {creditsQuote === 0 ? "Free (0 credits)" : `${creditsQuote} credit${creditsQuote > 1 ? "s" : ""}`}
          </span>
        </div>

        {jobState && jobState.status !== "completed" && jobState.status !== "failed" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[var(--muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span className="capitalize">{jobState.status}...</span>
              </span>
              <span className="font-mono">{jobState.progress}%</span>
            </div>
            <progress value={jobState.progress} max={100} className="w-full h-2" />
          </div>
        )}

        {completedExport && completedExport.download_url && (
          <div className="rounded-md border border-emerald-600/30 bg-emerald-500/10 p-3 space-y-2">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Export ready for download</span>
            </div>
            <a
              href={resolveApiUrl(completedExport.download_url)}
              download
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary-bg)] px-3 py-2 text-xs font-medium text-[var(--primary-fg)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download {completedExport.format.toUpperCase()}</span>
            </a>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
        <Button
          size="sm"
          onClick={handleStartExport}
          disabled={submitting || (jobState?.status === "processing" || jobState?.status === "queued")}
        >
          {submitting ? "Queueing..." : "Start Export"}
        </Button>
      </div>
    </dialog>
  );
}
