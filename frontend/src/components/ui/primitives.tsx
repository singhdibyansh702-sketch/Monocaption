import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium transition-colors rounded-md border disabled:opacity-50 disabled:pointer-events-none cursor-pointer";
  const variants = {
    primary:
      "bg-[var(--primary-bg)] text-[var(--primary-fg)] border-[var(--primary-bg)] hover:opacity-90",
    secondary:
      "bg-[var(--panel)] text-[var(--text)] border-[var(--border)] hover:bg-[var(--surface)]",
    outline:
      "bg-transparent text-[var(--text)] border-[var(--border)] hover:bg-[var(--panel)]",
    ghost:
      "bg-transparent text-[var(--text)] border-transparent hover:bg-[var(--panel)]",
    danger:
      "bg-red-600 text-white border-red-600 hover:bg-red-700",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs",
    md: "h-9 px-4 text-sm",
    lg: "h-11 px-5 text-sm",
  };

  return (
    <button
      type={type}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--text)]",
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent-slate)]",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 text-sm text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent-slate)]",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-xs font-medium text-[var(--muted)] mb-1", className)}
      {...props}
    />
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const s = status.toLowerCase();
  let cls = "border-[var(--border)] bg-[var(--panel)] text-[var(--muted)]";
  if (["completed", "ready", "exported", "active"].includes(s)) {
    cls = "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  } else if (["failed", "cancelled", "halted"].includes(s)) {
    cls = "border-red-600/30 bg-red-500/10 text-red-700 dark:text-red-400";
  } else if (["processing", "queued", "transcribing", "rendering", "uploading", "pending"].includes(s)) {
    cls = "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium capitalize",
        cls,
      )}
    >
      {label || status}
    </span>
  );
}
