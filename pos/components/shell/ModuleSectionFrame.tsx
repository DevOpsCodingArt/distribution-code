import type { ReactElement, ReactNode } from "react";

interface ModuleSectionFrameProps {
  badge?: string;
  title: string;
  description: string;
  subViews?: readonly string[];
  children?: ReactNode;
}

/**
 * Lightweight borderless section header frame for `/admin`, `/company`, and `/portal` pages.
 */
export function ModuleSectionFrame({
  title,
  description,
  children,
}: ModuleSectionFrameProps): ReactElement {
  return (
    <section className="space-y-3.5 sm:space-y-5">
      <header>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          {description}
        </p>
      </header>

      {children ?? null}
    </section>
  );
}
