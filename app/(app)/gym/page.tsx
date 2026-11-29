import { Dumbbell } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Gym" };

export default function GymPage() {
  return (
    <>
      <PageHeader title="Gym" kanji="稽古" />
      <EmptyState
        icon={Dumbbell}
        color="var(--color-gym)"
        title="Your training log"
        footer={
          <button type="button" disabled className="h-12 rounded-full bg-gym px-8 text-[17px] font-semibold text-on-accent disabled:opacity-50">
            Start workout
          </button>
        }
      >
        Routines, sets × reps × weight, a rest timer and your personal records. Arrives in stage 4.
      </EmptyState>
    </>
  );
}
