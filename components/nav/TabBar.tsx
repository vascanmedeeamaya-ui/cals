"use client";

import { ChartLine, CircleUser, Dumbbell, Plus, Sun, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const TABS: Array<{ href: string; label: string; icon: LucideIcon } | "add"> = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/progress", label: "Progress", icon: ChartLine },
  "add",
  { href: "/gym", label: "Gym", icon: Dumbbell },
  { href: "/me", label: "Me", icon: CircleUser },
];

export function TabBar({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-separator bg-black/75 pb-safe backdrop-blur-xl backdrop-saturate-150"
    >
      <ul className="mx-auto grid h-[58px] max-w-lg grid-cols-5 items-center">
        {TABS.map((tab) => {
          if (tab === "add") {
            return (
              <li key="add" className="flex justify-center">
                <motion.button
                  type="button"
                  onClick={onAdd}
                  aria-label="Add"
                  aria-haspopup="dialog"
                  whileTap={{ scale: 0.9 }}
                  className="grid size-[50px] -translate-y-1 place-items-center rounded-full bg-brand text-black shadow-[0_6px_24px_rgba(48,209,88,0.35)]"
                >
                  <Plus size={28} strokeWidth={2.6} />
                </motion.button>
              </li>
            );
          }
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const Icon = tab.icon;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[58px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium",
                  active ? "text-brand" : "text-label-2",
                )}
              >
                <Icon size={24} strokeWidth={active ? 2.4 : 2} aria-hidden />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
