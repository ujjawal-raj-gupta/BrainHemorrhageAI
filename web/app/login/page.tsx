import type { Metadata } from "next";

import { LoginPage } from "@/components/site/login-page";

export const metadata: Metadata = { title: "Login" };

export default function Page() {
  return <LoginPage />;
}
