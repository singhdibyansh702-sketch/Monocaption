import React from "react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6 space-y-6">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="text-sm text-[var(--muted)]">Last updated: December 2026</p>
        <section className="space-y-3 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">1. Data We Collect</h2>
          <p>
            MonoCaption Studio stores your account profile (email, name, theme preference), uploaded source videos, generated transcripts, caption styling configurations, and rendered exports solely to provide captioning and rendering services.
          </p>
          <h2 className="text-base font-semibold text-[var(--text)]">2. Private Storage &amp; Retention</h2>
          <p>
            Uploaded media and exported MP4 files are stored in user-isolated private storage and accessed exclusively via expiring signed URLs. Rendered exports expire automatically according to your configured retention window, and deleting a project removes associated media files.
          </p>
          <h2 className="text-base font-semibold text-[var(--text)]">3. Payment Security</h2>
          <p>
            Subscription payments are processed via Razorpay. We verify payment webhooks cryptographically and never store raw card details on our servers.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
