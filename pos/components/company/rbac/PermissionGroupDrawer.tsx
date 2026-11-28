"use client";

import { useState, type ReactElement } from "react";
import { ResponsiveSheet, ResponsiveSheetBody, ResponsiveSheetFooter } from "@/components/ui/ResponsiveSheet";
import { permissionGroupSaveSchema, validateAdminSchema } from "@/lib/company/admin/admin-schemas";
import type { PermissionCatalogItemDto, PermissionGroupDto } from "@/lib/company/admin/admin-types";

export function PermissionGroupDrawer({
  open,
  editing,
  cloneFrom,
  catalog,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: PermissionGroupDto | null;
  cloneFrom?: PermissionGroupDto | null;
  catalog: PermissionCatalogItemDto[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>, isEdit: boolean) => Promise<{ ok: boolean; error?: string }>;
}): ReactElement | null {
  const [groupName, setGroupName] = useState(() =>
    editing?.groupName ?? (cloneFrom ? `${cloneFrom.groupName} (Copy)` : "")
  );
  const [description, setDescription] = useState(() => editing?.description ?? cloneFrom?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(editing?.permissionSlugs ?? cloneFrom?.permissionSlugs ?? ["account.manage_self"])
  );
  const [permSearch, setPermSearch] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;
  const isEdit = Boolean(editing);

  const q = permSearch.trim().toLowerCase();
  const byModule = new Map<string, PermissionCatalogItemDto[]>();
  for (const item of catalog) {
    if (
      q &&
      !item.slug.toLowerCase().includes(q) &&
      !item.moduleName.toLowerCase().includes(q) &&
      !item.description.toLowerCase().includes(q)
    ) {
      continue;
    }
    const list = byModule.get(item.moduleName) ?? [];
    list.push(item);
    byModule.set(item.moduleName, list);
  }

  const sensitiveCount = catalog.filter((c) => c.isSensitiveFinancialOrCost && selected.has(c.slug)).length;

  function toggleSlug(slug: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function setModuleSelection(items: PermissionCatalogItemDto[], grant: boolean): void {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (grant) next.add(item.slug);
        else next.delete(item.slug);
      }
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
    <ResponsiveSheet
      open={open}
      title={isEdit ? "Edit Permission Group" : cloneFrom ? "Clone Permission Group" : "New Permission Group"}
      subtitle={`${selected.size} permissions selected · ${sensitiveCount} sensitive`}
      onClose={onClose}
      closeDisabled={busy}
      mobileFullScreen
      desktopWidthClass="md:max-w-2xl"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ResponsiveSheetBody className="space-y-4">
          {errMsg && (
            <div className="rounded-xl border border-destructive-border bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
              {errMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pg-name" className="block text-xs font-semibold text-foreground">Group Name *</label>
              <input id="pg-name" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Branch Accountant" className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div>
              <label htmlFor="pg-desc" className="block text-xs font-semibold text-foreground">Description</label>
              <input id="pg-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cashbook + Khata without GL" className="mt-1 min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm text-foreground" />
            </div>
          </div>

          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search permissions"
            value={permSearch}
            onChange={(e) => setPermSearch(e.target.value)}
            placeholder="Filter permissions by module, slug, or description..."
            className="min-h-11 md:min-h-0 w-full rounded-xl border border-input bg-input-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
          />

          <div className="space-y-3">
            {[...byModule.entries()].map(([mod, items]) => {
              const selectedInMod = items.filter((i) => selected.has(i.slug)).length;
              return (
                <div key={mod} className="rounded-xl border border-border-subtle bg-card-subtle p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      {mod} ({selectedInMod}/{items.length})
                    </p>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setModuleSelection(items, true)} className="min-h-9 md:min-h-0 rounded-full border border-border bg-card px-2.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-card-subtle">Select All</button>
                      <button type="button" onClick={() => setModuleSelection(items, false)} className="min-h-9 md:min-h-0 rounded-full border border-border bg-card px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground">Clear</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {items.map((item) => (
                      <label key={item.slug} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border-subtle bg-card p-2.5 text-xs">
                        <input type="checkbox" checked={selected.has(item.slug)} onChange={() => toggleSlug(item.slug)} className="mt-0.5 h-4 w-4 accent-primary" />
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
              );
            })}
          </div>
        </ResponsiveSheetBody>

        <ResponsiveSheetFooter>
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 md:min-h-9 rounded-xl border border-border px-4 text-xs font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="min-h-11 md:min-h-9 flex-1 sm:flex-none rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50">Save Group</button>
        </ResponsiveSheetFooter>
      </form>
    </ResponsiveSheet>
  );
}
