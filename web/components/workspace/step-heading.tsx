import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export function StepHeading({ step, title, done }: { step: number; title: string; done?: boolean }) {
  return (
    <h3 className="mb-3 flex items-center gap-2.5 font-sans text-[0.95rem] font-semibold tracking-normal">
      <span
        className={cn(
          "flex size-6 items-center justify-center rounded-full border text-xs tabular transition-colors duration-200",
          done ? "border-primary bg-primary text-primary-foreground" : "border-border-strong text-muted-foreground",
        )}
        aria-hidden
      >
        {done ? <Check className="size-3.5" aria-hidden /> : step}
      </span>
      {title}
    </h3>
  );
}
