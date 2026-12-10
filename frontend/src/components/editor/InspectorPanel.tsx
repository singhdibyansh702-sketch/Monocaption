"use client";

import React from "react";
import type { CaptionStyleConfig } from "@/lib/types";
import { Input, Label, Select } from "@/components/ui/primitives";

const FONTS = [
  "Inter",
  "Montserrat",
  "Poppins",
  "Plus Jakarta Sans",
  "Noto Sans Devanagari",
  "IBM Plex Sans",
  "Georgia",
];

const ANIMATIONS: Array<{ value: CaptionStyleConfig["animation"]["style"]; label: string }> = [
  { value: "karaoke_highlight", label: "Karaoke Highlight" },
  { value: "word_pop", label: "Word Pop" },
  { value: "bounce", label: "Bounce" },
  { value: "fade_in", label: "Fade In" },
  { value: "typewriter", label: "Typewriter" },
  { value: "slide_up", label: "Slide Up" },
  { value: "scale_in", label: "Scale In" },
  { value: "word_highlight", label: "Word Highlight" },
  { value: "pop_in", label: "Pop In" },
  { value: "smooth_reveal", label: "Smooth Reveal" },
];

export function InspectorPanel({
  styleConfig,
  onChange,
}: {
  styleConfig: CaptionStyleConfig;
  onChange: (next: CaptionStyleConfig) => void;
}) {
  const typo = styleConfig.typography;
  const colors = styleConfig.colors;
  const pos = styleConfig.position;
  const anim = styleConfig.animation;

  function patchTypo(patch: Partial<CaptionStyleConfig["typography"]>) {
    onChange({ ...styleConfig, typography: { ...typo, ...patch } });
  }
  function patchColors(patch: Partial<CaptionStyleConfig["colors"]>) {
    onChange({ ...styleConfig, colors: { ...colors, ...patch } });
  }
  function patchPos(patch: Partial<CaptionStyleConfig["position"]>) {
    onChange({ ...styleConfig, position: { ...pos, ...patch } });
  }
  function patchAnim(patch: Partial<CaptionStyleConfig["animation"]>) {
    onChange({ ...styleConfig, animation: { ...anim, ...patch } });
  }

  return (
    <div className="h-full overflow-y-auto p-3.5 space-y-5 text-xs">
      {/* Typography */}
      <section className="space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Typography
        </h2>
        <div>
          <Label htmlFor="ins-font">Font Family</Label>
          <Select
            id="ins-font"
            value={typo.font_family}
            onChange={(e) => patchTypo({ font_family: e.target.value })}
          >
            {FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="ins-size">Size ({typo.font_size}px)</Label>
            <Input
              id="ins-size"
              type="number"
              min={20}
              max={96}
              value={typo.font_size}
              onChange={(e) => patchTypo({ font_size: Number(e.target.value) || 40 })}
            />
          </div>
          <div>
            <Label htmlFor="ins-weight">Weight</Label>
            <Select
              id="ins-weight"
              value={String(typo.font_weight)}
              onChange={(e) => patchTypo({ font_weight: Number(e.target.value) })}
            >
              <option value="500">Medium (500)</option>
              <option value="600">Semibold (600)</option>
              <option value="700">Bold (700)</option>
              <option value="800">ExtraBold (800)</option>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => patchTypo({ italic: !typo.italic })}
            className={`rounded border px-2.5 py-1 font-medium italic cursor-pointer ${
              typo.italic ? "bg-[var(--primary-bg)] text-[var(--primary-fg)]" : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            Italic
          </button>
          <button
            type="button"
            onClick={() => patchTypo({ uppercase: !typo.uppercase })}
            className={`rounded border px-2.5 py-1 font-medium cursor-pointer ${
              typo.uppercase ? "bg-[var(--primary-bg)] text-[var(--primary-fg)]" : "border-[var(--border)] bg-[var(--surface)]"
            }`}
          >
            AA
          </button>
          {(["left", "center", "right"] as const).map((align) => (
            <button
              key={align}
              type="button"
              onClick={() => patchTypo({ text_align: align })}
              className={`rounded border px-2 py-1 capitalize cursor-pointer ${
                typo.text_align === align
                  ? "bg-[var(--primary-bg)] text-[var(--primary-fg)]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              {align}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="ins-tracking">Letter Spacing</Label>
            <Input
              id="ins-tracking"
              type="number"
              step={0.2}
              min={-2}
              max={10}
              value={typo.letter_spacing}
              onChange={(e) => patchTypo({ letter_spacing: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label htmlFor="ins-width">Max Width ({typo.max_width_pct}%)</Label>
            <Input
              id="ins-width"
              type="number"
              min={40}
              max={96}
              value={typo.max_width_pct}
              onChange={(e) => patchTypo({ max_width_pct: Number(e.target.value) || 86 })}
            />
          </div>
        </div>
      </section>

      {/* Colors & Box */}
      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Colors &amp; Surface
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="ins-txt-col">Text Color</Label>
            <div className="flex items-center gap-1.5">
              <input
                id="ins-txt-col"
                type="color"
                value={colors.text_color}
                onChange={(e) => patchColors({ text_color: e.target.value })}
                className="h-8 w-8 rounded border border-[var(--border)] bg-transparent p-0.5 cursor-pointer"
              />
              <span className="font-mono text-[11px]">{colors.text_color}</span>
            </div>
          </div>
          <div>
            <Label htmlFor="ins-hl-col">Highlight</Label>
            <div className="flex items-center gap-1.5">
              <input
                id="ins-hl-col"
                type="color"
                value={colors.highlight_color}
                onChange={(e) => patchColors({ highlight_color: e.target.value })}
                className="h-8 w-8 rounded border border-[var(--border)] bg-transparent p-0.5 cursor-pointer"
              />
              <span className="font-mono text-[11px]">{colors.highlight_color}</span>
            </div>
          </div>
        </div>

        <label className="flex items-center justify-between cursor-pointer pt-1">
          <span>Background Box</span>
          <input
            type="checkbox"
            checked={colors.background_enabled}
            onChange={(e) => patchColors({ background_enabled: e.target.checked })}
          />
        </label>

        {colors.background_enabled && (
          <div className="grid grid-cols-2 gap-2 pl-2 border-l-2 border-[var(--border)]">
            <div>
              <Label htmlFor="ins-bg-col">Box Color</Label>
              <input
                id="ins-bg-col"
                type="color"
                value={colors.background_color}
                onChange={(e) => patchColors({ background_color: e.target.value })}
                className="h-8 w-full rounded border border-[var(--border)] bg-transparent p-0.5 cursor-pointer"
              />
            </div>
            <div>
              <Label htmlFor="ins-bg-op">Opacity ({Math.round(colors.background_opacity * 100)}%)</Label>
              <input
                id="ins-bg-op"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={colors.background_opacity}
                onChange={(e) => patchColors({ background_opacity: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="ins-bg-rad">Radius ({colors.background_radius}px)</Label>
              <Input
                id="ins-bg-rad"
                type="number"
                min={0}
                max={32}
                value={colors.background_radius}
                onChange={(e) => patchColors({ background_radius: Number(e.target.value) || 0 })}
              />
            </div>
          </div>
        )}

        <label className="flex items-center justify-between cursor-pointer">
          <span>Text Outline</span>
          <input
            type="checkbox"
            checked={colors.outline_enabled}
            onChange={(e) => patchColors({ outline_enabled: e.target.checked })}
          />
        </label>
        {colors.outline_enabled && (
          <div className="grid grid-cols-2 gap-2 pl-2 border-l-2 border-[var(--border)]">
            <input
              type="color"
              aria-label="Outline color"
              value={colors.outline_color}
              onChange={(e) => patchColors({ outline_color: e.target.value })}
              className="h-8 w-full rounded border border-[var(--border)] bg-transparent p-0.5"
            />
            <Input
              type="number"
              aria-label="Outline width"
              min={1}
              max={10}
              value={colors.outline_width}
              onChange={(e) => patchColors({ outline_width: Number(e.target.value) || 2 })}
            />
          </div>
        )}

        <label className="flex items-center justify-between cursor-pointer">
          <span>Drop Shadow</span>
          <input
            type="checkbox"
            checked={colors.shadow_enabled}
            onChange={(e) => patchColors({ shadow_enabled: e.target.checked })}
          />
        </label>
      </section>

      {/* Positioning */}
      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Position
        </h2>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { preset: "top" as const, y: 16 },
            { preset: "center" as const, y: 50 },
            { preset: "bottom" as const, y: 82 },
          ].map((p) => (
            <button
              key={p.preset}
              type="button"
              onClick={() => patchPos({ preset: p.preset, offset_y_pct: p.y })}
              className={`rounded border py-1.5 capitalize cursor-pointer ${
                pos.preset === p.preset
                  ? "bg-[var(--primary-bg)] text-[var(--primary-fg)]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              {p.preset}
            </button>
          ))}
        </div>
        <div>
          <Label htmlFor="ins-ypos">Vertical Offset ({pos.offset_y_pct}%)</Label>
          <input
            id="ins-ypos"
            type="range"
            min={10}
            max={90}
            value={pos.offset_y_pct}
            onChange={(e) => patchPos({ preset: "custom", offset_y_pct: Number(e.target.value) })}
            className="w-full"
          />
        </div>
        <label className="flex items-center justify-between cursor-pointer">
          <span>Safe-Zone Guides</span>
          <input
            type="checkbox"
            checked={pos.safe_zone_guides}
            onChange={(e) => patchPos({ safe_zone_guides: e.target.checked })}
          />
        </label>
      </section>

      {/* Animation */}
      <section className="space-y-3 border-t border-[var(--border)] pt-4">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Animation
        </h2>
        <div>
          <Label htmlFor="ins-anim">Style</Label>
          <Select
            id="ins-anim"
            value={anim.style}
            onChange={(e) =>
              patchAnim({ style: e.target.value as CaptionStyleConfig["animation"]["style"] })
            }
          >
            {ANIMATIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        </div>
        <label className="flex items-center justify-between cursor-pointer">
          <span>Active Word Highlight</span>
          <input
            type="checkbox"
            checked={anim.word_highlight_enabled}
            onChange={(e) => patchAnim({ word_highlight_enabled: e.target.checked })}
          />
        </label>
        <div>
          <Label htmlFor="ins-wscale">Active Word Scale ({anim.active_word_scale.toFixed(2)}x)</Label>
          <input
            id="ins-wscale"
            type="range"
            min={1.0}
            max={1.3}
            step={0.02}
            value={anim.active_word_scale}
            onChange={(e) => patchAnim({ active_word_scale: Number(e.target.value) })}
            className="w-full"
          />
        </div>
      </section>
    </div>
  );
}
