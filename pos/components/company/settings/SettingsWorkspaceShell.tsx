"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactElement } from "react";
import { ScrollableTabStrip } from "@/components/ui/ScrollableTabStrip";
import { ROUTE_API_PREFETCH_MAP, useWorkspaceQuery } from "@/lib/client/use-workspace-query";
import { AnnouncementManager } from "@/components/notifications/AnnouncementManager";
import type { SettingsWorkspacePayload } from "@/lib/company/admin/admin-types";
import type {
  AnnouncementItemDto,
  AnnouncementRecipientOptionDto,
} from "@/lib/notifications/types";
import { adminApi, runAdminAction } from "../admin/admin-format";
import { BrandingRulesPanel } from "./BrandingRulesPanel";
import { CompanyBranchesPanel } from "./CompanyBranchesPanel";
import { DesktopPrinterPanel } from "./DesktopPrinterPanel";
import { ProfileSecurityPanel } from "./ProfileSecurityPanel";

export type SettingsTab = "PROFILE" | "COMPANY" | "BRANDING" | "ANNOUNCEMENTS";

export function SettingsWorkspaceShell({
  initialData,
  initialTab = "PROFILE",
  initialAnnouncements,
  initialRecipients = [],
}: {
  initialData: SettingsWorkspacePayload;
  initialTab?: SettingsTab;
  initialAnnouncements: AnnouncementItemDto[];
  initialRecipients?: AnnouncementRecipientOptionDto[];
}): ReactElement {
  const router = useRouter();
  const { data, setData } = useWorkspaceQuery({
    apiUrl: ROUTE_API_PREFETCH_MAP["/company/settings"],
    initialData,
  });
  const [announcements, setAnnouncements] = useState<AnnouncementItemDto[]>(() => initialAnnouncements);
  const [recipients, setRecipients] = useState<AnnouncementRecipientOptionDto[]>(() => initialRecipients);
  const [announcementsReady, setAnnouncementsReady] = useState<boolean>(
    () => initialTab === "ANNOUNCEMENTS" || initialAnnouncements.length > 0
  );
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const orgLoadedRef = useRef<boolean>(Boolean(initialData.company));
  const annLoadedRef = useRef<boolean>(
    initialTab === "ANNOUNCEMENTS" || initialAnnouncements.length > 0
  );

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
      void adminApi<{
        announcements: AnnouncementItemDto[];
        recipients?: AnnouncementRecipientOptionDto[];
      }>("/api/company/settings?tab=ANNOUNCEMENTS")
        .then((res) => {
          setAnnouncements(res.announcements ?? []);
          setRecipients(res.recipients ?? []);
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

  const profileSyncKey = `${data.profile.fullName}|${data.profile.email ?? ""}|${data.profile.avatarUrl ?? ""}|${data.profile.preferredLocale}`;
  const companySyncKey = data.company
    ? `${data.company.tradeName}|${data.company.legalName}|${data.company.taxRegistrationNumber ?? ""}|${data.company.salesTaxNumber ?? ""}`
    : "";
  const brandingSyncKey = data.company
    ? `${data.brand?.displayBrandName ?? ""}|${data.brand?.primaryLogoUrl ?? ""}|${data.brand?.secondaryLogoUrl ?? ""}|${data.brand?.themePrimaryHex ?? ""}|${data.brand?.themeSecondaryHex ?? ""}|${data.brand?.customDomain ?? ""}|${data.brand?.enablePosCounter ?? true}|${data.brand?.enableOrderTakerSfa ?? true}|${data.brand?.enableB2bRetailerPortal ?? true}|${data.brand?.enableB2cEndUserPortal ?? true}|${data.brand?.enableCompanyDepotHub ?? true}|${data.brand?.receiptHeaderText ?? ""}|${data.brand?.receiptFooterText ?? ""}|${data.brand?.invoiceTermsText ?? ""}|${data.company.workflowRulesConfig.softLockExpiryMinutes}|${data.company.workflowRulesConfig.strictFefoEnabled}|${data.company.workflowRulesConfig.creditLimitHardBlock}`
    : "";

  return (
    <section className="space-y-3.5 sm:space-y-5">
      <div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">Account &amp; Organization Settings</h1>
        <p className="text-xs text-muted-foreground">Personal security, multi-branch setup, white-label branding, and operational rules.</p>
      </div>

      <ScrollableTabStrip
        tabs={tabs}
        activeId={activeTab}
        onHover={ensureTabLoaded}
        onSelect={(id) => {
          ensureTabLoaded(id);
          setActiveTab(id);
        }}
        ariaLabel="Settings sections"
      />

      {activeTab === "PROFILE" && (
        <div className="space-y-4">
          <DesktopPrinterPanel />
          <ProfileSecurityPanel
            key={profileSyncKey}
            profile={data.profile}
            mySessions={data.mySessions}
            busy={busy}
            onSaveProfile={(payload) => patchSettings(payload, "Profile updated.")}
            onChangePassword={(payload) => patchSettings(payload, "Password updated and other sessions revoked.")}
            onRevokeMySession={handleRevokeMySession}
          />
        </div>
      )}

      {activeTab === "COMPANY" && data.company && (
        <CompanyBranchesPanel
          key={companySyncKey}
          company={data.company}
          branches={data.branches}
          divisions={data.divisions}
          busy={busy}
          onSaveCompany={(payload) => patchSettings(payload, "Organization profile updated.")}
          onSaveBranch={(payload, isEdit) =>
            isEdit ? patchSettings(payload, "Branch updated.") : postSettings(payload, "Branch added.")
          }
          onSaveDivision={(payload, isEdit) =>
            isEdit ? patchSettings(payload, "Brand division updated.") : postSettings(payload, "Brand division added.")
          }
        />
      )}

      {activeTab === "BRANDING" && data.company && (
        <BrandingRulesPanel
          key={brandingSyncKey}
          company={data.company}
          brand={data.brand}
          busy={busy}
          onSave={(payload) => patchSettings(payload, "White-label branding and operational rules saved.")}
        />
      )}

      {activeTab === "ANNOUNCEMENTS" && data.permissions.canManageAnnouncements && announcementsReady && (
        <AnnouncementManager
          key={`${announcements.length}-${recipients.length}`}
          initialAnnouncements={announcements}
          initialRecipients={recipients}
        />
      )}
    </section>
  );
}
