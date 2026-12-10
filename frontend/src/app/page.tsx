import React from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  FileCode2,
  Film,
  Languages,
  Layers,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";
import { HeroEditorPreview } from "@/components/HeroEditorPreview";
import { Button, Card } from "@/components/ui/primitives";

const PLANS = [
  { name: "Free", price: "₹0", credits: "3 exports", desc: "60s max video • 720p MP4 • SRT & VTT" },
  { name: "Creator", price: "₹199/mo", credits: "30 exports/mo", desc: "5 min max video • 1080p Full HD • Custom presets" },
  { name: "Pro", price: "₹499/mo", credits: "100 exports/mo", desc: "15 min max video • 4K UHD • Priority worker queue" },
  { name: "Agency", price: "₹999/mo", credits: "300 exports/mo", desc: "60 min max video • 4K UHD • High-volume batching" },
];

const ANIMATIONS = [
  "Karaoke highlight",
  "Word pop",
  "Bounce",
  "Fade in",
  "Typewriter",
  "Slide up",
  "Scale in",
  "Word highlight",
  "Pop in",
  "Smooth reveal",
];

const FAQS = [
  {
    q: "How does Hinglish transcription work?",
    a: "When you choose Hinglish mode, our pipeline preserves natural Roman Hindi mixed with English words (e.g. 'Aaj hum ek new business idea discuss karenge') instead of converting everything into formal Devanagari.",
  },
  {
    q: "Do I lose credits if an export fails?",
    a: "Never. Previewing and editing are 100% free, and credits are only deducted transactionally after the rendered MP4 has been verified and stored.",
  },
  {
    q: "Are SRT and VTT subtitle downloads included?",
    a: "Yes. Every project includes free SRT and VTT subtitle downloads alongside burned-in MP4 video exports.",
  },
  {
    q: "Does the exported MP4 match the browser preview?",
    a: "Yes. Both the live preview and the FFmpeg ASS burn-in renderer read from the exact same typography, color, positioning, segmentation, and word-timing schema.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--muted)] mb-5">
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Built for English, Hindi (Devanagari), and Hinglish creators</span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1]">
              Captions that keep people watching.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[var(--muted)] max-w-2xl leading-relaxed">
              Turn your videos into engaging, professionally captioned content. Transcribe, customize, and export in minutes.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/signup">
                <Button size="lg">Get Started Free</Button>
              </Link>
              <Link href="/features">
                <Button variant="outline" size="lg">
                  Explore Features
                </Button>
              </Link>
              <span className="text-xs text-[var(--muted)] ml-1">
                3 free exports included • No card required
              </span>
            </div>
          </div>

          <div className="mt-10">
            <HeroEditorPreview />
          </div>
        </section>

        {/* How it works */}
        <section className="border-t border-[var(--border)] bg-[var(--surface)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              A focused caption workflow—zero bloated NLE timelines.
            </p>
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: Upload, title: "1. Upload Video", desc: "Drag and drop MP4 or MOV. Instant duration detection and thumbnail preview." },
                { icon: Clock, title: "2. AI Transcribe", desc: "Choose English, Hindi, or Hinglish. Get word-level timestamps automatically." },
                { icon: Sliders, title: "3. Style & Edit", desc: "Fix any word, merge or split phrases, and apply templates with live video sync." },
                { icon: Film, title: "4. Export MP4 / SRT", desc: "Background FFmpeg workers render crisp 720p, 1080p, or 4K MP4 plus SRT/VTT." },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <Card key={step.title} className="p-5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel)] mb-3">
                      <Icon className="h-4 w-4 text-[var(--accent-slate)]" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-semibold">{step.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">{step.desc}</p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Language Support */}
        <section id="languages" className="border-t border-[var(--border)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight">Three native caption modes</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              We preserve your exact spoken language and script without unwanted auto-translation.
            </p>
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              <Card className="p-5">
                <span className="text-xs font-mono uppercase text-[var(--muted)]">Mode 01</span>
                <h3 className="mt-1 text-base font-semibold">English</h3>
                <p className="mt-2 text-xs text-[var(--muted)] leading-relaxed">
                  Clean punctuation, speaker-ready sentence casing, and accurate word boundaries for YouTube, podcasts, and explainers.
                </p>
                <div className="mt-4 rounded border border-[var(--border)] bg-[var(--surface)] p-3 text-xs font-mono">
                  &ldquo;Today we are shipping our new caption pipeline.&rdquo;
                </div>
              </Card>

              <Card className="p-5">
                <span className="text-xs font-mono uppercase text-[var(--muted)]">Mode 02</span>
                <h3 className="mt-1 text-base font-semibold">Hindi (Devanagari)</h3>
                <p className="mt-2 text-xs text-[var(--muted)] leading-relaxed">
                  Native Devanagari rendering with Noto Sans Devanagari typography and balanced line spacing so matras never clip.
                </p>
                <div className="mt-4 rounded border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                  &ldquo;आज हम अपने नए प्रोजेक्ट की शुरुआत करेंगे।&rdquo;
                </div>
              </Card>

              <Card className="p-5 border-[var(--accent-slate)]">
                <span className="text-xs font-mono uppercase text-[var(--muted)]">Mode 03 • Flagship</span>
                <h3 className="mt-1 text-base font-semibold">Hinglish (Roman Mixed)</h3>
                <p className="mt-2 text-xs text-[var(--muted)] leading-relaxed">
                  Natural code-switching preserved in Roman script—just how Indian creators actually write Reels and Shorts.
                </p>
                <div className="mt-4 rounded border border-[var(--border)] bg-[var(--surface)] p-3 text-xs font-mono">
                  &ldquo;Aaj hum ek new business idea discuss karenge.&rdquo;
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Customization & Animations */}
        <section className="border-t border-[var(--border)] bg-[var(--surface)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Granular typography, colors &amp; templates</h2>
              <p className="mt-2 text-sm text-[var(--muted)] leading-relaxed">
                Start with 16 curated presets across Clean, Creator, Podcast, Cinematic, and Dynamic categories—or dial in every pixel from font weight and outline width to safe-zone guides.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm">
                {[
                  "9:16 Reels/Shorts, 16:9 YouTube, 1:1 Square, and 4:5 Feed preview & export",
                  "Edit individual words, split or merge segments, and nudge millisecond timing",
                  "Save your brand styling as reusable custom presets",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="h-4 w-4 mt-0.5 text-[var(--accent-slate)] shrink-0" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                  10 Built-in Caption Animations
                </span>
                <Sparkles className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ANIMATIONS.map((anim) => (
                  <div
                    key={anim}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium"
                  >
                    {anim}
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--muted)]">
                <span className="flex items-center gap-1.5">
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  MP4 (720p / 1080p / 4K)
                </span>
                <span className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  SRT &amp; WebVTT Included
                </span>
              </div>
            </Card>
          </div>
        </section>

        {/* Pricing */}
        <section className="border-t border-[var(--border)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">Simple INR pricing</h2>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Preview and edit for free. Pay only when you export finished videos.
                </p>
              </div>
              <Link href="/pricing" className="text-sm font-medium underline underline-offset-4">
                Compare all plan limits
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PLANS.map((p) => (
                <Card key={p.name} className="p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">{p.name}</h3>
                    <div className="mt-2 text-2xl font-semibold tracking-tight">{p.price}</div>
                    <div className="mt-1 text-xs font-medium text-[var(--muted)]">{p.credits}</div>
                    <p className="mt-3 text-xs leading-relaxed text-[var(--muted)]">{p.desc}</p>
                  </div>
                  <Link href="/signup" className="mt-5 block">
                    <Button variant={p.name === "Pro" ? "primary" : "outline"} className="w-full" size="sm">
                      Start with {p.name}
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[var(--border)] bg-[var(--surface)] py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight">Frequently asked questions</h2>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {FAQS.map((item) => (
                <Card key={item.q} className="p-5">
                  <h3 className="text-sm font-semibold">{item.q}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">{item.a}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-[var(--border)] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Ready to caption your next video?</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Create an account in seconds and get 3 free exports.
              </p>
            </div>
            <Link href="/signup">
              <Button size="lg">Get Started Free</Button>
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
