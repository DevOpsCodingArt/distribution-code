"use client";

import { useState, type ReactElement } from "react";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { passwordChangeSchema, profileUpdateSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import type { ActiveSessionRowDto, SettingsWorkspacePayload } from "@/lib/company/admin/admin-types";
import { ROLE_LABELS } from "../admin/admin-format";
import { ActiveSessionsTable } from "../logs/ActiveSessionsTable";

function makeProfileDraft(profile: SettingsWorkspacePayload["profile"]): {
  fullName: string;
  email: string;
  preferredLocale: "en" | "ur";
  avatarUrl: string | null;
} {
  return {
    fullName: profile.fullName,
    email: profile.email ?? "",
    preferredLocale: profile.preferredLocale === "ur" ? "ur" : "en",
    avatarUrl: profile.avatarUrl,
  };
}

export function ProfileSecurityPanel({
  profile,
  mySessions,
  busy,
  onSaveProfile,
  onChangePassword,
  onRevokeMySession,
}: {
  profile: SettingsWorkspacePayload["profile"];
  mySessions: ActiveSessionRowDto[];
  busy: boolean;
  onSaveProfile: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword: (payload: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onRevokeMySession: (sessionId: string) => void;
}): ReactElement {
  const [draft, setDraft] = useState(() => makeProfileDraft(profile));
  const [mediaBusy, setMediaBusy] = useState(false);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passErr, setPassErr] = useState<string | null>(null);

  async function handleProfileSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(profileUpdateSchema, draft);
    if (!check.ok) {
      setProfileErr(check.firstError);
      return;
    }
    setProfileErr(null);
    const res = await onSaveProfile(check.data);
    if (!res.ok) setProfileErr(res.error ?? "Failed to update profile.");
  }

  async function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(passwordChangeSchema, { currentPassword, newPassword, confirmPassword });
    if (!check.ok) {
      setPassErr(check.firstError);
      return;
    }
    setPassErr(null);
    const res = await onChangePassword({ kind: "PASSWORD", ...check.data });
    if (res.ok) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } else {
      setPassErr(res.error ?? "Failed to change password.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={(e) => void handleProfileSubmit(e)} className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
          <div>
            <h2 className="text-sm font-bold text-foreground">Personal Profile</h2>
            <p className="text-xs text-muted-foreground">
              {ROLE_LABELS[profile.roleType]} · Phone <span className="font-mono">{profile.phone}</span>
            </p>
          </div>
          {profileErr && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive">{profileErr}</p>}
          <ImageUploadField
            id="set-avatar"
            label="Profile Avatar (R2)"
            category="AVATAR"
            value={draft.avatarUrl}
            onChange={(k) => setDraft((d) => ({ ...d, avatarUrl: k }))}
            onBusyChange={setMediaBusy}
            disabled={busy}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pf-name" className="block text-xs font-semibold text-foreground">Full Name *</label>
              <input id="pf-name" value={draft.fullName} onChange={(e) => setDraft((d) => ({ ...d, fullName: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div>
              <label htmlFor="pf-email" className="block text-xs font-semibold text-foreground">Email</label>
              <input id="pf-email" type="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
            </div>
          </div>
          <div>
            <label htmlFor="pf-loc" className="block text-xs font-semibold text-foreground">Preferred Language</label>
            <select id="pf-loc" value={draft.preferredLocale} onChange={(e) => setDraft((d) => ({ ...d, preferredLocale: e.target.value as "en" | "ur" }))} className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground">
              <option value="en">English (LTR)</option>
              <option value="ur">Urdu — اردو (RTL)</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={busy || mediaBusy} className="min-h-11 md:min-h-0 w-full sm:w-auto rounded-xl md:rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              Save Profile
            </button>
          </div>
        </form>

        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 shadow-sm">
          <div>
            <h2 className="text-sm font-bold text-foreground">Password &amp; Account Security</h2>
            <p className="text-xs text-muted-foreground">Changing your password revokes other signed-in devices.</p>
          </div>
          {passErr && <p className="rounded-xl border border-destructive-border bg-destructive-subtle px-3 py-2 text-xs text-destructive">{passErr}</p>}
          <div>
            <label htmlFor="pw-cur" className="block text-xs font-semibold text-foreground">Current Password *</label>
            <input id="pw-cur" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-xs font-semibold text-foreground">New Password (min 8 chars) *</label>
            <input id="pw-new" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div>
            <label htmlFor="pw-cnf" className="block text-xs font-semibold text-foreground">Confirm New Password *</label>
            <input id="pw-cnf" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="min-h-11 md:min-h-0 w-full sm:w-auto rounded-xl md:rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              Update Password
            </button>
          </div>
        </form>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">My Active Devices</h3>
        <ActiveSessionsTable sessions={mySessions} canRevokeAny={false} busy={busy} onRevokeSession={onRevokeMySession} />
      </div>
    </div>
  );
}
