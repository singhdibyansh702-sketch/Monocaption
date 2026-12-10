"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CaptionOverlay } from "@/components/CaptionPreviewRenderer";
import { Button, Card } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import type { CaptionTemplateItem, SegmentItem } from "@/lib/types";

const SAMPLE_SEGMENTS: SegmentItem[] = [
  {
    segment_index: 0,
    text: "Aaj hum ek new idea discuss karenge",
    start_ms: 0,
    end_ms: 3000,
    words: [
      { word_index: 0, text: "Aaj", start_ms: 0, end_ms: 500 },
      { word_index: 1, text: "hum", start_ms: 510, end_ms: 950 },
      { word_index: 2, text: "ek", start_ms: 960, end_ms: 1300 },
      { word_index: 3, text: "new", start_ms: 1310, end_ms: 1750 },
      { word_index: 4, text: "idea", start_ms: 1760, end_ms: 2250 },
      { word_index: 5, text: "discuss", start_ms: 2260, end_ms: 2650 },
      { word_index: 6, text: "karenge", start_ms: 2660, end_ms: 3000 },
    ],
  },
];

export default function TemplatesPage() {
  const router = useRouter();
  const [systemTpls, setSystemTpls] = useState<CaptionTemplateItem[]>([]);
  const [userTpls, setUserTpls] = useState<CaptionTemplateItem[]>([]);
  const [category, setCategory] = useState<string>("All");
  const [loading, setLoading] = useState(true);

  async function loadTemplates() {
    try {
      const res = await apiFetch<{
        system_templates: CaptionTemplateItem[];
        user_templates: CaptionTemplateItem[];
      }>("/api/templates");
      setSystemTpls(res.system_templates);
      setUserTpls(res.user_templates);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTemplates();
  }, []);

  async function handleUseTemplate(tpl: CaptionTemplateItem) {
    const proj = await apiFetch<{ id: string }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        name: `${tpl.name} Project`,
        language_mode: "hinglish",
        aspect_ratio: "9:16",
        template_slug: tpl.is_system ? tpl.slug : undefined,
      }),
    });
    if (!tpl.is_system) {
      await apiFetch(`/api/projects/${proj.id}`, {
        method: "PATCH",
        body: JSON.stringify({ style_config: tpl.config }),
      });
    }
    router.push(`/projects/${proj.id}`);
  }

  const all = [...userTpls, ...systemTpls];
  const visible = category === "All" ? all : all.filter((t) => t.category === category);

  return (
    <AppShell title="Caption Templates">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--muted)]">
            Structured caption configurations rendered identically in live preview and FFmpeg exports.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {["All", "Clean", "Creator", "Podcast", "Cinematic", "Dynamic"].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  category === c
                    ? "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)]"
                    : "bg-[var(--card)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <Card className="p-8 text-center text-xs text-[var(--muted)]">Loading templates...</Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((tpl) => (
              <Card key={tpl.id} className="overflow-hidden flex flex-col">
                <div className="relative h-40 bg-[#121212] border-b border-[var(--border)]">
                  <CaptionOverlay
                    segments={SAMPLE_SEGMENTS}
                    currentMs={1500}
                    styleConfig={tpl.config}
                    aspectRatio="16:9"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold">{tpl.name}</h2>
                      <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-mono text-[var(--muted)]">
                        {tpl.is_system ? tpl.category : "Custom"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--muted)]">{tpl.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                    <Button size="sm" variant="secondary" onClick={() => handleUseTemplate(tpl)}>
                      Use Template
                    </Button>
                    {!tpl.is_system && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/templates/${tpl.id}`, { method: "DELETE" });
                          loadTemplates();
                        }}
                        aria-label={`Delete preset ${tpl.name}`}
                        className="p-1.5 text-[var(--muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
