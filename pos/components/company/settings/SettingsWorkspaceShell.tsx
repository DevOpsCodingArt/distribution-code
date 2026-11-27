"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import { AnnouncementManager } from "@/components/notifications/AnnouncementManager";
import type { SettingsWorkspacePayload } from "@/lib/company/admin/admin-types";
import type { AnnouncementItemDto } from "@/lib/notifications/types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { BrandingRulesPanel } from "./BrandingRulesPanel";
import { CompanyBranchesPanel } from "./CompanyBranchesPanel";
import { ProfileSecurityPanel } from "./ProfileSecurityPanel";

type SettingsTab = "PROFILE" | "COMPANY" | "BRANDING" | "ANNOUNCEMENTS";

export function SettingsWorkspaceShell({
  initialData,
  initialAnnouncements,
}: {
  initialData: SettingsWorkspacePayload;
  initialAnnouncements: AnnouncementItemDto[];
}): ReactElement {
  const router = useRouter();
  const { data, setData } = useWorkspaceQuery({
    apiUrl: ROUTE_API_PREFETCH_MAP["/company/settings"],
    initialData,
  });
  const [announcements, setAnnouncements] = useState<AnnouncementItemDto[]>(() => initialAnnouncements);
  const [announcementsReady, setAnnouncementsReady] = useState<boolean>(() => initialAnnouncements.length > 0);
  const [activeTab, setActiveTab] = useState<SettingsTab>("PROFILE");
  const [busy, setBusy] = useState(false);
  const orgLoadedRef = useRef<boolean>(Boolean(initialData.company));
  const annLoadedRef = useRef<boolean>(initialAnnouncements.length > 0);

  function ensureTabLoaded(tab: SettingsTab): void {
    if ((tab === "COMPANY" || tab === "BRANDING") && !orgLoadedRef.current) {
      orgLoadedRef.current = true;
      void adminApi<SettingsWorkspacePayload>("/api/company/settings?tab=COMPANY")
        .then((s) =>
          setData((prev) => ({
            ...prev,
            company: s.company,
            brand: s.brand,
            branches: s.branches,
            divisions: s.divisions,
          }))
        )
        .catch(() => {
          orgLoadedRef.current = false;
        });
    } else if (tab === "ANNOUNCEMENTS" && !annLoadedRef.current) {
      annLoadedRef.current = true;
      void adminApi<{ announcements: AnnouncementItemDto[] }>("/api/company/settings?tab=ANNOUNCEMENTS")
        .then((res) => {
          setAnnouncements(res.announcements ?? []);
          setAnnouncementsReady(true);
        })
        .catch(() => {
          annLoadedRef.current = false;
        });
    }
  }

  async function refresh(): Promise<void> {
    orgLoadedRef.current = true;
    setData(await adminApi<SettingsWorkspacePayload>("/api/company/settings?tab=ALL"));
    router.refresh();
  }

  async function patchSettings(payload: Record<string, unknown>, successMsg: string): Promise<{ ok: boolean; error?: string }> {
    return runAdminAction(setBusy, async () => {
      await adminApi("/api/company/settings", { method: "PATCH", body: JSON.stringify(payload) });
      await refresh();
      return successMsg;
    });
  }

  async function postSettings(payload: Record<string, unknown>, successMsg: string): Promise<{ ok: boolean; error?: string }> {
    return runAdminAction(setBusy, async () => {
      await adminApi("/api/company/settings", { method: "POST", body: JSON.stringify(payload) });
      await refresh();
      return successMsg;
    });
  }

  function handleRevokeMySession(sessionId: string): void {
    void runAdminAction(setBusy, async () => {
      await adminApi("/api/company/logs", { method: "PATCH", body: JSON.stringify({ sessionId }) });
      await refresh();
      return "Device session revoked.";
    });
  }

  const tabs: Array<{ id: SettingsTab; label: string; visible: boolean }> = [
    { id: "PROFILE", label: "My Profile & Security", visible: true },
    { id: "COMPANY", label: "Company & Branches", visible: data.permissions.canWhiteLabel },
    { id: "BRANDING", label: "White-Label & Rules", visible: data.permissions.canWhiteLabel },
    { id: "ANNOUNCEMENTS", label: "Ticker Announcements", visible: data.permissions.canManageAnnouncements },
  ];

  return (
    <section className="space-y-5">
      <div>
        <h1 className="typo-h1 text-foreground">Account & Organization Settings</h1>
        <p className="text-xs text-muted-foreground">Personal security, multi-branch organization setup, white-label branding, and operational rules.</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-border-subtle bg-card p-1 shadow-sm">
        {tabs.filter((t) => t.visible).map((t) => (
          <button
            key={t.id}
            type="button"
            onMouseEnter={() => ensureTabLoaded(t.id)}
            onClick={() => {
              ensureTabLoaded(t.id);
              setActiveTab(t.id);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeTab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-card-subtle hover:text-foreground"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "PROFILE" && (
        <ProfileSecurityPanel
          profile={data.profile}
          mySessions={data.mySessions}
          busy={busy}
          onSaveProfile={(payload) => patchSettings(payload, "Profile updated.")}
          onChangePassword={(payload) => patchSettings(payload, "Password updated and other sessions revoked.")}
          onRevokeMySession={handleRevokeMySession}
        />
      )}

      {activeTab === "COMPANY" && data.company && (
        <CompanyBranchesPanel
          company={data.company}
          branches={data.branches}
          divisions={data.divisions}
          busy={busy}
          onSaveCompany={(payload) => patchSettings(payload, "Organization profile updated.")}
          onSaveBranch={(payload, isEdit) =>
            isEdit ? patchSettings(payload, "Branch updated.") : postSettings(payload, "Branch added.")
          }
          onCreateDivision={(payload) => postSettings(payload, "Brand division added.")}
        />
      )}

      {activeTab === "BRANDING" && data.company && (
        <BrandingRulesPanel
          company={data.company}
          brand={data.brand}
          busy={busy}
          onSave={(payload) => patchSettings(payload, "White-label branding and operational rules saved.")}
        />
      )}

      {activeTab === "ANNOUNCEMENTS" && data.permissions.canManageAnnouncements && announcementsReady && (
        <AnnouncementManager key={announcements.length} initialAnnouncements={announcements} />
      )}
    </section>
  );
}
