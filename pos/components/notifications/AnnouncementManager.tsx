"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactElement } from "react";
import { refreshBellNow } from "@/lib/notifications/bell-store";
import type {
  AnnouncementAudience,
  AnnouncementItemDto,
  NotificationSeverity,
} from "@/lib/notifications/types";
import { toast } from "@/lib/ui/toast";

interface AnnouncementManagerProps {
  initialAnnouncements: AnnouncementItemDto[];
}

async function publishAnnouncementApi(payload: {
  title: string;
  message: string;
  severity: NotificationSeverity;
  audience: AnnouncementAudience;
  isDismissible: boolean;
}): Promise<{ ok: true; item: AnnouncementItemDto } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const errJson = (await response.json().catch(() => null)) as {
        error?: { message?: string } | null;
      } | null;
      return { ok: false, error: errJson?.error?.message ?? "Failed to publish ticker." };
    }
    const json = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: AnnouncementItemDto | null;
      error?: { message?: string } | null;
    } | null;
    if (!json?.success || !json.data) {
      return { ok: false, error: json?.error?.message ?? "Failed to publish ticker." };
    }
    return { ok: true, item: json.data };
  } catch {
    return { ok: false, error: "Network error while publishing announcement." };
  }
}

export function AnnouncementManager({
  initialAnnouncements,
}: AnnouncementManagerProps): ReactElement {
  const router = useRouter();
  const idPrefix = useId();

  const [items, setItems] =
    useState<AnnouncementItemDto[]>(initialAnnouncements);
  const [title, setTitle] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [severity, setSeverity] = useState<NotificationSeverity>("WARNING");
  const [audience, setAudience] = useState<AnnouncementAudience>("ALL_USERS");
  const [isDismissible, setIsDismissible] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  async function handlePublish(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    const result = await publishAnnouncementApi({
      title,
      message,
      severity,
      audience,
      isDismissible,
    });
    setIsSubmitting(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    setItems((prev) => [result.item, ...prev]);
    setTitle("");
    setMessage("");
    toast.success("Ticker announcement published.");
    refreshBellNow(true);
    router.refresh();
  }

  async function handleToggleActive(item: AnnouncementItemDto): Promise<void> {
    const nextActive = !item.isActive;
    try {
      const res = await fetch(`/api/announcements/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      if (!res.ok) {
        toast.error("Failed to update announcement status.");
        return;
      }
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, isActive: nextActive } : row
        )
      );
      toast.success(nextActive ? "Ticker announcement activated." : "Ticker announcement paused.");
      refreshBellNow(true);
      router.refresh();
    } catch {
      toast.error("Network error while updating announcement.");
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form
        onSubmit={handlePublish}
        className="lg:col-span-5 p-5 rounded-sm border border-border bg-card space-y-3"
      >
        <h2 className="text-sm font-semibold text-foreground">
          Publish Scrolling Ticker Notice
        </h2>
        <p className="text-xs text-muted-foreground">
          Displays in the right-to-left top marquee bar across selected users.
        </p>

        <div>
          <label
            htmlFor={`${idPrefix}-title`}
            className="block text-xs font-medium text-foreground mb-1"
          >
            Short Badge Title
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            required
            maxLength={100}
            placeholder="e.g. Scheduled Maintenance"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-sm border border-input bg-input-background text-foreground"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-message`}
            className="block text-xs font-medium text-foreground mb-1"
          >
            Scrolling Ticker Message
          </label>
          <textarea
            id={`${idPrefix}-message`}
            required
            rows={3}
            placeholder="e.g. Server maintenance tonight 11:30 PM - 12:00 AM. Save pending POS bills early."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-sm border border-input bg-input-background text-foreground"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${idPrefix}-severity`}
              className="block text-xs font-medium text-foreground mb-1"
            >
              Severity
            </label>
            <select
              id={`${idPrefix}-severity`}
              value={severity}
              onChange={(e) =>
                setSeverity(e.target.value as NotificationSeverity)
              }
              className="w-full px-2.5 py-2 text-xs rounded-sm border border-input bg-input-background text-foreground"
            >
              <option value="INFO">Info (Brand)</option>
              <option value="WARNING">Warning (Amber)</option>
              <option value="URGENT">Urgent (Locked)</option>
              <option value="CRITICAL">Critical (Locked)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-audience`}
              className="block text-xs font-medium text-foreground mb-1"
            >
              Audience
            </label>
            <select
              id={`${idPrefix}-audience`}
              value={audience}
              onChange={(e) =>
                setAudience(e.target.value as AnnouncementAudience)
              }
              className="w-full px-2.5 py-2 text-xs rounded-sm border border-input bg-input-background text-foreground"
            >
              <option value="ALL_USERS">All Users</option>
              <option value="COMPANY_STAFF_ONLY">Staff Only</option>
              <option value="CUSTOMERS_ONLY">Customers Only</option>
            </select>
          </div>
        </div>

        {severity === "INFO" || severity === "WARNING" ? (
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isDismissible}
              onChange={(e) => setIsDismissible(e.target.checked)}
              className="accent-primary"
            />
            <span>Allow users to dismiss notice</span>
          </label>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-2 px-4 rounded-sm text-xs font-semibold bg-primary hover:bg-primary-hover text-primary-foreground disabled:opacity-60 cursor-pointer"
        >
          {isSubmitting ? "Publishing..." : "Publish Ticker Notice"}
        </button>
      </form>

      <div className="lg:col-span-7 p-5 rounded-sm border border-border bg-card space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Recent Ticker Notices ({items.length})
        </h2>

        <div className="divide-y divide-border">
          {items.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">
              No announcements published yet.
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="py-3 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-xs text-[10px] font-mono border border-border bg-card-subtle text-foreground">
                      {item.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded-xs text-[10px] font-mono border border-border bg-card-subtle text-muted-foreground">
                      {item.audience}
                    </span>
                    <span className="text-xs font-semibold text-foreground">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {item.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleActive(item)}
                  className={`px-2.5 py-1 rounded-xs text-xs font-medium border cursor-pointer ${item.isActive
                    ? "border-destructive text-destructive hover:bg-destructive/10"
                    : "border-border text-foreground hover:bg-card-subtle"
                    }`}
                >
                  {item.isActive ? "Pause" : "Activate"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
