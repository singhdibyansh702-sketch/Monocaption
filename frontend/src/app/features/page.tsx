import React from "react";
import Link from "next/link";
import { Check, Cpu, Film, Languages, Palette, Shield } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";
import { Button, Card } from "@/components/ui/primitives";

const FEATURE_GROUPS = [
  {
    icon: Languages,
    title: "English, Hindi & Hinglish ASR",
    items: [
      "Hinglish Roman script preservation without forced Devanagari conversion",
      "Hindi Devanagari support with Noto Sans Devanagari rendering",
      "Word-level millisecond timestamps and confidence metadata",
      "Re-segment captions by phrase, sentence, or word count anytime",
    ],
  },
  {
    icon: Palette,
    title: "16 Structured Templates & Styling",
    items: [
      "Clean, Creator, Podcast, Cinematic, and Dynamic template categories",
      "10 caption animations: Karaoke, Word Pop, Bounce, Typewriter, Slide Up, and more",
      "Full control over typography, outline, shadow, pill background, and safe-zone guides",
      "Save custom presets and reuse them across projects",
    ],
  },
  {
    icon: Film,
    title: "FFmpeg Background Rendering",
    items: [
      "Export MP4 in 720p, 1080p, or 4K with aspect ratio reframing (9:16, 16:9, 1:1, 4:5)",
      "Free SRT and WebVTT subtitle downloads on every plan",
      "Non-blocking background job queue with progress tracking and retries",
      "Credits deducted only after output verification—never on failed renders",
    ],
  },
  {
    icon: Shield,
    title: "SaaS Security & Infrastructure",
    items: [
      "Signed expiring storage URLs for private video and export downloads",
      "Row-level ownership isolation across projects, transcripts, and exports",
      "Razorpay subscription verification with HMAC-SHA256 webhooks",
      "Admin console for plan limits, job queues, credit audits, and logs",
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Features built for fast, accurate captioning</h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            Every workflow inside MonoCaption Studio is engineered specifically for creators, agencies, and podcasters shipping captioned videos daily.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {FEATURE_GROUPS.map((group) => {
            const Icon = group.icon;
            return (
              <Card key={group.title} className="p-6">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel)]">
                    <Icon className="h-4 w-4 text-[var(--accent-slate)]" aria-hidden="true" />
                  </div>
                  <h2 className="text-base font-semibold">{group.title}</h2>
                </div>
                <ul className="mt-4 space-y-2.5 text-sm text-[var(--muted)]">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="h-4 w-4 mt-0.5 shrink-0 text-[var(--text)]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>

        <div className="mt-12 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Cpu className="h-5 w-5 text-[var(--accent-slate)]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold">Start captioning in under two minutes</h2>
              <p className="text-xs text-[var(--muted)]">3 free credits on signup, including MP4 and SRT/VTT exports.</p>
            </div>
          </div>
          <Link href="/signup">
            <Button>Get Started Free</Button>
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
