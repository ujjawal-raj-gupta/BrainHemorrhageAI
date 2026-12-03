"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { setRunCompleteHandler } from "@/components/site/start-run";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function RunKeeper() {
  const phase = useWorkspaceStore((s) => s.phase);
  const router = useRouter();

  useEffect(() => {
    setRunCompleteHandler(() => router.push("/report"));
    return () => setRunCompleteHandler(null);
  }, [router]);

  useEffect(() => {
    if (phase !== "running") return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [phase]);

  return null;
}

