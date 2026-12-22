"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicLayout";
import { Button, Card, Input, Label } from "@/components/ui/primitives";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);

  const [resetMode, setResetMode] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setSlowNotice(false);
    const slowTimer = setTimeout(() => setSlowNotice(true), 4000);
    try {
      await login(email, password);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    } finally {
      clearTimeout(slowTimer);
      setSlowNotice(false);
      setSubmitting(false);
    }
  }

  async function handleResetRequest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResetMsg(null);
    try {
      const res = await apiFetch<{ message: string; dev_reset_token?: string }>(
        "/api/auth/password-reset/request",
        { method: "POST", body: JSON.stringify({ email }) },
      );
      setResetMsg(res.message);
      if (res.dev_reset_token) {
        setResetToken(res.dev_reset_token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset request failed");
    }
  }

  async function handleResetConfirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, new_password: newPassword }),
      });
      setResetMsg("Password updated. You can sign in now.");
      setResetMode(false);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password");
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader />
      <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6">
          <h1 className="text-xl font-semibold tracking-tight">
            {resetMode ? "Reset your password" : "Log in to MonoCaption"}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {resetMode
              ? "Request a password reset token for your account."
              : "Access your caption projects, templates, and exports."}
          </p>

          {error && (
            <div role="alert" className="mt-4 flex items-start gap-2 rounded-md border border-red-600/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {resetMsg && (
            <div className="mt-4 flex items-start gap-2 rounded-md border border-emerald-600/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{resetMsg}</span>
            </div>
          )}

          {!resetMode ? (
            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <Label htmlFor="login-email">Email address</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password">Password</Label>
                  <button
                    type="button"
                    onClick={() => setResetMode(true)}
                    className="text-xs text-[var(--muted)] hover:text-[var(--text)] underline mb-1 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Signing in..." : "Log in"}
              </Button>
              {submitting && slowNotice && (
                <p role="status" aria-live="polite" className="text-center text-xs text-[var(--muted)]">
                  Waking up backend server — first sign-in after idle can take up to 50 seconds.
                </p>
              )}
            </form>
          ) : (
            <div className="mt-5 space-y-4">
              <form onSubmit={handleResetRequest} className="space-y-3">
                <div>
                  <Label htmlFor="reset-email">Account email</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="secondary" className="w-full">
                  Send reset token
                </Button>
              </form>

              {resetToken && (
                <form onSubmit={handleResetConfirm} className="space-y-3 border-t border-[var(--border)] pt-4">
                  <div>
                    <Label htmlFor="reset-token">Reset token</Label>
                    <Input
                      id="reset-token"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="reset-new-pw">New password (min 8 characters)</Label>
                    <Input
                      id="reset-new-pw"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Confirm new password
                  </Button>
                </form>
              )}

              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="text-xs text-[var(--muted)] hover:text-[var(--text)] underline cursor-pointer"
              >
                Back to login
              </button>
            </div>
          )}

          <p className="mt-5 text-center text-xs text-[var(--muted)]">
            New to MonoCaption?{" "}
            <Link href="/signup" className="font-medium text-[var(--text)] underline underline-offset-4">
              Create a free account
            </Link>
          </p>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}
