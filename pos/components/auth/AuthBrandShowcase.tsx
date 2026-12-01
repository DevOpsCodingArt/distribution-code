import type { ReactElement } from "react";

interface CapabilityItem {
  id: string;
  badge: string;
  badgeTone: string;
  title: string;
  detail: string;
}

const CAPABILITIES: readonly CapabilityItem[] = [
  {
    id: "fefo",
    badge: "FEFO",
    badgeTone: "bg-success/20 text-success border-success/30",
    title: "FEFO Warehouse & Dual-Ownership Control",
    detail: "Strict batch expiry routing, multi-MRP splits, and company depot segregation.",
  },
  {
    id: "khata",
    badge: "GL + KHATA",
    badgeTone: "bg-primary/20 text-primary border-primary/35",
    title: "Double-Entry Khata & Treasury Ledger",
    detail: "Every POS bill, route handover, and collection posts balanced GL journals atomically.",
  },
  {
    id: "pos",
    badge: "POS + VAN",
    badgeTone: "bg-info/20 text-info border-info/30",
    title: "Hybrid Counter POS & Route Dispatch",
    detail: "Keyboard-first F1–F10 billing, thermal ESC/POS printing, and B2B/B2C portals.",
  },
];

export function AuthBrandShowcase(): ReactElement {
  return (
    <section
      aria-label="Platform capabilities"
      className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-sidebar text-sidebar-foreground border-e border-sidebar-border p-10 xl:p-12"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 nexa-auth-grid opacity-80" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-success/15 blur-3xl"
      />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-base shadow-elevated">
            N
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-sidebar-foreground">
              NexaPOS Enterprise
            </p>
            <p className="text-[11px] font-mono uppercase tracking-wider text-sidebar-muted">
              Distribution &amp; Hybrid POS
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-success">
          <span className="h-1.5 w-1.5 rounded-full bg-success" />
          B2B + B2C Ready
        </span>
      </div>

      <div className="relative z-10 my-auto py-8 max-w-lg space-y-6">
        <div className="space-y-2.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-success">
            Unified Operations Command
          </p>
          <h2 className="typo-h1 text-sidebar-foreground">
            Counter billing, warehouse FEFO, and Khata accounting in one system.
          </h2>
          <p className="text-sm leading-relaxed text-sidebar-muted">
            Built for high-velocity distributors, wholesale cash desks, van sales routes, and self-service retailer portals.
          </p>
        </div>

        <div className="space-y-3">
          {CAPABILITIES.map((cap) => (
            <div
              key={cap.id}
              className="rounded-xl border border-sidebar-border bg-sidebar-accent/85 p-3.5 transition-colors hover:border-sidebar-ring/50"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider ${cap.badgeTone}`}
                >
                  {cap.badge}
                </span>
                <p className="text-xs font-semibold text-sidebar-foreground">
                  {cap.title}
                </p>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-sidebar-muted">
                {cap.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-sidebar-border pt-4 text-[11px] font-mono text-sidebar-muted">
        <span>Multi-Tenant RLS Isolated</span>
        <span>0ms Keyboard POS · ESC/POS</span>
      </div>
    </section>
  );
}
