import type { ReactElement, ReactNode } from "react";

interface ModuleSectionFrameProps {
  badge: string;
  title: string;
  description: string;
  subViews?: readonly string[];
  children?: ReactNode;
}

/**
 * Lightweight section header frame for each route inside `/admin`, `/company`, and `/portal`.
 */
export function ModuleSectionFrame({
  badge,
  title,
  description,
  subViews,
  children,
}: ModuleSectionFrameProps): ReactElement {
  return (
    <section className="space-y-3 sm:space-y-4">
      <div className="p-3.5 sm:p-5 rounded-xl sm:rounded-sm border border-border bg-card">
        <div className="flex flex-wrap items-center gap-2">
          <span className="typo-mono-badge px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-xs bg-primary-subtle text-primary border border-border">
            {badge}
          </span>
        </div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground mt-2 sm:mt-3">
          {title}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 sm:mt-1 line-clamp-2 sm:line-clamp-none">
          {description}
        </p>

        {subViews && subViews.length > 0 ? (
          <div className="hidden md:flex mt-4 pt-3 border-t border-border flex-wrap gap-2">
            {subViews.map((label) => (
              <span
                key={label}
                className="px-2.5 py-1 rounded-xs text-xs border border-border bg-card-subtle text-muted-foreground"
              >
                {label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {children ?? null}
    </section>
  );
}
