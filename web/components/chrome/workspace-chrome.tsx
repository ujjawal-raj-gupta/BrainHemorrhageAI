"use client";

import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";

import { ThemeToggle } from "@/components/ui/theme-toggle";
import { getHealth } from "@/lib/api";
import { APP_NAME, RESEARCH_STATUS_SHORT } from "@/lib/constants";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "#analyze", label: "Analyse a scan" },
  { href: "#published", label: "Published results" },
  { href: "#external", label: "External check" },
  { href: "#learn", label: "Methods" },
] as const;

function ApiStatus() {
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
      ? "Checking API"
      : "API offline";

  return (
    <span
      className="inline-flex items-center gap-2 text-xs text-muted-foreground"
      role="status"
      aria-live="polite"
      title={label}
    >
      <span className="relative flex size-2">
        {online ? (
          <span className="absolute inset-0 animate-ping rounded-full bg-success/60 [animation-iteration-count:3]" />
        ) : null}
        <span
          className={cn(
            "relative size-2 rounded-full",
            online ? "bg-success" : health.isLoading ? "bg-warning" : "bg-danger",
          )}
        />
      </span>
      <span className="hidden sm:inline">{label}</span>
    </span>
  );
}

export function WorkspaceChrome() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="flex items-center gap-2.5" aria-label={`${APP_NAME} home`}>
          <svg viewBox="0 0 24 24" className="size-6 text-primary" aria-hidden>
            <ellipse cx="12" cy="12.5" rx="8" ry="9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M12 3.5v18" stroke="currentColor" strokeWidth="1" opacity="0.5" />
            <path d="M7.2 10.5c1.4-1.3 3.3-1.1 4.1.6-.9 1.6-3 1.8-4.1.6Z" fill="#ff0000" opacity="0.85" />
          </svg>
          <span className="font-serif text-[1.05rem] font-semibold tracking-tight">{APP_NAME}</span>
        </a>

        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <ApiStatus />
          <ThemeToggle />
        </div>
      </div>

      <div className="border-t border-disclaimer-border/50 bg-disclaimer text-disclaimer-foreground">
        <p className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-1.5 text-xs font-medium sm:px-6 sm:text-[0.8125rem]">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          {RESEARCH_STATUS_SHORT}
        </p>
      </div>
    </header>
  );
}
