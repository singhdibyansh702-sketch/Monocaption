"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";
import { Button, Card, Input, Label } from "@/components/ui/primitives";
import { useAuth } from "@/components/AuthProvider";

export default function SignupPage() {
  const { signup } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setSlowNotice(false);
    const slowTimer = setTimeout(() => setSlowNotice(true), 4000);
    try {
      await signup(email, password, fullName);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      clearTimeout(slowTimer);
      setSlowNotice(false);
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />
      <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6">
          <h1 className="text-xl font-semibold tracking-tight">Create your free account</h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Includes 3 free video export credits and unlimited previewing.
          </p>

          {error && (
            <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-red-600/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="signup-name">Full name</Label>
              <Input
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Mehta"
              />
            </div>
            <div>
              <Label htmlFor="signup-email">Email address</Label>
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
              />
            </div>
            <div>
              <Label htmlFor="signup-password">Password</Label>
              <span id="pw-hint" className="block text-[11px] text-[var(--muted)] mb-1">
                Minimum 8 characters.
              </span>
              <Input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                aria-describedby="pw-hint"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Creating account..." : "Get Started Free"}
            </Button>
            {submitting && slowNotice && (
              <p role="status" aria-live="polite" className="text-center text-xs text-[var(--muted)]">
                Waking up backend server — first request after idle can take up to 50 seconds.
              </p>
            )}
          </form>

          <p className="mt-5 text-center text-xs text-[var(--muted)]">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-[var(--text)] underline underline-offset-4">
              Log in
            </Link>
          </p>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}
