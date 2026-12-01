"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FileUp, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { StepHeading } from "@/components/workspace/step-heading";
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

  return (
    <div id="upload" className="scroll-mt-28">
      <StepHeading step={1} title="Choose a CT volume" done={Boolean(fileName)} />

      <AnimatePresence mode="wait" initial={false}>
        {fileName ? (
          <motion.div
            key="file"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fileName}</p>
              {fileSize != null ? (
                <p className="text-xs text-muted-foreground tabular">
                  {(fileSize / (1024 * 1024)).toFixed(1)} MB, read in this browser for the preview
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
              <X />
            </Button>
          </motion.div>
        ) : (
          <motion.button
            key="drop"
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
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
              "flex w-full items-center gap-4 rounded-lg border border-dashed border-border-strong bg-surface px-4 py-5 text-left transition-colors",
              "hover:border-primary hover:bg-primary-subtle/50",
              dragging && "border-primary bg-primary-subtle",
            )}
            aria-describedby="upload-hint"
          >
            <motion.span
              animate={dragging ? { y: -3 } : { y: 0 }}
              className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-subtle text-primary"
            >
              <FileUp className="size-5" />
            </motion.span>
            <span>
              <span className="block text-sm font-medium">
                {dragging ? "Release to use this file" : "Drop a .nii or .nii.gz file, or browse"}
              </span>
              <span id="upload-hint" className="mt-0.5 block text-xs text-muted-foreground">
                Try <code className="rounded bg-surface-muted px-1">data/demo/01_all_classes/all_classes.nii.gz</code>
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-label="CT volume file"
        onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
      />

      <AnimatePresence>
        {error ? (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-2 text-sm text-danger"
            role="alert"
          >
            {error}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
