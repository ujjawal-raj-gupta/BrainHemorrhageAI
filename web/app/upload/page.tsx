import type { Metadata } from "next";

import { UploadPage } from "@/components/site/upload-page";

export const metadata: Metadata = { title: "Upload a scan" };

export default function Page() {
  return <UploadPage />;
}
