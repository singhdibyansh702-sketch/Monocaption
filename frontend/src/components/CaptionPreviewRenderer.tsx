"use client";

import React, { useMemo } from "react";
import type { AspectRatio, CaptionStyleConfig, SegmentItem } from "@/lib/types";

function hexToRgba(hex: string, opacity: number): string {
  const clean = (hex || "#0A0A0A").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const r = parseInt(full.slice(0, 2) || "0", 16);
  const g = parseInt(full.slice(2, 4) || "0", 16);
  const b = parseInt(full.slice(4, 6) || "0", 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacity))})`;
}

export function getAspectClass(ratio: AspectRatio): string {
  switch (ratio) {
    case "9:16":
      return "aspect-[9/16] max-h-[540px]";
    case "16:9":
      return "aspect-video w-full max-w-[780px]";
    case "1:1":
      return "aspect-square max-h-[500px]";
    case "4:5":
      return "aspect-[4/5] max-h-[520px]";
    default:
      return "aspect-[9/16] max-h-[540px]";
  }
}

function resolvePreviewFont(family: string): string {
  switch (family) {
    case "Inter":
      return "var(--font-inter), var(--font-devanagari), 'Nirmala UI', sans-serif";
    case "Montserrat":
      return "var(--font-montserrat), var(--font-devanagari), 'Nirmala UI', sans-serif";
    case "Poppins":
      return "var(--font-poppins), var(--font-devanagari), 'Nirmala UI', sans-serif";
    case "Plus Jakarta Sans":
      return "var(--font-jakarta), var(--font-devanagari), 'Nirmala UI', sans-serif";
    case "Noto Sans Devanagari":
      return "var(--font-devanagari), 'Nirmala UI', var(--font-sans)";
    case "Georgia":
      return "Georgia, var(--font-devanagari), serif";
    default:
      return `"${family}", var(--font-devanagari), var(--font-sans)`;
  }
}

export function CaptionOverlay({
  segments,
  currentMs,
  styleConfig,
  aspectRatio,
}: {
  segments: SegmentItem[];
  currentMs: number;
  styleConfig: CaptionStyleConfig;
  aspectRatio: AspectRatio;
}) {
  const activeSegment = useMemo(() => {
    return segments.find((s) => currentMs >= s.start_ms && currentMs <= s.end_ms) || null;
  }, [segments, currentMs]);

  const typo = styleConfig?.typography || {
    font_family: "Inter",
    font_size: 44,
    font_weight: 700,
    italic: false,
    uppercase: false,
    letter_spacing: 0,
    line_height: 1.25,
    text_align: "center",
    max_width_pct: 86,
  };
  const colors = styleConfig?.colors || {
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
  };
  const pos = styleConfig?.position || { preset: "bottom", offset_y_pct: 82, safe_zone_guides: true };
  const anim = styleConfig?.animation || {
    style: "karaoke_highlight",
    word_highlight_enabled: true,
    active_word_scale: 1.08,
    duration_ms: 180,
  };
  const segCfg = styleConfig?.segmentation || { max_words_per_line: 4 };

  // Scale font cleanly for preview container relative to 1080p reference
  const previewScale = aspectRatio === "16:9" ? 0.48 : 0.42;
  const computedFontSize = Math.max(13, Math.round(typo.font_size * previewScale));

  const yPct =
    pos.preset === "top"
      ? 16
      : pos.preset === "center"
      ? 50
      : pos.preset === "bottom"
      ? 82
      : pos.offset_y_pct;

  const finalYPct = pos.offset_y_pct ?? yPct;

  const animKey = activeSegment ? `${activeSegment.id || activeSegment.segment_index}-${anim.style}` : "empty";
  let blockAnimStyle: React.CSSProperties = {};
  if (anim.style === "fade_in") {
    blockAnimStyle = { animation: "cap-fade 160ms ease-out both" };
  } else if (anim.style === "slide_up") {
    blockAnimStyle = { animation: "cap-slide-up 180ms ease-out both" };
  } else if (anim.style === "scale_in") {
    blockAnimStyle = { animation: "cap-scale-in 170ms ease-out both" };
  } else if (anim.style === "pop_in") {
    blockAnimStyle = { animation: "cap-pop-in 190ms ease-out both" };
  } else if (anim.style === "smooth_reveal") {
    blockAnimStyle = { animation: "cap-fade 220ms ease-out both" };
  } else if (anim.style === "bounce") {
    blockAnimStyle = { animation: "cap-bounce 210ms ease-out both" };
  }

  const textShadowParts: string[] = [];
  if (colors.outline_enabled && colors.outline_width > 0 && !colors.background_enabled) {
    const w = Math.max(1, Math.round(colors.outline_width * 0.55));
    const oc = colors.outline_color;
    textShadowParts.push(
      `-${w}px -${w}px 0 ${oc}`,
      `${w}px -${w}px 0 ${oc}`,
      `-${w}px ${w}px 0 ${oc}`,
      `${w}px ${w}px 0 ${oc}`,
    );
  }
  if (colors.shadow_enabled) {
    textShadowParts.push(`0 2px ${Math.max(2, colors.shadow_blur)}px ${colors.shadow_color}`);
  }

  if (!activeSegment) {
    return pos.safe_zone_guides ? (
      <div className="pointer-events-none absolute inset-0 border border-dashed border-white/15 m-4 rounded-sm" />
    ) : null;
  }

  const words =
    activeSegment.words && activeSegment.words.length > 0
      ? activeSegment.words
      : activeSegment.text.split(/\s+/).map((t, idx, arr) => {
          const step = Math.max(80, (activeSegment.end_ms - activeSegment.start_ms) / Math.max(1, arr.length));
          return {
            word_index: idx,
            text: t,
            start_ms: activeSegment.start_ms + idx * step,
            end_ms: activeSegment.start_ms + (idx + 1) * step,
          };
        });

  const maxPerLine = Math.max(1, segCfg.max_words_per_line || 4);
  const lines: typeof words[] = [];
  for (let i = 0; i < words.length; i += maxPerLine) {
    lines.push(words.slice(i, i + maxPerLine));
  }

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pos.safe_zone_guides && (
        <div className="absolute inset-x-4 top-[10%] bottom-[12%] border border-dashed border-white/15 rounded-sm" />
      )}
      <div
        key={animKey}
        style={{
          position: "absolute",
          left: "50%",
          top: `${Math.max(8, Math.min(92, finalYPct))}%`,
          transform: "translate(-50%, -50%)",
          width: `${typo.max_width_pct || 86}%`,
          textAlign: typo.text_align || "center",
          ...blockAnimStyle,
        }}
      >
        <div
          style={{
            display: "inline-block",
            fontFamily: resolvePreviewFont(typo.font_family),
            fontSize: `${computedFontSize}px`,
            fontWeight: typo.font_weight,
            fontStyle: typo.italic ? "italic" : "normal",
            letterSpacing: `${typo.letter_spacing}px`,
            lineHeight: typo.line_height,
            color: colors.text_color,
            backgroundColor: colors.background_enabled
              ? hexToRgba(colors.background_color, colors.background_opacity)
              : "transparent",
            borderRadius: colors.background_enabled ? `${colors.background_radius}px` : undefined,
            padding: colors.background_enabled
              ? `${Math.max(4, Math.round(colors.background_padding_y * 0.55))}px ${Math.max(8, Math.round(colors.background_padding_x * 0.55))}px`
              : undefined,
            textShadow: textShadowParts.join(", ") || "none",
          }}
        >
          {lines.map((line, lIdx) => (
            <div key={lIdx} className="flex flex-wrap justify-center gap-x-[0.28em]">
              {line.map((w, wIdx) => {
                const isActive = currentMs >= w.start_ms && currentMs <= w.end_ms;
                const isPast = currentMs > w.end_ms;
                const isRevealed = anim.style !== "typewriter" || currentMs >= w.start_ms;
                if (!isRevealed) {
                  return (
                    <span key={wIdx} style={{ opacity: 0 }}>
                      {typo.uppercase ? w.text.toUpperCase() : w.text}
                    </span>
                  );
                }
                const highlightWord =
                  anim.word_highlight_enabled &&
                  (anim.style === "karaoke_highlight" ? isActive || isPast : isActive);
                const popScale =
                  isActive && (anim.style === "word_pop" || anim.style === "bounce")
                    ? anim.active_word_scale || 1.12
                    : 1;

                return (
                  <span
                    key={wIdx}
                    style={{
                      display: "inline-block",
                      color: highlightWord ? colors.highlight_color : colors.text_color,
                      transform: `scale(${popScale})`,
                      transition: "transform 80ms ease-out, color 80ms ease-out",
                    }}
                  >
                    {typo.uppercase ? w.text.toUpperCase() : w.text}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
