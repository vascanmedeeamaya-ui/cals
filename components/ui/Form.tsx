"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const inputClass =
  "h-13 w-full rounded-2xl bg-surface px-4 text-[17px] outline-none ring-1 ring-hairline placeholder:text-label-3 focus:ring-2 focus:ring-brand";

/** A labelled text field (label above, iOS-style rounded input). */
export function Field({ label, id, ...input }: { label: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">
        {label}
      </label>
      <input id={id} {...input} className={inputClass} />
    </div>
  );
}

/** A password field with a show/hide button. */
export function PasswordField({ label, id, ...input }: { label: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block px-1 text-[13px] font-semibold uppercase tracking-wide text-label-2">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...input}
          className={cn(inputClass, "pr-12")}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-label-3 active:bg-surface-2"
        >
          {visible ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

export function PrimaryButton({ children, ...button }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...button}
      className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[17px] font-semibold text-on-accent active:opacity-80 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function LinkButton({ children, ...button }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...button} className="h-11 text-[15px] text-brand disabled:text-label-3">
      {children}
    </button>
  );
}

export function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" data-testid="form-error" className="px-1 text-[15px] text-danger">
      {error}
    </p>
  );
}

export function FormNotice({ children }: { children: ReactNode }) {
  return (
    <p role="status" data-testid="form-notice" className="rounded-2xl bg-surface p-4 text-[15px] leading-snug text-label-2 ring-1 ring-hairline">
      {children}
    </p>
  );
}
