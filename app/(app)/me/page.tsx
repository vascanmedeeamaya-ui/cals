import type { Metadata } from "next";
import { MeView } from "./MeView";

export const metadata: Metadata = { title: "Me" };

export default function MePage() {
  return <MeView />;
}
