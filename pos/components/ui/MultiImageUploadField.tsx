"use client";

import Image from "next/image";
import { useState, type ReactElement } from "react";
import { buildMediaViewUrl } from "@/lib/storage/preset-catalog";
import type { MediaCategory } from "@/lib/storage/types";
import {
  deleteUploadedMediaKey,
  runDirectImageUploadFlow,
  type UploadLifecycleStage,
} from "@/lib/storage/upload-client";

interface MultiImageUploadFieldProps {
  id: string;
  label: string;
  category: MediaCategory;
  value: string[];
  onChange: (nextKeys: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
  maxFiles?: number;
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

export function MultiImageUploadField({
  id,
  label,
  category,
  value,
  onChange,
  onBusyChange,
  maxFiles = 5,
  helperText,
  disabled = false,
  captureEnvironment = false,
}: MultiImageUploadFieldProps): ReactElement {
  const [stage, setStage] = useState<UploadLifecycleStage>("IDLE");
  const [progressPct, setProgressPct] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);
  const isBusy = BUSY_STAGES.has(stage);

  function updateStage(next: UploadLifecycleStage): void {
    setStage(next);
    onBusyChange?.(BUSY_STAGES.has(next));
  }

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (value.length >= maxFiles) {
      setErrorText(`Maximum ${maxFiles} photos allowed.`);
      return;
    }

    void runDirectImageUploadFlow({
      file,
      category,
      previousUnsavedKey: null,
      setStage: updateStage,
      setProgressPct,
      setErrorText,
      onSuccess: (res) => {
        onChange([...value, res.receipt.objectKey]);
      },
    });
  }

  function handleRemoveKey(keyToRemove: string): void {
    void deleteUploadedMediaKey(keyToRemove);
    onChange(value.filter((k) => k !== keyToRemove));
  }

  return (
    <div className="rounded border border-border bg-card-subtle p-3 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label htmlFor={id} className="block font-semibold text-foreground">
            {label} ({value.length}/{maxFiles})
          </label>
          {helperText ? <p className="text-[11px] text-muted-foreground">{helperText}</p> : null}
        </div>
        <input
          id={id}
          type="file"
          accept="image/webp,image/jpeg,image/png"
          capture={captureEnvironment ? "environment" : undefined}
          disabled={disabled || isBusy || value.length >= maxFiles}
          onChange={handleFilePick}
          className="text-[11px] file:mr-2 file:rounded file:border-0 file:bg-primary file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-primary-foreground hover:file:opacity-90 disabled:opacity-50"
        />
      </div>

      {isBusy ? (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-info">
            <span>Uploading photo...</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.max(8, progressPct)}%` }} />
          </div>
        </div>
      ) : null}

      {errorText ? (
        <div className="rounded border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] font-medium text-destructive">
          {errorText}
        </div>
      ) : null}

      {value.length > 0 ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {value.map((key) => (
            <div key={key} className="flex items-center gap-1.5 rounded border border-border bg-background p-1">
              <Image
                unoptimized
                src={buildMediaViewUrl(key)}
                alt={label}
                width={40}
                height={40}
                className="h-10 w-10 rounded object-cover"
              />
              <button
                type="button"
                disabled={disabled || isBusy}
                onClick={() => handleRemoveKey(key)}
                aria-label={`Remove uploaded evidence ${key}`}
                className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-destructive hover:bg-muted disabled:opacity-50"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
