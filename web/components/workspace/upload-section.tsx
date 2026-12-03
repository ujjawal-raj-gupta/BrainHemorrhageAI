"use client";

import { animated, useTransition } from "@react-spring/web";
import { FileUp, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { StepHeading } from "@/components/workspace/step-heading";
import { formatMegabytes } from "@/lib/format";
import { restrained } from "@/lib/motion/physics";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { cn } from "@/lib/utils";

const ACCEPTED = [".nii", ".nii.gz"];

function isNifti(file: File) {
  const name = file.name.toLowerCase();
  return name.endsWith(".nii") || name.endsWith(".nii.gz");
}

export function UploadSection() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileName = useWorkspaceStore((s) => s.fileName);
  const fileSize = useWorkspaceStore((s) => s.fileSize);
  const setFile = useWorkspaceStore((s) => s.setFile);
  const locked = useWorkspaceStore((s) => s.phase === "running");

  const acceptFile = useCallback(
    (file: File | null) => {
      if (!file) {
        setFile(null);
        setError(null);
        return;
      }
      if (!isNifti(file)) {
        setError(`${file.name} is not a NIfTI file. Choose a .nii or .nii.gz volume.`);
        return;
      }
      setError(null);
      setFile(file);
    },
    [setFile],
  );

  const panel = useTransition(fileName ? "file" : "empty", {
    from: { opacity: 0, y: 8 },
    enter: { opacity: 1, y: 0 },
    leave: { opacity: 0, y: -6 },
    config: restrained,
    exitBeforeEnter: true,
  });

  const alert = useTransition(error, {
    from: { opacity: 0 },
    enter: { opacity: 1 },
    leave: { opacity: 0 },
    config: restrained,
  });

  return (
    <div id="upload">
      <StepHeading step={1} title="Choose a CT Volume" done={Boolean(fileName)} />

      {panel((style, item) =>
        item === "file" ? (
          <animated.div
            style={{ opacity: style.opacity, transform: style.y.to((y) => `translate3d(0, ${y}px, 0)`) }}
            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fileName}</p>
              {fileSize != null ? (
                <p className="text-xs text-muted-foreground tabular">
                  {formatMegabytes(fileSize)}, read in this browser for the preview
                </p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={locked}
              aria-label={`Remove ${fileName}`}
              onClick={() => {
                acceptFile(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
            >
              <X aria-hidden />
            </Button>
          </animated.div>
        ) : (
          <animated.button
            type="button"
            style={{ opacity: style.opacity }}
            onClick={() => inputRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              acceptFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={cn(
              "flex w-full touch-manipulation items-center gap-4 rounded-lg border border-dashed border-border-strong bg-surface px-4 py-5 text-left transition-colors",
              "hover:border-primary hover:bg-primary-subtle/50",
              dragging && "border-primary bg-primary-subtle",
            )}
            aria-describedby="upload-hint"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-subtle text-primary">
              <FileUp className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">
                {dragging ? "Release to use this file" : "Drop a .nii or .nii.gz file, or browse"}
              </span>
              <span id="upload-hint" className="mt-0.5 block break-words text-xs text-muted-foreground">
                Try <code className="rounded bg-surface-muted px-1">data/demo/01_all_classes/all_classes.nii.gz</code>
              </span>
            </span>
          </animated.button>
        ),
      )}

      <input
        ref={inputRef}
        type="file"
        name="ct-volume"
        accept={ACCEPTED.join(",")}
        autoComplete="off"
        className="sr-only"
        tabIndex={-1}
        aria-label="CT volume file"
        onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
      />

      {alert((style, message) =>
        message ? (
          <animated.p style={{ opacity: style.opacity }} className="mt-2 text-sm text-danger" role="alert">
            {message}
          </animated.p>
        ) : null,
      )}
    </div>
  );
}
