"use client";

import React, { useState } from "react";
import { Merge, Plus, Replace, Scissors, Search, Sparkles, Trash2 } from "lucide-react";
import type {
  CaptionTemplateItem,
  SegmentItem,
  SegmentationConfig,
} from "@/lib/types";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { formatMs } from "@/lib/utils";

type LeftTab = "transcript" | "templates" | "segmentation";

export function TranscriptPanel({
  segments,
  currentMs,
  onSeek,
  onUpdateSegments,
  templates,
  userTemplates,
  activeTemplateSlug,
  onApplyTemplate,
  onSavePreset,
  segmentationConfig,
  onResegment,
  resegmenting,
}: {
  segments: SegmentItem[];
  currentMs: number;
  onSeek: (ms: number) => void;
  onUpdateSegments: (next: SegmentItem[]) => void;
  templates: CaptionTemplateItem[];
  userTemplates: CaptionTemplateItem[];
  activeTemplateSlug?: string | null;
  onApplyTemplate: (tpl: CaptionTemplateItem) => void;
  onSavePreset: (name: string) => Promise<void>;
  segmentationConfig: SegmentationConfig;
  onResegment: (cfg: SegmentationConfig) => Promise<void>;
  resegmenting: boolean;
}) {
  const [tab, setTab] = useState<LeftTab>("transcript");
  const [searchTerm, setSearchTerm] = useState("");
  const [replaceTerm, setReplaceTerm] = useState("");
  const [presetName, setPresetName] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [segCfg, setSegCfg] = useState<SegmentationConfig>(segmentationConfig);
  const [editingWordKey, setEditingWordKey] = useState<string | null>(null);

  function handleWordTextChange(segIdx: number, wordIdx: number, newText: string) {
    const next = segments.map((s, si) => {
      if (si !== segIdx) return s;
      const updatedWords = s.words.map((w, wi) =>
        wi === wordIdx ? { ...w, text: newText } : w,
      );
      return {
        ...s,
        words: updatedWords,
        text: updatedWords.map((w) => w.text).join(" ").trim(),
      };
    });
    onUpdateSegments(next);
  }

  function handleSegmentTextChange(segIdx: number, newText: string) {
    const next = segments.map((s, si) => {
      if (si !== segIdx) return s;
      const tokens = newText.split(/\s+/).filter(Boolean);
      const oldWords = s.words;
      // Preserve existing timestamps by index as much as possible when text is edited
      const updatedWords = tokens.map((tok, idx) => {
        if (idx < oldWords.length) {
          return { ...oldWords[idx], word_index: idx, text: tok };
        }
        const span = Math.max(80, s.end_ms - s.start_ms);
        const step = Math.max(40, Math.floor(span / Math.max(1, tokens.length)));
        return {
          word_index: idx,
          text: tok,
          start_ms: s.start_ms + idx * step,
          end_ms: Math.min(s.end_ms, s.start_ms + (idx + 1) * step),
        };
      });
      return { ...s, text: newText, words: updatedWords };
    });
    onUpdateSegments(next);
  }

  function handleSplitSegment(segIdx: number) {
    const s = segments[segIdx];
    if (!s || s.words.length < 2) return;
    const mid = Math.ceil(s.words.length / 2);
    const leftWords = s.words.slice(0, mid).map((w, i) => ({ ...w, word_index: i }));
    const rightWords = s.words.slice(mid).map((w, i) => ({ ...w, word_index: i }));
    const splitMs = leftWords[leftWords.length - 1].end_ms;
    const leftSeg: SegmentItem = {
      segment_index: segIdx,
      text: leftWords.map((w) => w.text).join(" "),
      start_ms: s.start_ms,
      end_ms: Math.max(s.start_ms + 80, splitMs),
      words: leftWords,
    };
    const rightSeg: SegmentItem = {
      segment_index: segIdx + 1,
      text: rightWords.map((w) => w.text).join(" "),
      start_ms: rightWords[0].start_ms,
      end_ms: Math.max(rightWords[0].start_ms + 80, s.end_ms),
      words: rightWords,
    };
    const next = [...segments.slice(0, segIdx), leftSeg, rightSeg, ...segments.slice(segIdx + 1)].map(
      (item, idx) => ({ ...item, segment_index: idx }),
    );
    onUpdateSegments(next);
  }

  function handleMergeNext(segIdx: number) {
    if (segIdx >= segments.length - 1) return;
    const a = segments[segIdx];
    const b = segments[segIdx + 1];
    const mergedWords = [...a.words, ...b.words].map((w, i) => ({ ...w, word_index: i }));
    const merged: SegmentItem = {
      segment_index: segIdx,
      text: `${a.text} ${b.text}`.trim(),
      start_ms: Math.min(a.start_ms, b.start_ms),
      end_ms: Math.max(a.end_ms, b.end_ms),
      words: mergedWords,
    };
    const next = [...segments.slice(0, segIdx), merged, ...segments.slice(segIdx + 2)].map(
      (item, idx) => ({ ...item, segment_index: idx }),
    );
    onUpdateSegments(next);
  }

  function handleDeleteSegment(segIdx: number) {
    const next = segments
      .filter((_, i) => i !== segIdx)
      .map((item, idx) => ({ ...item, segment_index: idx }));
    onUpdateSegments(next);
  }

  function handleAddSegment() {
    const lastEnd = segments.length > 0 ? segments[segments.length - 1].end_ms + 50 : 0;
    const newSeg: SegmentItem = {
      segment_index: segments.length,
      text: "New caption line",
      start_ms: lastEnd,
      end_ms: lastEnd + 1500,
      words: [
        { word_index: 0, text: "New", start_ms: lastEnd, end_ms: lastEnd + 450 },
        { word_index: 1, text: "caption", start_ms: lastEnd + 460, end_ms: lastEnd + 950 },
        { word_index: 2, text: "line", start_ms: lastEnd + 960, end_ms: lastEnd + 1500 },
      ],
    };
    onUpdateSegments([...segments, newSeg]);
  }

  function handleReplaceAll() {
    if (!searchTerm) return;
    const next = segments.map((s) => {
      const updatedWords = s.words.map((w) => ({
        ...w,
        text: w.text.replaceAll(searchTerm, replaceTerm),
      }));
      return {
        ...s,
        words: updatedWords,
        text: s.text.replaceAll(searchTerm, replaceTerm),
      };
    });
    onUpdateSegments(next);
  }

  const allTemplates = [...userTemplates, ...templates];
  const filteredTemplates =
    categoryFilter === "All"
      ? allTemplates
      : allTemplates.filter((t) => t.category === categoryFilter);

  return (
    <div className="flex h-full flex-col">
      {/* Left Panel Tabs */}
      <div className="grid grid-cols-3 border-b border-[var(--border)] bg-[var(--surface)] text-xs">
        {(
          [
            { id: "transcript", label: "Transcript" },
            { id: "templates", label: "Templates" },
            { id: "segmentation", label: "Settings" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-2.5 font-medium border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? "border-[var(--text)] text-[var(--text)] bg-[var(--bg)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "transcript" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Search & Replace */}
          <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2 top-2.5 text-[var(--muted)]" aria-hidden="true" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Find word..."
                  className="h-8 pl-7 text-xs"
                  aria-label="Find word in transcript"
                />
              </div>
              <Input
                value={replaceTerm}
                onChange={(e) => setReplaceTerm(e.target.value)}
                placeholder="Replace with..."
                className="h-8 text-xs"
                aria-label="Replace with text"
              />
            </div>
            <div className="flex items-center justify-between">
              <Button size="sm" variant="secondary" onClick={handleReplaceAll} disabled={!searchTerm}>
                <Replace className="h-3 w-3" aria-hidden="true" />
                <span>Replace All</span>
              </Button>
              <Button size="sm" variant="outline" onClick={handleAddSegment}>
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Add Segment</span>
              </Button>
            </div>
          </div>

          {segments.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted)]">
              No caption segments yet. Run AI transcription or click &ldquo;Add Segment&rdquo;.
            </div>
          ) : (
            <div className="space-y-2.5">
              {segments.map((seg, sIdx) => {
                const isActive = currentMs >= seg.start_ms && currentMs <= seg.end_ms;
                const matchesSearch =
                  searchTerm && seg.text.toLowerCase().includes(searchTerm.toLowerCase());

                return (
                  <div
                    key={seg.id || sIdx}
                    className={`rounded-md border p-2.5 space-y-2 transition-colors ${
                      isActive
                        ? "border-[var(--accent-slate)] bg-[var(--panel)]"
                        : matchesSearch
                        ? "border-amber-500/60 bg-[var(--surface)]"
                        : "border-[var(--border)] bg-[var(--card)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onSeek(seg.start_ms + 20)}
                        className="font-mono text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {formatMs(seg.start_ms)} → {formatMs(seg.end_ms)}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleSplitSegment(sIdx)}
                          title="Split segment"
                          aria-label="Split segment"
                          disabled={seg.words.length < 2}
                          className="p-1 rounded text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer"
                        >
                          <Scissors className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMergeNext(sIdx)}
                          title="Merge with next"
                          aria-label="Merge with next segment"
                          disabled={sIdx >= segments.length - 1}
                          className="p-1 rounded text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer"
                        >
                          <Merge className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSegment(sIdx)}
                          title="Delete segment"
                          aria-label="Delete segment"
                          className="p-1 rounded text-[var(--muted)] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Full sentence editor */}
                    <Input
                      value={seg.text}
                      onChange={(e) => handleSegmentTextChange(sIdx, e.target.value)}
                      aria-label={`Segment ${sIdx + 1} text`}
                      className="h-8 text-xs font-medium"
                    />

                    {/* Word-level chips (click to seek, double-click or edit inline) */}
                    <div className="flex flex-wrap gap-1">
                      {seg.words.map((w, wIdx) => {
                        const wKey = `${sIdx}:${wIdx}`;
                        const wordActive = currentMs >= w.start_ms && currentMs <= w.end_ms;
                        if (editingWordKey === wKey) {
                          return (
                            <input
                              key={wKey}
                              autoFocus
                              value={w.text}
                              onChange={(e) => handleWordTextChange(sIdx, wIdx, e.target.value)}
                              onBlur={() => setEditingWordKey(null)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "Escape") setEditingWordKey(null);
                              }}
                              className="w-20 rounded border border-[var(--text)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px]"
                            />
                          );
                        }
                        return (
                          <button
                            key={wKey}
                            type="button"
                            onClick={() => onSeek(w.start_ms + 10)}
                            onDoubleClick={() => setEditingWordKey(wKey)}
                            title={`${formatMs(w.start_ms)} - ${formatMs(w.end_ms)} (Double-click to edit word)`}
                            className={`rounded px-1.5 py-0.5 text-[11px] border cursor-pointer ${
                              wordActive
                                ? "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)]"
                                : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]"
                            }`}
                          >
                            {w.text}
                          </button>
                        );
                      })}
                    </div>

                    {/* Editable segment timestamps (ms) */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[var(--muted)]">Start ms</span>
                        <input
                          type="number"
                          step={50}
                          min={0}
                          value={seg.start_ms}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            const next = segments.map((it, idx) =>
                              idx === sIdx ? { ...it, start_ms: val } : it,
                            );
                            onUpdateSegments(next);
                          }}
                          className="h-6 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 font-mono text-[10px]"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[var(--muted)]">End ms</span>
                        <input
                          type="number"
                          step={50}
                          min={seg.start_ms + 50}
                          value={seg.end_ms}
                          onChange={(e) => {
                            const val = Math.max(seg.start_ms + 50, Number(e.target.value) || 0);
                            const next = segments.map((it, idx) =>
                              idx === sIdx ? { ...it, end_ms: val } : it,
                            );
                            onUpdateSegments(next);
                          }}
                          className="h-6 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 font-mono text-[10px]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "templates" && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex flex-wrap gap-1">
            {["All", "Clean", "Creator", "Podcast", "Cinematic", "Dynamic"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded border px-2 py-1 text-[11px] cursor-pointer ${
                  categoryFilter === cat
                    ? "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            <Input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save current style as..."
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!presetName.trim()}
              onClick={async () => {
                await onSavePreset(presetName.trim());
                setPresetName("");
              }}
            >
              Save
            </Button>
          </div>

          <div className="space-y-2">
            {filteredTemplates.map((tpl) => {
              const selected = activeTemplateSlug === tpl.slug;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApplyTemplate(tpl)}
                  className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? "border-[var(--text)] bg-[var(--panel)]"
                      : "border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{tpl.name}</span>
                    <span className="text-[10px] font-mono text-[var(--muted)]">
                      {tpl.is_system ? tpl.category : "Custom"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--muted)] line-clamp-2">{tpl.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === "segmentation" && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
          <p className="text-[var(--muted)] leading-relaxed">
            Control phrase grouping without re-running speech recognition.
          </p>
          <div>
            <Label htmlFor="seg-mode">Segmentation Mode</Label>
            <Select
              id="seg-mode"
              value={segCfg.mode}
              onChange={(e) =>
                setSegCfg({ ...segCfg, mode: e.target.value as SegmentationConfig["mode"] })
              }
            >
              <option value="phrase">Natural Phrase Boundaries</option>
              <option value="sentence">Sentence Boundaries</option>
              <option value="word_count">Fixed Word Count</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="seg-wpc">Words per Caption ({segCfg.words_per_caption})</Label>
            <Input
              id="seg-wpc"
              type="number"
              min={1}
              max={16}
              value={segCfg.words_per_caption}
              onChange={(e) =>
                setSegCfg({ ...segCfg, words_per_caption: Number(e.target.value) || 4 })
              }
            />
          </div>
          <div>
            <Label htmlFor="seg-wpl">Max Words per Line ({segCfg.max_words_per_line})</Label>
            <Input
              id="seg-wpl"
              type="number"
              min={1}
              max={10}
              value={segCfg.max_words_per_line}
              onChange={(e) =>
                setSegCfg({ ...segCfg, max_words_per_line: Number(e.target.value) || 3 })
              }
            />
          </div>
          <div>
            <Label htmlFor="seg-dur">Max Caption Duration (ms)</Label>
            <Input
              id="seg-dur"
              type="number"
              step={200}
              min={800}
              max={8000}
              value={segCfg.max_duration_ms}
              onChange={(e) =>
                setSegCfg({ ...segCfg, max_duration_ms: Number(e.target.value) || 2600 })
              }
            />
          </div>
          <Button
            className="w-full"
            disabled={resegmenting || segments.length === 0}
            onClick={() => onResegment(segCfg)}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{resegmenting ? "Applying..." : "Apply Segmentation"}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
