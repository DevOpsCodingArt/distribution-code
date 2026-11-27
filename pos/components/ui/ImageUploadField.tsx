"use client";

import Image from "next/image";
import { useRef, useState, type ReactElement } from "react";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import type { MediaCategory } from "@/lib/storage/types";
import {
  type CompletedMediaUpload,
  deleteUploadedMediaKey,
  formatByteSize,
  runDirectImageUploadFlow,
  type UploadLifecycleStage,
} from "@/lib/storage/upload-client";

interface ImageUploadFieldProps {
  id: string;
  label: string;
  category: MediaCategory;
  value: string | null;
  onChange: (nextObjectKey: string | null) => void;
  pendingFile?: File | null;
  onFileSelect?: (nextFile: File | null) => void;
  onBusyChange?: (busy: boolean) => void;
  helperText?: string;
  disabled?: boolean;
  captureEnvironment?: boolean;
}

const BUSY_STAGES = new Set<UploadLifecycleStage>([
  "COMPRESSING",
  "PRESIGNING",
  "UPLOADING",
  "CONFIRMING",
]);

function getStageText(stage: UploadLifecycleStage, pct: number): string {
  if (stage === "COMPRESSING") return "Compressing image to WebP...";
  if (stage === "PRESIGNING") return "Requesting signed bucket URL...";
  if (stage === "UPLOADING") return `Uploading directly to bucket (${pct}%)...`;
  if (stage === "CONFIRMING") return "Verifying stored image signature...";
  return "";
}

function UploadPreviewRow({
  previewUrl,
  label,
  pendingFile,
  lastUpload,
  value,
}: {
  previewUrl: string;
  label: string;
  pendingFile: File | null;
  lastUpload: CompletedMediaUpload | null;
  value: string | null;
}): ReactElement {
  return (
    <div className="flex items-center gap-3 pt-1">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded border border-border bg-background">
        <Image unoptimized src={previewUrl} alt={label} width={56} height={56} className="h-full w-full object-cover" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        {pendingFile ? (
          <>
            <div className="inline-flex items-center gap-1.5 rounded border border-info/30 bg-info/10 px-2 py-0.5 text-[11px] font-semibold text-info">
              <span>Ready to upload on submit · {formatByteSize(pendingFile.size)}</span>
            </div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">{pendingFile.name}</div>
          </>
        ) : lastUpload ? (
          <>
            <div className="inline-flex items-center gap-1.5 rounded border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
              <span>
                Verified in bucket · {formatByteSize(lastUpload.compression.originalBytes)} →{" "}
                {formatByteSize(lastUpload.receipt.verifiedBytes)} ({lastUpload.receipt.contentType})
              </span>
            </div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">{value}</div>
          </>
        ) : (
          <>
            <div className="text-[11px] font-medium text-muted-foreground">Stored image attached</div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">{value}</div>
          </>
        )}
      </div>
    </div>
  );
}

export function ImageUploadField({
  id,
  label,
  category,
  value,
  onChange,
  pendingFile = null,
  onFileSelect,
  onBusyChange,
  helperText,
  disabled = false,
  captureEnvironment = false,
}: ImageUploadFieldProps): ReactElement {
  const [stage, setStage] = useState<UploadLifecycleStage>("IDLE");
  const [progressPct, setProgressPct] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [lastUpload, setLastUpload] = useState<CompletedMediaUpload | null>(null);
  const [localPreview, setLocalPreview] = useState<{ file: File; url: string } | null>(null);
  const unsavedKeyRef = useRef<string | null>(null);

  const isBusy = BUSY_STAGES.has(stage);
  const activePendingPreview =
    pendingFile && localPreview?.file === pendingFile ? localPreview.url : null;
  const previewUrl = activePendingPreview || (value ? buildMediaViewUrl(value) : "");
  const hasAttachment = Boolean(value || pendingFile);

  function updateStage(next: UploadLifecycleStage): void {
    setStage(next);
    onBusyChange?.(BUSY_STAGES.has(next));
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (onFileSelect) {
      setErrorText(null);
      setLastUpload(null);
      updateStage("IDLE");
      onFileSelect(file);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setLocalPreview({ file, url: reader.result });
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    void runDirectImageUploadFlow({
      file,
      category,
      previousUnsavedKey: unsavedKeyRef.current,
      setStage: updateStage,
      setProgressPct,
      setErrorText,
      onSuccess: (res) => {
        setLastUpload(res);
        unsavedKeyRef.current = res.receipt.objectKey;
        onChange(res.receipt.objectKey);
      },
    });
  }

  function handleRemove(): void {
    setLocalPreview(null);
    if (onFileSelect) {
      onFileSelect(null);
    }
    if (unsavedKeyRef.current) {
      void deleteUploadedMediaKey(unsavedKeyRef.current);
      unsavedKeyRef.current = null;
    }
    setLastUpload(null);
    updateStage("IDLE");
    setErrorText(null);
    onChange(null);
  }

  return (
    <div className="rounded border border-border bg-card-subtle p-3 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label htmlFor={id} className="block font-semibold text-foreground">
            {label}
          </label>
          {helperText ? <p className="text-[11px] text-muted-foreground">{helperText}</p> : null}
        </div>

        <div className="flex items-center gap-2">
          <input
            id={id}
            type="file"
            accept="image/webp,image/jpeg,image/png"
            capture={captureEnvironment ? "environment" : undefined}
            disabled={disabled || isBusy}
            onChange={handleFileChange}
            className="text-[11px] file:mr-2 file:rounded file:border-0 file:bg-primary file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-primary-foreground hover:file:opacity-90 disabled:opacity-50"
          />
          {hasAttachment ? (
            <button
              type="button"
              disabled={disabled || isBusy}
              onClick={handleRemove}
              className="rounded border border-border bg-card px-2 py-1 text-[11px] font-semibold text-destructive hover:bg-muted disabled:opacity-50"
            >
              Remove
            </button>
          ) : null}
        </div>
      </div>

      {isBusy ? (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-info">
            <span>{getStageText(stage, progressPct)}</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${Math.max(8, progressPct)}%` }}
            />
          </div>
        </div>
      ) : null}

      {errorText ? (
        <div className="rounded border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] font-medium text-destructive">
          {errorText}
        </div>
      ) : null}

      {previewUrl ? (
        <UploadPreviewRow
          previewUrl={previewUrl}
          label={label}
          pendingFile={pendingFile}
          lastUpload={lastUpload}
          value={value}
        />
      ) : null}
    </div>
  );
}
