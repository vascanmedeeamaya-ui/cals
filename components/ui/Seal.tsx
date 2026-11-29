import { cn } from "@/lib/cn";

/**
 * Hanko (判子): a small vermilion name seal, like the signature stamp on a
 * scroll painting. Characters are stacked top to bottom. Purely decorative.
 */
export function Seal({ text, size = 22, className }: { text: string; size?: number; className?: string }) {
  const chars = Array.from(text);
  return (
    <span
      aria-hidden
      className={cn(
        "kanji inline-flex select-none flex-col items-center justify-center rounded-[3px] bg-shu font-semibold leading-none text-bg",
        className,
      )}
      style={{
        width: size,
        minHeight: size,
        padding: `${size * 0.14}px 0`,
        gap: size * 0.06,
        fontSize: size * 0.56,
        boxShadow: `inset 0 0 0 ${Math.max(1, size * 0.07)}px var(--color-shu), inset 0 0 0 ${Math.max(1.5, size * 0.12)}px color-mix(in srgb, var(--color-bg) 35%, var(--color-shu))`,
      }}
    >
      {chars.map((c, i) => (
        <span key={i}>{c}</span>
      ))}
    </span>
  );
}
