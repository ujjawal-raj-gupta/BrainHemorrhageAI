"use client";

import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";

import { ThemeToggle } from "@/components/ui/theme-toggle";
import { getHealth } from "@/lib/api";
import { APP_NAME, RESEARCH_STATUS_SHORT } from "@/lib/constants";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#analyze", label: "Analyse a Scan" },
  { href: "#published", label: "Published Results" },
  { href: "#external", label: "External Check" },
  { href: "#learn", label: "Methods" },
] as const;

function Mark() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-primary" aria-hidden>
      <ellipse cx="12" cy="12.5" rx="8" ry="9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 3.5v18" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      <path d="M7.2 10.5c1.4-1.3 3.3-1.1 4.1.6-.9 1.6-3 1.8-4.1.6Z" fill="#ff0000" opacity="0.85" />
    </svg>
  );
}

function ApiStatus({ compact = false }: { compact?: boolean }) {
  const health = useQuery({
    queryKey: queryKeys.health,
    queryFn: getHealth,
    refetchInterval: 30_000,
    retry: 1,
  });
  const online = health.isSuccess && health.data.status === "ok";
  const label = online
    ? `API online, ${health.data?.device ?? "unknown device"}`
    : health.isLoading
      ? "Checking API…"
      : "API offline";

  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-xs text-muted-foreground" role="status" aria-live="polite" title={label}>
      <span className="relative flex size-2 shrink-0">
        {online ? <span className="absolute inset-0 animate-ping rounded-full bg-success/60 motion-reduce:hidden [animation-iteration-count:3]" /> : null}
        <span
          className={cn(
            "relative size-2 rounded-full",
            online ? "bg-success" : health.isLoading ? "bg-warning" : "bg-danger",
          )}
        />
      </span>
      {compact ? null : <span className="truncate">{label}</span>}
    </span>
  );
}

function DisclaimerLine() {
  return (
    <p className="flex items-start gap-2 text-[11px] leading-snug text-disclaimer-foreground">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{RESEARCH_STATUS_SHORT}</span>
    </p>
  );
}

export function WorkspaceChrome() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border bg-surface pt-[env(safe-area-inset-top)] md:hidden">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <a href="#top" className="flex min-w-0 items-center gap-2" aria-label={`${APP_NAME} home`}>
            <Mark />
            <span translate="no" className="truncate text-sm font-semibold">
              {APP_NAME}
            </span>
          </a>
          <div className="flex items-center gap-2">
            <ApiStatus compact />
            <ThemeToggle />
          </div>
        </div>
        <nav aria-label="Sections" className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="border-t border-disclaimer-border/50 bg-disclaimer px-4 py-1.5">
          <DisclaimerLine />
        </div>
      </header>

      <aside className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-56 shrink-0 flex-col border-r border-border bg-surface-muted/50 md:flex">
        <a href="#top" className="flex items-center gap-2.5 px-5 pb-2 pt-6" aria-label={`${APP_NAME} home`}>
          <Mark />
          <span translate="no" className="text-[0.95rem] font-semibold tracking-tight">
            {APP_NAME}
          </span>
        </a>
        <nav aria-label="Sections" className="mt-4 flex flex-1 flex-col gap-1 px-3">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-xl px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="space-y-3 border-t border-border px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <ApiStatus />
            <ThemeToggle />
          </div>
          <div className="rounded-xl border border-disclaimer-border/50 bg-disclaimer px-3 py-2">
            <DisclaimerLine />
          </div>
        </div>
      </aside>
    </>
  );
}
