"use client";

import { useState, type FormEvent, type ReactNode } from "react";

export function Field({
  id,
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  hint,
  required = true,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  hint?: string;
  required?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        required={required}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && (
        <p id={`${id}-hint`} className="muted small">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Alert({
  kind,
  children,
}: {
  kind: "error" | "success" | "info";
  children: ReactNode;
}) {
  return (
    <div className={`alert alert-${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

// Wraps a form so submit runs an async action with a busy state.
export function FormShell({
  onSubmit,
  submitLabel,
  busyLabel,
  children,
  disabled,
}: {
  onSubmit: () => Promise<void>;
  submitLabel: string;
  busyLabel: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onSubmit();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handle} noValidate={false}>
      {children}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy || disabled}>
        {busy ? busyLabel : submitLabel}
      </button>
    </form>
  );
}
