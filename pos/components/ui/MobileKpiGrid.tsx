"use client";

import Link from "next/link";
import type { ReactElement } from "react";

export interface MobileKpiItem {
  id: string;
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
  badgeText?: string;
  badgeClass?: string;
  borderClass?: string;
  href?: string;
  onClick?: () => void;
}

function TileInner({ item }: { item: MobileKpiItem }): ReactElement {
  return (
    <>
      <div className="flex items-center justify-between gap-1.5">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {item.label}
        </span>
        {item.badgeText ? (
          <span
            className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${
              item.badgeClass ?? "bg-primary-subtle text-primary"
            }`}
          >
            {item.badgeText}
          </span>
        ) : null}
      </div>
      <p
        className={`mt-1 truncate font-mono text-base font-bold leading-tight tabular-nums ${
          item.valueClass ?? "text-foreground"
        }`}
      >
        {item.value}
      </p>
      {item.sub ? (
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{item.sub}</p>
      ) : null}
    </>
  );
}

export function MobileKpiGrid({
  items,
  mode = "grid",
  className = "md:hidden",
}: {
  items: readonly MobileKpiItem[];
  mode?: "grid" | "strip";
  className?: string;
}): ReactElement {
  const layoutCls =
    mode === "strip"
      ? "grid grid-flow-col auto-cols-[46%] gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar"
      : "grid grid-cols-2 gap-2";

  return (
    <div className={`${layoutCls} ${className}`}>
      {items.map((item) => {
        const accentBorder =
          item.valueClass?.includes("destructive")
            ? "bg-destructive"
            : item.valueClass?.includes("warning")
              ? "bg-warning"
              : item.valueClass?.includes("success")
                ? "bg-success"
                : "bg-primary";
        const cardCls = `relative overflow-hidden min-h-[76px] snap-start rounded-xl border bg-card pl-3.5 pr-3 py-2.5 text-left shadow-card transition-colors ${
          item.borderClass ?? "border-border"
        }`;
        const inner = (
          <>
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${accentBorder}`} />
            <TileInner item={item} />
          </>
        );
        if (item.href) {
          return (
            <Link key={item.id} href={item.href} className={`${cardCls} active:bg-card-subtle`}>
              {inner}
            </Link>
          );
        }
        if (item.onClick) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`${cardCls} cursor-pointer active:bg-card-subtle`}
            >
              {inner}
            </button>
          );
        }
        return (
          <div key={item.id} className={cardCls}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
