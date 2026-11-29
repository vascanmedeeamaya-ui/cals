import type { Metadata } from "next";
import { ResetPasswordView } from "./ResetPasswordView";

export const metadata: Metadata = { title: "New password" };

export default function ResetPasswordPage() {
  return <ResetPasswordView />;
}
