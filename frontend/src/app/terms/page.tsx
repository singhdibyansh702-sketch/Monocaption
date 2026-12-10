import React from "react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6 space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Terms of Service</h1>
        <p className="text-sm text-[var(--muted)]">Last updated: December 2026</p>
        <section className="space-y-3 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">1. Use of Service</h2>
          <p>
            You retain full ownership of all videos, audio, transcripts, and exported media you upload or create in MonoCaption Studio. You are responsible for ensuring you hold rights to the content you upload.
          </p>
          <h2 className="text-base font-semibold text-[var(--text)]">2. Credits &amp; Subscriptions</h2>
          <p>
            Previewing, transcript editing, and SRT/VTT subtitle downloads are free. Export credits are deducted only after an MP4 render completes and is verified in storage. Failed exports never consume credits.
          </p>
          <h2 className="text-base font-semibold text-[var(--text)]">3. Plan Limits</h2>
          <p>
            Each plan defines maximum video duration, file size, and output resolution limits as listed on the Pricing page.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
