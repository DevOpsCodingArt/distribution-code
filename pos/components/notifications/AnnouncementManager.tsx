"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactElement } from "react";
import { refreshBellNow } from "@/lib/notifications/bell-store";
import type {
  AnnouncementAudience,
  AnnouncementItemDto,
  AnnouncementRecipientOptionDto,
  NotificationSeverity,
} from "@/lib/notifications/types";
import { toast } from "@/lib/ui/toast";

interface AnnouncementManagerProps {
  initialAnnouncements: AnnouncementItemDto[];
  initialRecipients?: AnnouncementRecipientOptionDto[];
}

type DurationPreset = "30M" | "2H" | "6H" | "24H" | "3D" | "7D" | "CUSTOM" | "FOREVER";

const DURATION_PRESETS: ReadonlyArray<{ id: DurationPreset; label: string; minutes?: number }> = [
  { id: "30M", label: "30m", minutes: 30 },
  { id: "2H", label: "2h", minutes: 120 },
  { id: "6H", label: "6h", minutes: 360 },
  { id: "24H", label: "24h", minutes: 1440 },
  { id: "3D", label: "3 Days", minutes: 4320 },
  { id: "7D", label: "7 Days", minutes: 10080 },
  { id: "CUSTOM", label: "Custom" },
  { id: "FOREVER", label: "Until Paused" },
];

const QUICK_LINKS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "No Click Link", value: "" },
  { label: "Executive Dashboard (/company)", value: "/company" },
  { label: "Sales & POS (/company/sales)", value: "/company/sales" },
  { label: "Inventory & Stock (/company/inventory)", value: "/company/inventory" },
  { label: "Party Khata (/company/khata)", value: "/company/khata" },
  { label: "Finance & Treasury (/company/finance)", value: "/company/finance" },
  { label: "Access Control & Approvals (/company/rbac?tab=APPROVALS)", value: "/company/rbac?tab=APPROVALS" },
  { label: "Customer Portal Orders (/portal/orders)", value: "/portal/orders" },
  { label: "Customer Portal Khata (/portal/khata)", value: "/portal/khata" },
];

function formatWindowSummary(item: AnnouncementItemDto): { status: "LIVE" | "SCHEDULED" | "EXPIRED" | "PAUSED"; detail: string } {
  if (!item.isActive) return { status: "PAUSED", detail: "Paused manually" };
  const now = Date.now();
  const startMs = item.startsAt ? new Date(item.startsAt).getTime() : null;
  const endMs = item.endsAt ? new Date(item.endsAt).getTime() : null;
  if (startMs && startMs > now) {
    return { status: "SCHEDULED", detail: `Starts ${new Date(startMs).toLocaleString()}` };
  }
  if (endMs && endMs <= now) {
    return { status: "EXPIRED", detail: `Ended ${new Date(endMs).toLocaleString()}` };
  }
  if (endMs) {
    const mins = Math.max(1, Math.round((endMs - now) / 60_000));
    const rem = mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 1440)}d`;
    return { status: "LIVE", detail: `Ends in ${rem}` };
  }
  return { status: "LIVE", detail: "Active until paused" };
}

export function AnnouncementManager({
  initialAnnouncements,
  initialRecipients = [],
}: AnnouncementManagerProps): ReactElement {
  const router = useRouter();
  const idPrefix = useId();

  const [items, setItems] = useState<AnnouncementItemDto[]>(initialAnnouncements);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState<NotificationSeverity>("WARNING");
  const [audience, setAudience] = useState<AnnouncementAudience>("SELECTED_USERS");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [recipientFilter, setRecipientFilter] = useState<"ALL" | "STAFF" | "CUSTOMER">("ALL");
  const [durationPreset, setDurationPreset] = useState<DurationPreset>("24H");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [isDismissible, setIsDismissible] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const recipientMap = new Map(initialRecipients.map((r) => [r.userId, r]));
  const rq = recipientSearch.trim().toLowerCase();
  const filteredRecipients = initialRecipients.filter((r) => {
    if (recipientFilter !== "ALL" && r.kind !== recipientFilter) return false;
    if (!rq) return true;
    return r.label.toLowerCase().includes(rq) || r.sublabel.toLowerCase().includes(rq);
  });

  function toggleRecipient(userId: string): void {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handlePublish(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (isSubmitting) return;
    if (audience === "SELECTED_USERS" && selectedUserIds.length === 0) {
      toast.error("Select at least one staff member or customer.");
      return;
    }

    const preset = DURATION_PRESETS.find((p) => p.id === durationPreset);
    const body: Record<string, unknown> = {
      title,
      message,
      severity,
      audience,
      targetUserIds: audience === "SELECTED_USERS" ? selectedUserIds : [],
      actionUrl: actionUrl || null,
      isDismissible,
      durationMinutes: preset?.minutes ?? null,
      startsAt: durationPreset === "CUSTOM" && startsAt ? new Date(startsAt).toISOString() : null,
      endsAt: durationPreset === "CUSTOM" && endsAt ? new Date(endsAt).toISOString() : null,
    };

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        data?: AnnouncementItemDto | null;
        error?: { message?: string } | null;
      } | null;

      if (!response.ok || !json?.success || !json.data) {
        toast.error(json?.error?.message ?? "Failed to publish notice.");
        return;
      }

      const enriched: AnnouncementItemDto = {
        ...json.data,
        targetRecipients:
          audience === "SELECTED_USERS"
            ? selectedUserIds.map((id) => recipientMap.get(id)).filter((r): r is AnnouncementRecipientOptionDto => Boolean(r))
            : [],
      };
      setItems((prev) => [enriched, ...prev]);
      setTitle("");
      setMessage("");
      setSelectedUserIds([]);
      setActionUrl("");
      toast.success("Notice published.");
      refreshBellNow(true);
      router.refresh();
    } catch {
      toast.error("Network error while publishing notice.");
    } finally {
      setIsSubmitting(false);
    }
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
        toast.error("Failed to update notice.");
        return;
      }
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, isActive: nextActive } : row)));
      toast.success(nextActive ? "Notice resumed." : "Notice paused.");
      refreshBellNow(true);
      router.refresh();
    } catch {
      toast.error("Network error while updating notice.");
    }
  }

  async function handleDelete(item: AnnouncementItemDto): Promise<void> {
    try {
      const res = await fetch(`/api/announcements/${item.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Failed to delete notice.");
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      toast.success("Notice deleted.");
      refreshBellNow(true);
      router.refresh();
    } catch {
      toast.error("Network error while deleting notice.");
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <form
        onSubmit={(e) => void handlePublish(e)}
        className="lg:col-span-5 p-4 sm:p-5 rounded-2xl border border-border bg-card space-y-3.5"
      >
        <div>
          <h2 className="text-sm font-bold text-foreground">Send Ticker Notice / Direct Alert</h2>
          <p className="text-xs text-muted-foreground">
            Broadcast to everyone or target 1 individual or multiple staff/customers for a chosen duration.
          </p>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-title`} className="block text-xs font-semibold text-foreground mb-1">
            Badge Title *
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            required
            maxLength={100}
            placeholder="e.g. Shift Reminder / Credit Alert"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-10 w-full px-3 py-1.5 text-xs rounded-xl border border-input bg-input-background text-foreground"
          />
        </div>

        <div>
          <label htmlFor={`${idPrefix}-message`} className="block text-xs font-semibold text-foreground mb-1">
            Message *
          </label>
          <textarea
            id={`${idPrefix}-message`}
            required
            rows={3}
            placeholder="Write the message to show in the top ticker bar..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-input bg-input-background text-foreground"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${idPrefix}-sev`} className="block text-xs font-semibold text-foreground mb-1">
              Severity
            </label>
            <select
              id={`${idPrefix}-sev`}
              value={severity}
              onChange={(e) => setSeverity(e.target.value as NotificationSeverity)}
              className="min-h-10 w-full px-2.5 text-xs rounded-xl border border-input bg-input-background text-foreground"
            >
              <option value="INFO">Info (Brand)</option>
              <option value="WARNING">Warning (Amber)</option>
              <option value="URGENT">Urgent (Locked)</option>
              <option value="CRITICAL">Critical (Locked)</option>
            </select>
          </div>

          <div>
            <label htmlFor={`${idPrefix}-aud`} className="block text-xs font-semibold text-foreground mb-1">
              Recipients
            </label>
            <select
              id={`${idPrefix}-aud`}
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
              className="min-h-10 w-full px-2.5 text-xs rounded-xl border border-input bg-input-background text-foreground"
            >
              <option value="ALL_USERS">All Users</option>
              <option value="COMPANY_STAFF_ONLY">All Staff</option>
              <option value="CUSTOMERS_ONLY">All Customers</option>
              <option value="SELECTED_USERS">Specific People (1 or Many)</option>
            </select>
          </div>
        </div>

        {audience === "SELECTED_USERS" && (
          <div className="rounded-xl border border-border bg-card-subtle p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-foreground">
                Pick Recipients ({selectedUserIds.length} selected)
              </span>
              <div className="flex items-center gap-1 text-[10.5px] font-semibold">
                {(["ALL", "STAFF", "CUSTOMER"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRecipientFilter(f)}
                    className={`rounded-md border px-2 py-0.5 cursor-pointer ${
                      recipientFilter === f
                        ? "border-primary bg-primary-subtle text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {f === "ALL" ? "All" : f === "STAFF" ? "Staff" : "Customers"}
                  </button>
                ))}
              </div>
            </div>

            {selectedUserIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedUserIds.map((uid) => {
                  const r = recipientMap.get(uid);
                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() => toggleRecipient(uid)}
                      className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary-subtle px-2.5 py-0.5 text-[11px] font-semibold text-primary cursor-pointer"
                    >
                      <span>{r?.label ?? uid.slice(0, 8)}</span>
                      <span>×</span>
                    </button>
                  );
                })}
              </div>
            )}

            <input
              type="search"
              aria-label="Search recipients"
              value={recipientSearch}
              onChange={(e) => setRecipientSearch(e.target.value)}
              placeholder="Search staff or customer..."
              className="w-full rounded-lg border border-input bg-card px-2.5 py-1.5 text-xs text-foreground"
            />

            <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
              {filteredRecipients.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-muted-foreground">No matching users.</p>
              ) : (
                filteredRecipients.map((r) => {
                  const checked = selectedUserIds.includes(r.userId);
                  return (
                    <label
                      key={r.userId}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                        checked ? "border-primary/50 bg-card" : "border-transparent hover:bg-card"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRecipient(r.userId)}
                        className="accent-primary"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        <strong className="text-foreground">{r.label}</strong>{" "}
                        <span className="text-[10.5px] text-muted-foreground">· {r.sublabel}</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-foreground">Display Duration</span>
          <div className="flex flex-wrap gap-1.5">
            {DURATION_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDurationPreset(p.id)}
                className={`min-h-8 rounded-lg border px-2.5 text-[11px] font-semibold cursor-pointer ${
                  durationPreset === p.id
                    ? "border-primary bg-primary-subtle text-primary"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {durationPreset === "CUSTOM" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
              <div>
                <label htmlFor={`${idPrefix}-start`} className="block text-[11px] text-muted-foreground mb-0.5">
                  Starts At (optional)
                </label>
                <input
                  id={`${idPrefix}-start`}
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="min-h-9 w-full rounded-lg border border-input bg-input-background px-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label htmlFor={`${idPrefix}-end`} className="block text-[11px] text-muted-foreground mb-0.5">
                  Ends At *
                </label>
                <input
                  id={`${idPrefix}-end`}
                  type="datetime-local"
                  required
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="min-h-9 w-full rounded-lg border border-input bg-input-background px-2 text-xs text-foreground"
                />
              </div>
            </div>
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-link`} className="block text-xs font-semibold text-foreground mb-1">
            Optional Click Destination
          </label>
          <select
            id={`${idPrefix}-link`}
            value={actionUrl}
            onChange={(e) => setActionUrl(e.target.value)}
            className="min-h-10 w-full px-2.5 text-xs rounded-xl border border-input bg-input-background text-foreground"
          >
            {QUICK_LINKS.map((ql) => (
              <option key={ql.value} value={ql.value}>
                {ql.label}
              </option>
            ))}
          </select>
        </div>

        {(severity === "INFO" || severity === "WARNING") && (
          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={isDismissible}
              onChange={(e) => setIsDismissible(e.target.checked)}
              className="accent-primary"
            />
            <span>Allow recipients to dismiss notice</span>
          </label>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="min-h-10 w-full py-2 px-4 rounded-xl text-xs font-semibold bg-primary hover:bg-primary-hover text-primary-foreground disabled:opacity-60 cursor-pointer"
        >
          {isSubmitting ? "Publishing..." : "Publish Notice"}
        </button>
      </form>

      <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl border border-border bg-card space-y-3">
        <h2 className="text-sm font-bold text-foreground">
          Published Notices ({items.length})
        </h2>

        <div className="divide-y divide-border">
          {items.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No announcements published yet.
            </p>
          ) : (
            items.map((item) => {
              const win = formatWindowSummary(item);
              const statusTone =
                win.status === "LIVE"
                  ? "border-success-border bg-success-subtle text-success"
                  : win.status === "SCHEDULED"
                    ? "border-info-border bg-info-subtle text-info"
                    : "border-border bg-muted text-muted-foreground";
              const targetSummary =
                item.audience === "SELECTED_USERS"
                  ? (item.targetRecipients?.length ?? 0) > 0
                    ? `Direct: ${item.targetRecipients!.map((r) => r.label).join(", ")}`
                    : `Direct (${item.targetUserIds?.length ?? 0} people)`
                  : item.audience.replace(/_/g, " ");

              return (
                <div key={item.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-foreground">{item.title}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusTone}`}>
                        {win.status}
                      </span>
                      <span className="rounded-full border border-border bg-card-subtle px-2 py-0.5 font-mono text-[10px] text-foreground">
                        {item.severity}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{item.message}</p>
                    <p className="text-[11px] text-muted-foreground">
                      <strong className="text-foreground">{targetSummary}</strong> · {win.detail}
                      {item.actionUrl ? ` · Link: ${item.actionUrl}` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(item)}
                      className="min-h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground hover:bg-card-subtle cursor-pointer"
                    >
                      {item.isActive ? "Pause" : "Resume"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      className="min-h-8 rounded-lg border border-destructive-border bg-destructive-subtle px-2.5 text-xs font-semibold text-destructive cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
