import type { Metadata } from "next";

import { RunningPage } from "@/components/site/running-page";

export const metadata: Metadata = { title: "Running" };

export default function Page() {
  return <RunningPage />;
}
