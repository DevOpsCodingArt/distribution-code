"use client";

import { useState, type ReactElement } from "react";
import { permissionGroupSaveSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import type { PermissionCatalogItemDto, PermissionGroupDto } from "@/lib/company/admin/admin-types";

export function PermissionGroupDrawer({
  open,
  editing,
  catalog,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: PermissionGroupDto | null;
  catalog: PermissionCatalogItemDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [groupName, setGroupName] = useState(() => editing?.groupName ?? "");
  const [description, setDescription] = useState(() => editing?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(editing?.permissionSlugs ?? ["account.manage_self"]));
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;
  const isEdit = Boolean(editing);

  const byModule = new Map<string, PermissionCatalogItemDto[]>();
  for (const item of catalog) {
    const list = byModule.get(item.moduleName) ?? [];
    list.push(item);
    byModule.set(item.moduleName, list);
  }

  function toggleSlug(slug: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const check = validateAdminSchema(permissionGroupSaveSchema, {
      groupId: editing?.id,
      groupName,
      description,
      permissionSlugs: [...selected],
    });
    if (!check.ok) {
      setErrMsg(check.firstError);
      return;
    }
    setErrMsg(null);
    const res = await onSubmit(check.data, isEdit);
    if (!res.ok) setErrMsg(res.error ?? "Failed to save permission group.");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close permission group drawer"
        disabled={busy}
        onClick={() => !busy && onClose()}
        className="fixed inset-0 bg-foreground/25"
      />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-foreground">{isEdit ? "Edit Permission Group" : "New Permission Group"}</h2>
            <p className="text-xs text-muted-foreground">{selected.size} permissions selected · Applies instantly to assigned staff.</p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold">
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {errMsg && (
              <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
                {errMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pg-name" className="block text-xs font-semibold text-foreground">Group Name *</label>
                <input id="pg-name" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Branch Accountant" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
              </div>
              <div>
                <label htmlFor="pg-desc" className="block text-xs font-semibold text-foreground">Description</label>
                <input id="pg-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cashbook + Khata without GL" className="mt-1 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
              </div>
            </div>

            <div className="space-y-3">
              {[...byModule.entries()].map(([mod, items]) => (
                <div key={mod} className="rounded-xl border border-border-subtle bg-card-subtle p-3.5">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{mod}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {items.map((item) => (
                      <label key={item.slug} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border-subtle bg-card p-2.5 text-xs">
                        <input
                          type="checkbox"
                          checked={selected.has(item.slug)}
                          onChange={() => toggleSlug(item.slug)}
                          className="mt-0.5 h-3.5 w-3.5 accent-primary"
                        />
                        <span className="min-w-0">
                          <span className="block font-mono font-semibold text-foreground">
                            {item.slug}
                            {item.isSensitiveFinancialOrCost && (
                              <span className="ml-1.5 rounded bg-warning-subtle px-1.5 py-0.5 font-sans text-[10px] font-bold text-warning">Sensitive</span>
                            )}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">{item.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-border px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">
              Save Group
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
