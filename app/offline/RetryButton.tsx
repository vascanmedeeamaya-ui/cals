"use client";

export function RetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="mt-6 h-12 rounded-full bg-brand px-8 text-[17px] font-semibold text-on-accent active:opacity-80"
    >
      Try again
    </button>
  );
}
