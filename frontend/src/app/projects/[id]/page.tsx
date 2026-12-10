"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  Download,
  Loader2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Undo2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CaptionOverlay, getAspectClass } from "@/components/CaptionPreviewRenderer";
import { ExportDialog } from "@/components/editor/ExportDialog";
import { InspectorPanel } from "@/components/editor/InspectorPanel";
import { TranscriptPanel } from "@/components/editor/TranscriptPanel";
import { Button, Select, StatusBadge } from "@/components/ui/primitives";
import { apiFetch, resolveApiUrl } from "@/lib/api";
import type {
  AspectRatio,
  CaptionStyleConfig,
  CaptionTemplateItem,
  LanguageMode,
  ProjectDetail,
  SegmentItem,
  SegmentationConfig,
} from "@/lib/types";
import { formatMs } from "@/lib/utils";

const DEFAULT_STYLE: CaptionStyleConfig = {
  typography: {
    font_family: "Inter",
    font_size: 44,
    font_weight: 700,
    italic: false,
    uppercase: false,
    letter_spacing: 0,
    line_height: 1.25,
    text_align: "center",
    max_width_pct: 86,
  },
  colors: {
    text_color: "#FFFFFF",
    highlight_color: "#FACC15",
    background_enabled: false,
    background_color: "#0A0A0A",
    background_opacity: 0.72,
    background_radius: 10,
    background_padding_x: 16,
    background_padding_y: 8,
    outline_enabled: true,
    outline_color: "#000000",
    outline_width: 3,
    shadow_enabled: true,
    shadow_color: "#000000",
    shadow_blur: 6,
  },
  position: { preset: "bottom", offset_y_pct: 82, safe_zone_guides: true },
  animation: {
    style: "karaoke_highlight",
    word_highlight_enabled: true,
    active_word_scale: 1.1,
    duration_ms: 180,
  },
};

function CaptionEditorInner() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [segments, setSegments] = useState<SegmentItem[]>([]);
  const [styleConfig, setStyleConfig] = useState<CaptionStyleConfig>(DEFAULT_STYLE);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [languageMode, setLanguageMode] = useState<LanguageMode>("hinglish");

  const [templates, setTemplates] = useState<CaptionTemplateItem[]>([]);
  const [userTemplates, setUserTemplates] = useState<CaptionTemplateItem[]>([]);

  // Undo / Redo history for segments + style
  const [history, setHistory] = useState<Array<{ segments: SegmentItem[]; style: CaptionStyleConfig }>>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [loading, setLoading] = useState(true);
  const [savingState, setSavingState] = useState<"saved" | "saving" | "dirty">("saved");
  const [resegmenting, setResegmenting] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Playback state
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(10000);
  const [playbackRate, setPlaybackRate] = useState(1);

  const loadProject = useCallback(async () => {
    try {
      const [projRes, tplRes] = await Promise.all([
        apiFetch<ProjectDetail>(`/api/projects/${projectId}`),
        apiFetch<{ system_templates: CaptionTemplateItem[]; user_templates: CaptionTemplateItem[] }>("/api/templates"),
      ]);
      setProject(projRes);
      setSegments(projRes.segments || []);
      const loadedStyle =
        projRes.style_config && projRes.style_config.typography
          ? projRes.style_config
          : DEFAULT_STYLE;
      setStyleConfig(loadedStyle);
      setAspectRatio(projRes.aspect_ratio || "9:16");
      setLanguageMode(projRes.language_mode || "hinglish");
      if (projRes.duration_seconds > 0) {
        setDurationMs(Math.round(projRes.duration_seconds * 1000));
      }
      setTemplates(tplRes.system_templates);
      setUserTemplates(tplRes.user_templates);
      setHistory([{ segments: projRes.segments || [], style: loadedStyle }]);
      setHistoryIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load project");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadProject();
    }, 0);
    return () => clearTimeout(id);
  }, [loadProject]);

  // Poll active transcription job if running
  const activeTranscriptJob = useMemo(
    () =>
      project?.active_jobs.find(
        (j) => j.job_type === "transcription" && (j.status === "queued" || j.status === "processing"),
      ) || null,
    [project],
  );

  useEffect(() => {
    if (!activeTranscriptJob) return;
    const id = setInterval(async () => {
      try {
        const j = await apiFetch<{ status: string; error_message?: string }>(`/api/jobs/${activeTranscriptJob.id}`);
        if (j.status === "completed") {
          clearInterval(id);
          setTranscribing(false);
          await loadProject();
        } else if (j.status === "failed") {
          clearInterval(id);
          setTranscribing(false);
          setError(j.error_message || "Transcription failed");
          await loadProject();
        }
      } catch {
        // ignore transient poll
      }
    }, 1500);
    return () => clearInterval(id);
  }, [activeTranscriptJob, loadProject]);

  // Smooth rAF playback sync while video plays
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    const tick = () => {
      if (videoRef.current) {
        setCurrentMs(Math.round(videoRef.current.currentTime * 1000));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const pushSnapshot = useCallback(
    (nextSegs: SegmentItem[], nextStyle: CaptionStyleConfig) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced.slice(-29), { segments: nextSegs, style: nextStyle }];
      });
      setHistoryIndex((i) => Math.min(29, i + 1));
      setSavingState("dirty");
    },
    [historyIndex],
  );

  const saveAll = useCallback(async () => {
    if (!project) return;
    setSavingState("saving");
    try {
      await Promise.all([
        apiFetch(`/api/projects/${project.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            aspect_ratio: aspectRatio,
            language_mode: languageMode,
            active_template_slug: project.active_template_slug,
            style_config: styleConfig,
          }),
        }),
        apiFetch(`/api/projects/${project.id}/transcript`, {
          method: "PUT",
          body: JSON.stringify({ segments }),
        }),
      ]);
      setSavingState("saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      setSavingState("dirty");
    }
  }, [project, aspectRatio, languageMode, styleConfig, segments]);

  // Debounced autosave (skip while an async transcription job is running to prevent overwriting new segments)
  useEffect(() => {
    if (savingState !== "dirty" || activeTranscriptJob || transcribing) return;
    const t = setTimeout(() => {
      saveAll();
    }, 1200);
    return () => clearTimeout(t);
  }, [savingState, saveAll, activeTranscriptJob, transcribing]);

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const prev = history[historyIndex - 1];
    setSegments(prev.segments);
    setStyleConfig(prev.style);
    setHistoryIndex(historyIndex - 1);
    setSavingState("dirty");
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const next = history[historyIndex + 1];
    setSegments(next.segments);
    setStyleConfig(next.style);
    setHistoryIndex(historyIndex + 1);
    setSavingState("dirty");
  }, [history, historyIndex]);

  const seekTo = useCallback((ms: number) => {
    const clamped = Math.max(0, Math.min(durationMs, ms));
    setCurrentMs(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped / 1000;
    }
  }, [durationMs]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveAll();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        if (!isTyping) {
          e.preventDefault();
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        if (!isTyping) {
          e.preventDefault();
          redo();
        }
      } else if (e.code === "Space" && !isTyping) {
        e.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveAll, undo, redo, togglePlay]);

  async function handleTranscribe() {
    if (!project) return;
    setTranscribing(true);
    setSavingState("saved");
    setError(null);
    try {
      await apiFetch(`/api/projects/${project.id}/transcribe`, {
        method: "POST",
        body: JSON.stringify({ language_mode: languageMode }),
      });
      await loadProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start transcription");
      setTranscribing(false);
    }
  }

  function handleTimelineClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(Math.round(ratio * durationMs));
  }

  const activeSegIndex = segments.findIndex((s) => currentMs >= s.start_ms && currentMs <= s.end_ms);

  function nudgeActiveSegment(deltaMs: number) {
    if (activeSegIndex < 0) return;
    const next = segments.map((s, idx) => {
      if (idx !== activeSegIndex) return s;
      const newStart = Math.max(0, s.start_ms + deltaMs);
      const newEnd = Math.max(newStart + 100, s.end_ms + deltaMs);
      return {
        ...s,
        start_ms: newStart,
        end_ms: newEnd,
        words: s.words.map((w) => ({
          ...w,
          start_ms: Math.max(0, w.start_ms + deltaMs),
          end_ms: Math.max(30, w.end_ms + deltaMs),
        })),
      };
    });
    setSegments(next);
    pushSnapshot(next, styleConfig);
  }

  if (loading) {
    return (
      <AppShell title="Caption Editor" fullWidth>
        <div className="p-8 text-sm text-[var(--muted)]">Loading caption studio...</div>
      </AppShell>
    );
  }

  if (!project) {
    return (
      <AppShell title="Project Not Found">
        <div className="space-y-3">
          <p className="text-sm text-[var(--muted)]">{error || "Project could not be loaded."}</p>
          <Link href="/dashboard">
            <Button size="sm">Back to Dashboard</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={project.name}
      fullWidth
      actions={
        <div className="flex items-center gap-1.5">
          <span className="hidden xl:inline text-[11px] font-mono text-[var(--muted)] mr-1">
            {savingState === "saving" ? "Saving..." : savingState === "dirty" ? "Unsaved" : "Saved"}
          </span>
          <Button variant="outline" size="sm" onClick={undo} disabled={historyIndex <= 0} aria-label="Undo">
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={redo}
            disabled={historyIndex >= history.length - 1}
            aria-label="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button variant="outline" size="sm" onClick={saveAll}>
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Save</span>
          </Button>
          <Button size="sm" onClick={() => setExportOpen(true)} disabled={!project.video}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export</span>
          </Button>
        </div>
      }
    >
      <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
        {/* Editor Sub-toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <StatusBadge status={project.status} />
            {project.transcript && (
              <span className="text-[11px] font-mono text-[var(--muted)]">
                ASR: {project.transcript.provider} ({project.transcript.model_name})
                {project.transcript.is_mock ? " [DEV MOCK]" : ""}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Select
              aria-label="Transcription language mode"
              value={languageMode}
              onChange={(e) => {
                setLanguageMode(e.target.value as LanguageMode);
                setSavingState("dirty");
              }}
              className="h-7 w-40 text-xs"
            >
              <option value="hinglish">Hinglish (Roman)</option>
              <option value="hindi">Hindi (Devanagari)</option>
              <option value="english">English</option>
            </Select>
            <Button
              size="sm"
              variant="secondary"
              onClick={handleTranscribe}
              disabled={!project.video || transcribing || Boolean(activeTranscriptJob)}
            >
              {transcribing || activeTranscriptJob ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Transcribing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{segments.length > 0 ? "Re-transcribe" : "Generate AI Captions"}</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-center justify-between border-b border-red-600/30 bg-red-500/10 px-4 py-2 text-xs text-red-600 dark:text-red-400">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              {error}
            </span>
            <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Main 3-Pane Studio */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Left Panel */}
          <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-[var(--border)] bg-[var(--bg)] min-h-0 overflow-hidden">
            <TranscriptPanel
              segments={segments}
              currentMs={currentMs}
              onSeek={seekTo}
              onUpdateSegments={(next) => {
                setSegments(next);
                pushSnapshot(next, styleConfig);
              }}
              templates={templates}
              userTemplates={userTemplates}
              activeTemplateSlug={project.active_template_slug}
              onApplyTemplate={(tpl) => {
                setStyleConfig(tpl.config);
                setProject((p) => (p ? { ...p, active_template_slug: tpl.slug } : p));
                pushSnapshot(segments, tpl.config);
              }}
              onSavePreset={async (name) => {
                const created = await apiFetch<CaptionTemplateItem>("/api/templates", {
                  method: "POST",
                  body: JSON.stringify({ name, category: "Creator", config: styleConfig }),
                });
                setUserTemplates((prev) => [created, ...prev]);
              }}
              segmentationConfig={project.segmentation_config}
              onResegment={async (cfg: SegmentationConfig) => {
                setResegmenting(true);
                try {
                  const next = await apiFetch<SegmentItem[]>(`/api/projects/${project.id}/resegment`, {
                    method: "POST",
                    body: JSON.stringify(cfg),
                  });
                  setSegments(next);
                  pushSnapshot(next, styleConfig);
                  setSavingState("saved");
                } finally {
                  setResegmenting(false);
                }
              }}
              resegmenting={resegmenting}
            />
          </div>

          {/* Center Video Preview Stage */}
          <div className="lg:col-span-5 xl:col-span-6 bg-[#0A0A0A] flex flex-col justify-between p-4 min-h-0 overflow-hidden">
            {/* Aspect Ratio Switcher */}
            <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
              <div className="flex items-center gap-1">
                {(["9:16", "16:9", "1:1", "4:5"] as AspectRatio[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setAspectRatio(r);
                      setSavingState("dirty");
                    }}
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] cursor-pointer ${
                      aspectRatio === r
                        ? "bg-white text-black border-white"
                        : "bg-[#171717] text-slate-400 border-neutral-800 hover:text-white"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {formatMs(currentMs)} / {formatMs(durationMs)}
              </span>
            </div>

            {/* Video Container */}
            <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
              {project.video?.video_url ? (
                <div
                  className={`relative overflow-hidden rounded border border-neutral-800 bg-black flex items-center justify-center ${getAspectClass(
                    aspectRatio,
                  )}`}
                >
                  <video
                    ref={videoRef}
                    src={resolveApiUrl(project.video.video_url)}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setDurationMs(Math.round(d * 1000));
                    }}
                    onTimeUpdate={(e) => setCurrentMs(Math.round(e.currentTarget.currentTime * 1000))}
                    onEnded={() => setPlaying(false)}
                    onClick={togglePlay}
                    className="h-full w-full object-cover cursor-pointer"
                  />
                  <CaptionOverlay
                    segments={segments}
                    currentMs={currentMs}
                    styleConfig={styleConfig}
                    aspectRatio={aspectRatio}
                  />
                </div>
              ) : (
                <div className="text-center text-xs text-slate-400 space-y-2">
                  <p>No video uploaded for this project yet.</p>
                  <Link href="/projects/new">
                    <Button size="sm" variant="secondary">Upload a Video</Button>
                  </Link>
                </div>
              )}
            </div>

            {/* Playback Controls */}
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-neutral-800 pt-2.5 text-white">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => seekTo(currentMs - 2000)}
                  aria-label="Seek back 2 seconds"
                  className="p-1.5 rounded border border-neutral-800 bg-[#171717] hover:bg-neutral-800 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? "Pause video" : "Play video"}
                  className="flex h-8 w-8 items-center justify-center rounded border border-white bg-white text-black hover:opacity-90 cursor-pointer"
                >
                  {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  onClick={() => seekTo(currentMs + 2000)}
                  aria-label="Seek forward 2 seconds"
                  className="p-1.5 rounded border border-neutral-800 bg-[#171717] hover:bg-neutral-800 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <input
                type="range"
                aria-label="Video playback scrubber"
                min={0}
                max={Math.max(100, durationMs)}
                step={20}
                value={currentMs}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="flex-1 h-1.5 cursor-pointer"
              />

              <select
                aria-label="Playback speed"
                value={playbackRate}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  setPlaybackRate(r);
                  if (videoRef.current) videoRef.current.playbackRate = r;
                }}
                className="h-7 rounded border border-neutral-800 bg-[#171717] px-2 font-mono text-[11px] text-white"
              >
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
              </select>
            </div>
          </div>

          {/* Right Properties Inspector */}
          <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[var(--border)] bg-[var(--bg)] min-h-0 overflow-hidden">
            <InspectorPanel
              styleConfig={styleConfig}
              onChange={(next) => {
                setStyleConfig(next);
                pushSnapshot(segments, next);
              }}
            />
          </div>
        </div>

        {/* Bottom Caption Timeline */}
        <div className="h-28 shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wider text-[var(--muted)]">
              Caption Timeline ({segments.length} segments)
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--muted)]">Nudge active segment:</span>
              <button
                type="button"
                disabled={activeSegIndex < 0}
                onClick={() => nudgeActiveSegment(-100)}
                className="rounded border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono disabled:opacity-40 cursor-pointer"
              >
                -100ms
              </button>
              <button
                type="button"
                disabled={activeSegIndex < 0}
                onClick={() => nudgeActiveSegment(100)}
                className="rounded border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono disabled:opacity-40 cursor-pointer"
              >
                +100ms
              </button>
            </div>
          </div>

          <div
            ref={timelineRef}
            onClick={handleTimelineClick}
            className="relative h-12 w-full rounded border border-[var(--border)] bg-[var(--bg)] overflow-hidden cursor-pointer select-none"
          >
            {/* Segment Blocks */}
            {segments.map((seg, idx) => {
              const leftPct = (seg.start_ms / Math.max(1, durationMs)) * 100;
              const widthPct = Math.max(1.2, ((seg.end_ms - seg.start_ms) / Math.max(1, durationMs)) * 100);
              const isCur = idx === activeSegIndex;
              return (
                <div
                  key={seg.id || idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    seekTo(seg.start_ms + 20);
                  }}
                  title={`${formatMs(seg.start_ms)} - ${formatMs(seg.end_ms)}: ${seg.text}`}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-2 bottom-2 rounded-sm border px-1.5 flex items-center text-[10px] truncate transition-colors ${
                    isCur
                      ? "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)] font-medium"
                      : "bg-[var(--panel)] text-[var(--text)] border-[var(--border)] hover:border-[var(--accent-slate)]"
                  }`}
                >
                  {seg.text}
                </div>
              );
            })}

            {/* Playhead */}
            <div
              style={{ left: `${(currentMs / Math.max(1, durationMs)) * 100}%` }}
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-red-500 z-10"
            />
          </div>
        </div>
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        projectId={project.id}
        aspectRatio={aspectRatio}
      />
    </AppShell>
  );
}

export default function CaptionEditorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-sm text-[var(--muted)]">Loading caption studio...</div>}>
      <CaptionEditorInner />
    </Suspense>
  );
}
