import type { Metadata } from "next";
import { GymView } from "./GymView";

export const metadata: Metadata = { title: "Gym" };

export default function GymPage() {
  return <GymView />;
}
