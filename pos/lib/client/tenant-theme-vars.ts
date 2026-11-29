import type { CSSProperties } from "react";

/**
 * Derives the full set of tenant white-label CSS variables from primary & secondary hexes.
 * Uses CSS `color-mix()` so subtle/hover shades adapt automatically in Light and Dark themes.
 */
export function buildTenantThemeVars(
  primaryHex: string,
  secondaryHex: string
): CSSProperties {
  return {
    "--primary": primaryHex,
    "--primary-hover": `color-mix(in srgb, ${primaryHex} 86%, black)`,
    "--primary-subtle": `color-mix(in srgb, ${primaryHex} 14%, transparent)`,
    "--accent": `color-mix(in srgb, ${primaryHex} 14%, transparent)`,
    "--accent-foreground": primaryHex,
    "--ring": primaryHex,
    "--sidebar-ring": primaryHex,
    "--secondary": secondaryHex,
    "--secondary-hover": `color-mix(in srgb, ${secondaryHex} 86%, black)`,
  } as CSSProperties;
}
