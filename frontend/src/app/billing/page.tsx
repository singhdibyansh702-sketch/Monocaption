"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button, Card, StatusBadge } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import type { PlanConfig } from "@/lib/types";
import { formatDate } from "@/lib/utils";

interface BillingSummary {
  available_credits: number;
  used_credits: number;
  lifetime_granted: number;
  plan_code: string;
  plan_name: string;
  subscription_status: string;
  renewal_date?: string | null;
  razorpay_configured: boolean;
  transactions: Array<{
    id: string;
    delta: number;
    balance_after: number;
    tx_type: string;
    description: string;
    created_at: string;
  }>;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function BillingPage() {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [plans, setPlans] = useState<PlanConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    try {
      const [sum, pl] = await Promise.all([
        apiFetch<BillingSummary>("/api/billing/summary"),
        apiFetch<PlanConfig[]>("/api/billing/plans"),
      ]);
      setSummary(sum);
      setPlans(pl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load billing");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadBilling();
    }, 0);
    return () => clearTimeout(id);
  }, [loadBilling]);

  async function ensureRazorpayScript(): Promise<boolean> {
    if (window.Razorpay) return true;
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }

  async function handleUpgrade(planCode: string) {
    setError(null);
    setSuccessMsg(null);
    try {
      const order = await apiFetch<{
        checkout_type: "order" | "subscription";
        key_id: string;
        plan_code: string;
        plan_name: string;
        amount_paise: number;
        currency: string;
        razorpay_id: string;
        user_email: string;
        user_name: string;
      }>("/api/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ plan_code: planCode }),
      });

      const loaded = await ensureRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error("Could not load Razorpay Checkout SDK");
      }

      const rzp = new window.Razorpay({
        key: order.key_id,
        name: "MonoCaption Studio",
        description: `${order.plan_name} Monthly Subscription`,
        ...(order.checkout_type === "subscription"
          ? { subscription_id: order.razorpay_id }
          : { order_id: order.razorpay_id, amount: order.amount_paise, currency: order.currency }),
        prefill: { name: order.user_name, email: order.user_email },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id?: string;
          razorpay_subscription_id?: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch("/api/billing/verify", {
              method: "POST",
              body: JSON.stringify({
                plan_code: planCode,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_subscription_id: response.razorpay_subscription_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            setSuccessMsg(`Upgraded to ${order.plan_name} plan and credited your account.`);
            loadBilling();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Payment verification failed");
          }
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    }
  }

  return (
    <AppShell title="Billing & Credits">
      <div className="space-y-6">
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-red-600/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-start gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {summary && !summary.razorpay_configured && (
          <div className="flex items-start gap-2 rounded-md border border-amber-600/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Razorpay API keys (<code className="font-mono">RAZORPAY_KEY_ID</code> / <code className="font-mono">RAZORPAY_KEY_SECRET</code>) are not configured in this environment. Real checkout requires live or test Razorpay keys.
            </span>
          </div>
        )}

        {/* Credit & Subscription Overview */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Available Credits</div>
            <div className="mt-1 text-2xl font-semibold">{summary?.available_credits ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Used Credits</div>
            <div className="mt-1 text-2xl font-semibold">{summary?.used_credits ?? "—"}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Current Plan</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-xl font-semibold">{summary?.plan_name ?? "Free"}</span>
              {summary && <StatusBadge status={summary.subscription_status} />}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--muted)]">Renewal Date</div>
            <div className="mt-1 text-sm font-medium">
              {summary?.renewal_date ? formatDate(summary.renewal_date) : "No renewal scheduled"}
            </div>
          </Card>
        </div>

        {/* Plans */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Subscription Plans</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => {
              const isCurrent = summary?.plan_code === p.code;
              return (
                <Card key={p.code} className="p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">{p.name}</h3>
                      {isCurrent && <StatusBadge status="active" label="Current" />}
                    </div>
                    <div className="mt-2 text-2xl font-semibold">₹{p.price_inr}</div>
                    <div className="text-xs text-[var(--muted)] mt-1">
                      {p.monthly_credits} exports{p.price_inr > 0 ? "/month" : " on signup"}
                    </div>
                    <p className="mt-3 text-xs text-[var(--muted)]">
                      Max {Math.round(p.max_duration_seconds / 60)} min • Up to {p.max_resolution.toUpperCase()}
                    </p>
                  </div>
                  <div className="mt-5">
                    {p.price_inr === 0 ? (
                      <Button variant="outline" size="sm" className="w-full" disabled>
                        Included Free
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant={isCurrent ? "secondary" : "primary"}
                        className="w-full"
                        onClick={() => handleUpgrade(p.code)}
                      >
                        {isCurrent ? "Renew / Top up" : `Upgrade to ${p.name}`}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Credit Ledger */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Credit History</h2>
          {loading ? (
            <Card className="p-6 text-xs text-[var(--muted)]">Loading ledger...</Card>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="visually-hidden">Credit transactions</caption>
                <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-medium">Type</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Description</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Change</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Balance</th>
                    <th scope="col" className="px-4 py-2.5 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(summary?.transactions || []).map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{t.tx_type}</td>
                      <td className="px-4 py-2.5">{t.description}</td>
                      <td
                        className={`px-4 py-2.5 font-mono font-semibold ${
                          t.delta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--text)]"
                        }`}
                      >
                        {t.delta > 0 ? `+${t.delta}` : t.delta}
                      </td>
                      <td className="px-4 py-2.5 font-mono">{t.balance_after}</td>
                      <td className="px-4 py-2.5 text-[var(--muted)]">{formatDate(t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </section>
      </div>
    </AppShell>
  );
}
