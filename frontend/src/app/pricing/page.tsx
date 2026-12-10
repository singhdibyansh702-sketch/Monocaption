"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";
import { Button, Card } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import type { PlanConfig } from "@/lib/types";

const FALLBACK_PLANS: PlanConfig[] = [
  { code: "free", name: "Free", price_inr: 0, monthly_credits: 3, max_duration_seconds: 60, max_resolution: "720p", max_file_size_mb: 150, allow_4k: false, is_active: true },
  { code: "creator", name: "Creator", price_inr: 199, monthly_credits: 30, max_duration_seconds: 300, max_resolution: "1080p", max_file_size_mb: 500, allow_4k: false, is_active: true },
  { code: "pro", name: "Pro", price_inr: 499, monthly_credits: 100, max_duration_seconds: 900, max_resolution: "4k", max_file_size_mb: 1500, allow_4k: true, is_active: true },
  { code: "agency", name: "Agency", price_inr: 999, monthly_credits: 300, max_duration_seconds: 3600, max_resolution: "4k", max_file_size_mb: 3000, allow_4k: true, is_active: true },
];

export default function PricingPage() {
  const [plans, setPlans] = useState<PlanConfig[]>(FALLBACK_PLANS);

  useEffect(() => {
    apiFetch<PlanConfig[]>("/api/billing/plans")
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setPlans(res);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight">Transparent pricing in INR</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">
            Previewing, transcript editing, and SRT/VTT downloads are free. Credits are charged only upon verified MP4 export completion.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <Card key={plan.code} className="p-6 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-semibold">{plan.name}</h2>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold">₹{plan.price_inr}</span>
                  {plan.price_inr > 0 && <span className="text-xs text-[var(--muted)]">/month</span>}
                </div>
                <ul className="mt-5 space-y-2.5 text-xs text-[var(--muted)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--text)]" aria-hidden="true" />
                    <span>{plan.monthly_credits} export credits{plan.price_inr > 0 ? " / month" : " on signup"}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--text)]" aria-hidden="true" />
                    <span>Up to {Math.round(plan.max_duration_seconds / 60)} min per video</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--text)]" aria-hidden="true" />
                    <span>Max export: {plan.max_resolution.toUpperCase()}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--text)]" aria-hidden="true" />
                    <span>Max file size: {plan.max_file_size_mb} MB</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--text)]" aria-hidden="true" />
                    <span>Unlimited free SRT &amp; VTT</span>
                  </li>
                </ul>
              </div>
              <Link href="/billing" className="mt-6 block">
                <Button variant={plan.code === "pro" ? "primary" : "outline"} className="w-full" size="sm">
                  {plan.price_inr === 0 ? "Start Free" : `Choose ${plan.name}`}
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
