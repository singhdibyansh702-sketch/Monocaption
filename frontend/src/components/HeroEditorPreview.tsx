"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { CaptionOverlay } from "@/components/CaptionPreviewRenderer";
import type { AspectRatio, CaptionStyleConfig, LanguageMode, SegmentItem } from "@/lib/types";
import { formatMs } from "@/lib/utils";

const SAMPLE_SCRIPTS: Record<LanguageMode, SegmentItem[]> = {
  hinglish: [
    {
      segment_index: 0,
      text: "Aaj hum ek new business idea discuss karenge.",
      start_ms: 0,
      end_ms: 2600,
      words: [
        { word_index: 0, text: "Aaj", start_ms: 0, end_ms: 350 },
        { word_index: 1, text: "hum", start_ms: 360, end_ms: 680 },
        { word_index: 2, text: "ek", start_ms: 690, end_ms: 950 },
        { word_index: 3, text: "new", start_ms: 960, end_ms: 1320 },
        { word_index: 4, text: "business", start_ms: 1330, end_ms: 1780 },
        { word_index: 5, text: "idea", start_ms: 1790, end_ms: 2150 },
        { word_index: 6, text: "discuss", start_ms: 2160, end_ms: 2400 },
        { word_index: 7, text: "karenge.", start_ms: 2410, end_ms: 2600 },
      ],
    },
    {
      segment_index: 1,
      text: "Jo creators ke liye retention double karta hai.",
      start_ms: 2650,
      end_ms: 5200,
      words: [
        { word_index: 0, text: "Jo", start_ms: 2650, end_ms: 2900 },
        { word_index: 1, text: "creators", start_ms: 2910, end_ms: 3350 },
        { word_index: 2, text: "ke", start_ms: 3360, end_ms: 3580 },
        { word_index: 3, text: "liye", start_ms: 3590, end_ms: 3860 },
        { word_index: 4, text: "retention", start_ms: 3870, end_ms: 4320 },
        { word_index: 5, text: "double", start_ms: 4330, end_ms: 4680 },
        { word_index: 6, text: "karta", start_ms: 4690, end_ms: 4950 },
        { word_index: 7, text: "hai.", start_ms: 4960, end_ms: 5200 },
      ],
    },
  ],
  hindi: [
    {
      segment_index: 0,
      text: "आज हम एक नए बिजनेस आइडिया पर बात करेंगे।",
      start_ms: 0,
      end_ms: 2600,
      words: [
        { word_index: 0, text: "आज", start_ms: 0, end_ms: 350 },
        { word_index: 1, text: "हम", start_ms: 360, end_ms: 680 },
        { word_index: 2, text: "एक", start_ms: 690, end_ms: 950 },
        { word_index: 3, text: "नए", start_ms: 960, end_ms: 1320 },
        { word_index: 4, text: "बिजनेस", start_ms: 1330, end_ms: 1780 },
        { word_index: 5, text: "आइडिया", start_ms: 1790, end_ms: 2150 },
        { word_index: 6, text: "पर", start_ms: 2160, end_ms: 2350 },
        { word_index: 7, text: "बात", start_ms: 2360, end_ms: 2480 },
        { word_index: 8, text: "करेंगे।", start_ms: 2490, end_ms: 2600 },
      ],
    },
    {
      segment_index: 1,
      text: "जो आपके वीडियो का वॉच टाइम बढ़ाता है।",
      start_ms: 2650,
      end_ms: 5200,
      words: [
        { word_index: 0, text: "जो", start_ms: 2650, end_ms: 2900 },
        { word_index: 1, text: "आपके", start_ms: 2910, end_ms: 3350 },
        { word_index: 2, text: "वीडियो", start_ms: 3360, end_ms: 3800 },
        { word_index: 3, text: "का", start_ms: 3810, end_ms: 4000 },
        { word_index: 4, text: "वॉच", start_ms: 4010, end_ms: 4350 },
        { word_index: 5, text: "टाइम", start_ms: 4360, end_ms: 4680 },
        { word_index: 6, text: "बढ़ाता", start_ms: 4690, end_ms: 4980 },
        { word_index: 7, text: "है।", start_ms: 4990, end_ms: 5200 },
      ],
    },
  ],
  english: [
    {
      segment_index: 0,
      text: "Today we are breaking down a retention framework.",
      start_ms: 0,
      end_ms: 2600,
      words: [
        { word_index: 0, text: "Today", start_ms: 0, end_ms: 360 },
        { word_index: 1, text: "we", start_ms: 370, end_ms: 580 },
        { word_index: 2, text: "are", start_ms: 590, end_ms: 820 },
        { word_index: 3, text: "breaking", start_ms: 830, end_ms: 1280 },
        { word_index: 4, text: "down", start_ms: 1290, end_ms: 1620 },
        { word_index: 5, text: "a", start_ms: 1630, end_ms: 1790 },
        { word_index: 6, text: "retention", start_ms: 1800, end_ms: 2220 },
        { word_index: 7, text: "framework.", start_ms: 2230, end_ms: 2600 },
      ],
    },
    {
      segment_index: 1,
      text: "Clean word-level captions keep viewers locked in.",
      start_ms: 2650,
      end_ms: 5200,
      words: [
        { word_index: 0, text: "Clean", start_ms: 2650, end_ms: 3000 },
        { word_index: 1, text: "word-level", start_ms: 3010, end_ms: 3550 },
        { word_index: 2, text: "captions", start_ms: 3560, end_ms: 4020 },
        { word_index: 3, text: "keep", start_ms: 4030, end_ms: 4320 },
        { word_index: 4, text: "viewers", start_ms: 4330, end_ms: 4720 },
        { word_index: 5, text: "locked", start_ms: 4730, end_ms: 4980 },
        { word_index: 6, text: "in.", start_ms: 4990, end_ms: 5200 },
      ],
    },
  ],
};

const PREVIEW_STYLE: CaptionStyleConfig = {
  typography: {
    font_family: "Montserrat",
    font_size: 46,
    font_weight: 800,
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
    background_enabled: true,
    background_color: "#0A0A0A",
    background_opacity: 0.78,
    background_radius: 8,
    background_padding_x: 14,
    background_padding_y: 8,
    outline_enabled: false,
    outline_color: "#000000",
    outline_width: 2,
    shadow_enabled: true,
    shadow_color: "#000000",
    shadow_blur: 6,
  },
  position: { preset: "bottom", offset_y_pct: 78, safe_zone_guides: true },
  animation: { style: "karaoke_highlight", word_highlight_enabled: true, active_word_scale: 1.08, duration_ms: 180 },
  segmentation: { max_words_per_line: 4, max_lines: 2, words_per_caption: 8, max_duration_ms: 2800, mode: "phrase" },
};

export function HeroEditorPreview() {
  const [lang, setLang] = useState<LanguageMode>("hinglish");
  const [ratio, setRatio] = useState<AspectRatio>("16:9");
  const [playing, setPlaying] = useState(true);
  const [currentMs, setCurrentMs] = useState(800);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setCurrentMs((prev) => (prev + 80 >= 5200 ? 0 : prev + 80));
    }, 80);
    return () => clearInterval(id);
  }, [playing]);

  const segments = SAMPLE_SCRIPTS[lang];
  const activeSeg = segments.find((s) => currentMs >= s.start_ms && currentMs <= s.end_ms) || segments[0];

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] overflow-hidden">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold">creator_reel_v3.mp4</span>
          <span className="text-[var(--muted)]">•</span>
          <span className="text-[var(--muted)]">Interactive Studio Preview</span>
        </div>
        <div className="flex items-center gap-1.5">
          {(["hinglish", "hindi", "english"] as LanguageMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setLang(m)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize border cursor-pointer ${
                lang === m
                  ? "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)]"
                  : "bg-[var(--bg)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Editor 3-Pane Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Transcript Pane */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--border)] p-4 space-y-3 bg-[var(--bg)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Word-Level Transcript
            </span>
            <span className="text-[11px] font-mono text-[var(--muted)]">{lang.toUpperCase()}</span>
          </div>
          <div className="space-y-2">
            {segments.map((seg) => {
              const isCur = activeSeg.segment_index === seg.segment_index;
              return (
                <button
                  key={seg.segment_index}
                  type="button"
                  onClick={() => setCurrentMs(seg.start_ms + 50)}
                  className={`w-full text-left rounded-md border p-2.5 text-xs transition-colors cursor-pointer ${
                    isCur
                      ? "border-[var(--accent-slate)] bg-[var(--panel)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--panel)]/60"
                  }`}
                >
                  <div className="font-mono text-[10px] text-[var(--muted)] mb-1">
                    {formatMs(seg.start_ms)} – {formatMs(seg.end_ms)}
                  </div>
                  <div className="leading-relaxed font-medium">{seg.text}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center Video Stage */}
        <div className="lg:col-span-5 bg-[#0A0A0A] p-4 flex flex-col items-center justify-between min-h-[300px]">
          <div className="w-full flex items-center justify-between mb-3">
            <div className="flex items-center gap-1">
              {(["16:9", "9:16", "1:1"] as AspectRatio[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRatio(r)}
                  className={`rounded px-2 py-0.5 text-[11px] font-mono border cursor-pointer ${
                    ratio === r
                      ? "bg-white text-black border-white"
                      : "bg-[#181818] text-slate-400 border-neutral-700 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {formatMs(currentMs)} / 00:05.2
            </span>
          </div>

          <div
            className={`relative w-full overflow-hidden rounded border border-neutral-800 bg-neutral-900 flex items-center justify-center ${
              ratio === "9:16"
                ? "max-w-[175px] aspect-[9/16]"
                : ratio === "1:1"
                ? "max-w-[230px] aspect-square"
                : "aspect-video"
            }`}
          >
            {/* Subtle studio frame grid inside video viewport */}
            <div className="text-center px-4 select-none">
              <div className="mx-auto mb-2 h-10 w-10 rounded-full border border-neutral-700 bg-neutral-800 flex items-center justify-center text-xs font-mono text-slate-400">
                4K
              </div>
              <p className="text-[11px] text-slate-500">Creator Video Canvas ({ratio})</p>
            </div>
            <CaptionOverlay
              segments={segments}
              currentMs={currentMs}
              styleConfig={PREVIEW_STYLE}
              aspectRatio={ratio}
            />
          </div>

          <div className="w-full mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause preview" : "Play preview"}
              className="flex h-7 w-7 items-center justify-center rounded border border-neutral-700 bg-[#181818] text-white hover:bg-neutral-800 cursor-pointer"
            >
              {playing ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
            <input
              type="range"
              aria-label="Preview timeline scrubber"
              min={0}
              max={5200}
              step={40}
              value={currentMs}
              onChange={(e) => setCurrentMs(Number(e.target.value))}
              className="flex-1 h-1.5 cursor-pointer"
            />
          </div>
        </div>

        {/* Right Inspector Summary */}
        <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[var(--border)] p-4 space-y-3 bg-[var(--bg)] text-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] block">
            Inspector
          </span>
          <div className="space-y-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex justify-between">
              <span className="text-[var(--muted)]">Template</span>
              <span className="font-medium">Reels Karaoke</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted)]">Font</span>
              <span className="font-medium">Montserrat 800</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted)]">Animation</span>
              <span className="font-medium">Karaoke Highlight</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--muted)]">Export</span>
              <span className="font-medium">MP4 / SRT / VTT</span>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--muted)]">
            Hinglish code-switching stays in natural Roman script without forced Devanagari conversion.
          </p>
        </div>
      </div>
    </div>
  );
}
