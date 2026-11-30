"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Jp } from "@/components/ui/Jp";
import { useToast } from "@/components/ui/Toast";
import { APP_NAME, APP_VERSION } from "@/lib/config";
import { exportEverything, shareFile, type Everything } from "@/lib/data/export";
import { foodLogCsv, stepsCsv, weightCsv, workoutsCsv } from "@/lib/export";
import { getSupabase } from "@/lib/supabase/client";
import { errorText } from "@/lib/offline/outbox";

const FILES = [
  { id: "json", label: "Everything", detail: "one JSON file" },
  { id: "food", label: "Food log", detail: "CSV for spreadsheets" },
  { id: "weight", label: "Weight", detail: "CSV" },
  { id: "steps", label: "Steps", detail: "CSV" },
  { id: "workouts", label: "Workouts", detail: "CSV, one row per set" },
] as const;
type FileId = (typeof FILES)[number]["id"];

/** Me → "Your data": everything I've logged, as files I keep. */
export function ExportGroup({ today }: { today: string }) {
  const [busy, setBusy] = useState<FileId | null>(null);
  const toast = useToast();

  const run = async (id: FileId) => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(id);
    try {
      const all: Everything = await exportEverything(sb, { app: APP_NAME, version: APP_VERSION });
      const t = all.tables;
      const stamp = `karori-${today}`;
      let file: [string, string, string];
      if (id === "json") file = [`${stamp}.json`, "application/json", JSON.stringify(all, null, 2)];
      else if (id === "food") file = [`${stamp}-food-log.csv`, "text/csv", foodLogCsv(t.log_entries ?? [], t.meal_slots ?? [])];
      else if (id === "weight") file = [`${stamp}-weight.csv`, "text/csv", weightCsv(t.weigh_ins ?? [])];
      else if (id === "steps") file = [`${stamp}-steps.csv`, "text/csv", stepsCsv(t.steps_daily ?? [])];
      else file = [`${stamp}-workouts.csv`, "text/csv", workoutsCsv(t.workouts ?? [], t.workout_exercises ?? [], t.workout_sets ?? [], [...(t.exercises ?? []), ...(await libraryNames())])];
      const how = await shareFile(...file);
      if (how === "downloaded") toast(`Saved ${file[0]}`);
    } catch (e) {
      toast(errorText(e, "Couldn't export. Try again.", "No internet right now: exporting needs a connection."), { tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="export-title">
      <h2 id="export-title" className="mb-2 flex items-baseline gap-2 px-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-label-2">
        Your data <Jp className="normal-case">データ</Jp>
      </h2>
      <div className="divide-y divide-separator overflow-hidden rounded-2xl bg-surface">
        {FILES.map((f) => (
          <button key={f.id} type="button" disabled={!!busy} onClick={() => void run(f.id)} className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-[17px] active:bg-surface-2 disabled:opacity-60" data-testid={`export-${f.id}`}>
            <span className="min-w-0 flex-1">
              {f.label}
              <span className="block text-[13px] text-label-3">{f.detail}</span>
            </span>
            {busy === f.id ? <LoaderCircle size={18} className="animate-spin text-label-2" aria-label="Preparing" /> : <Download size={18} className="text-label-2" aria-hidden />}
          </button>
        ))}
      </div>
      <p className="mt-2 px-4 text-[12px] leading-snug text-label-3">Files open in Numbers, Excel or Google Sheets. Your data is yours: export it any time.</p>
    </section>
  );
}

/** Library exercise names, for the workouts file (my own exercises come with the export). */
async function libraryNames(): Promise<Array<Record<string, unknown>>> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data } = await sb.from("exercises").select("id,name").is("user_id", null);
  return (data ?? []) as Array<Record<string, unknown>>;
}
