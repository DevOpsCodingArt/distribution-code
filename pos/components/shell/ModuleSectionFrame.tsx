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
    <section className="space-y-4">
      <div className="p-5 rounded-sm border border-border bg-card">
        <span className="typo-mono-badge px-2.5 py-1 rounded-xs bg-primary-subtle text-primary border border-border">
          {badge}
        </span>
        <h1 className="typo-h1 text-foreground mt-3">{title}</h1>
        <p className="typo-body text-muted-foreground mt-1">{description}</p>

        {subViews && subViews.length > 0 ? (
          <div className="mt-4 pt-3 border-t border-border flex flex-wrap gap-2">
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
