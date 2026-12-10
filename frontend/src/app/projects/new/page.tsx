"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, FileVideo, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button, Card, Input, Label, Select } from "@/components/ui/primitives";
import { apiFetch, resolveApiUrl, uploadWithProgress } from "@/lib/api";
import type { AspectRatio, LanguageMode, ProjectSummary } from "@/lib/types";
import { formatBytes, formatDuration } from "@/lib/utils";

const ACCEPTED_EXTENSIONS = [".mp4", ".mov", ".m4v", ".webm"];

export default function NewProjectPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [projectName, setProjectName] = useState("");
  const [languageMode, setLanguageMode] = useState<LanguageMode>("hinglish");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [step, setStep] = useState<"setup" | "uploaded">("setup");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [createdProject, setCreatedProject] = useState<ProjectSummary | null>(null);
  const [uploadedMeta, setUploadedMeta] = useState<{
    original_filename: string;
    duration_seconds: number;
    width: number;
    height: number;
    thumbnail_url?: string | null;
  } | null>(null);
  const [startingTranscribe, setStartingTranscribe] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSelectFile(candidate: File | null) {
    setError(null);
    if (!candidate) return;
    const lower = candidate.name.toLowerCase();
    if (!ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setError("Unsupported video format. Please upload an MP4, MOV, M4V, or WEBM file.");
      return;
    }
    setFile(candidate);
    if (!projectName.trim()) {
      setProjectName(candidate.name.replace(/\.[^.]+$/, ""));
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please select a video file to upload.");
      return;
    }
    setError(null);
    setUploading(true);
    setUploadProgress(0);

    try {
      const proj = await apiFetch<ProjectSummary>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          name: projectName.trim() || file.name,
          language_mode: languageMode,
          aspect_ratio: aspectRatio,
        }),
      });
      setCreatedProject(proj);

      const form = new FormData();
      form.append("file", file);
      const vid = await uploadWithProgress<{
        original_filename: string;
        duration_seconds: number;
        width: number;
        height: number;
        thumbnail_url?: string | null;
      }>(`/api/projects/${proj.id}/upload`, form, setUploadProgress);

      setUploadedMeta(vid);
      setStep("uploaded");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleStartTranscription(openWithoutTranscribe = false) {
    if (!createdProject) return;
    if (openWithoutTranscribe) {
      router.push(`/projects/${createdProject.id}`);
      return;
    }
    setStartingTranscribe(true);
    setError(null);
    try {
      await apiFetch(`/api/projects/${createdProject.id}/transcribe`, {
        method: "POST",
        body: JSON.stringify({ language_mode: languageMode }),
      });
      router.push(`/projects/${createdProject.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start transcription");
      setStartingTranscribe(false);
    }
  }

  return (
    <AppShell title="New Project & Video Upload">
      <div className="mx-auto max-w-2xl space-y-6">
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-red-600/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {step === "setup" ? (
          <Card className="p-6">
            <h2 className="text-base font-semibold">1. Upload source video</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Supports MP4 and MOV. Duration and resolution limits depend on your current plan.
            </p>

            <form onSubmit={handleUpload} className="mt-5 space-y-5">
              {/* Drag and drop zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0] || null;
                  handleSelectFile(dropped);
                }}
                className={`rounded-lg border border-dashed p-8 text-center transition-colors ${
                  dragActive
                    ? "border-[var(--text)] bg-[var(--panel)]"
                    : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mp4,.mov,.m4v,.webm,video/mp4,video/quicktime"
                  className="visually-hidden"
                  id="video-file-input"
                  onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                />
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--card)] mb-3">
                  {file ? (
                    <FileVideo className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Upload className="h-5 w-5 text-[var(--muted)]" aria-hidden="true" />
                  )}
                </div>

                {file ? (
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{file.name}</p>
                    <p className="text-xs font-mono text-[var(--muted)]">{formatBytes(file.size)}</p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs underline text-[var(--muted)] hover:text-[var(--text)] cursor-pointer mt-1"
                    >
                      Replace video
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Drag and drop your video here</p>
                    <p className="text-xs text-[var(--muted)]">MP4, MOV, M4V, WEBM</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Choose File
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="proj-name">Project name</Label>
                  <Input
                    id="proj-name"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Founder Hook Reel #12"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="proj-lang">Spoken language mode</Label>
                  <Select
                    id="proj-lang"
                    value={languageMode}
                    onChange={(e) => setLanguageMode(e.target.value as LanguageMode)}
                  >
                    <option value="hinglish">Hinglish (Roman + English)</option>
                    <option value="hindi">Hindi (Devanagari)</option>
                    <option value="english">English</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="proj-ratio">Target aspect ratio</Label>
                  <Select
                    id="proj-ratio"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  >
                    <option value="9:16">9:16 (Reels / Shorts)</option>
                    <option value="16:9">16:9 (YouTube / Landscape)</option>
                    <option value="1:1">1:1 (Square)</option>
                    <option value="4:5">4:5 (Feed Portrait)</option>
                  </Select>
                </div>
              </div>

              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--muted)]">Uploading &amp; probing metadata...</span>
                    <span className="font-mono">{uploadProgress}%</span>
                  </div>
                  <progress value={uploadProgress} max={100} className="w-full h-2" />
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button type="submit" disabled={uploading || !file}>
                  {uploading ? "Uploading..." : "Upload Video & Continue"}
                </Button>
              </div>
            </form>
          </Card>
        ) : (
          <Card className="p-6 space-y-5">
            <div className="flex items-start gap-2.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-[var(--text)]">
                  Video uploaded &amp; verified
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Confirm your transcription language mode. We preserve your spoken language without translating.
                </p>
              </div>
            </div>

            {uploadedMeta && (
              <div className="flex flex-col sm:flex-row gap-4 rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
                {uploadedMeta.thumbnail_url && (
                  <img
                    src={resolveApiUrl(uploadedMeta.thumbnail_url)}
                    alt="Video thumbnail"
                    className="h-24 w-40 rounded object-cover border border-[var(--border)] bg-black"
                  />
                )}
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-sm">{createdProject?.name}</div>
                  <div className="font-mono text-[var(--muted)]">{uploadedMeta.original_filename}</div>
                  <div className="text-[var(--muted)]">
                    Duration: {formatDuration(uploadedMeta.duration_seconds)} • {uploadedMeta.width}×{uploadedMeta.height}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Select transcription mode (Free — no export credit charged)</Label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { id: "english" as LanguageMode, title: "English", desc: "Accurate English punctuation & phrase breaks." },
                  { id: "hindi" as LanguageMode, title: "Hindi", desc: "Native Devanagari script (हिंदी)." },
                  { id: "hinglish" as LanguageMode, title: "Hinglish", desc: "Roman Hindi mixed naturally with English." },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLanguageMode(opt.id)}
                    className={`rounded-md border p-3 text-left transition-colors cursor-pointer ${
                      languageMode === opt.id
                        ? "border-[var(--text)] bg-[var(--panel)]"
                        : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface)]"
                    }`}
                  >
                    <div className="text-sm font-semibold">{opt.title}</div>
                    <div className="mt-1 text-[11px] text-[var(--muted)]">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
              <Button
                variant="outline"
                onClick={() => handleStartTranscription(true)}
                disabled={startingTranscribe}
              >
                Open Editor Manually
              </Button>
              <Button
                onClick={() => handleStartTranscription(false)}
                disabled={startingTranscribe}
              >
                {startingTranscribe ? "Queueing Transcription..." : "Generate AI Captions"}
              </Button>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
