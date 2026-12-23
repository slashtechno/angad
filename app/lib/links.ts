// Shared link list — single source of truth for the site's external links.
// Rendered in the chrome nav, the landing page hero CTA, and any future
// place that wants the same set.

export const SITE_DOMAIN = "angad.me";
export const EMAIL = `hi@${SITE_DOMAIN}`;

export interface SiteLink {
  label: string;
  href: string;
  external: boolean;
}

export const SITE_LINKS: readonly SiteLink[] = [
  { label: "musings", href: "/musings", external: false },
  { label: "github", href: "https://github.com/slashtechno", external: true },
  { label: "photography", href: "https://instagram.com/angadbehl", external: true },
  { label: "schedule a meeting", href: "https://meet.angad.me", external: true },
  { label: "linkedin", href: "https://linkedin.com/in/angadbehl", external: true },
] as const;

/**
 * How a piece of work relates to me, so the landing page can group the list.
 *  - product:     mine, source not public
 *  - contract:    written on contract for someone else
 *  - open-source: my own side projects, source public
 */
export type ProjectKind = "product" | "contract" | "open-source";

export interface SiteProject {
  name: string;
  href: string;
  description: string;
  kind: ProjectKind;
}

export const SITE_PROJECTS: readonly SiteProject[] = [
  // ── Products ───────────────────────────────
  {
    kind: "product",
    name: "tercero",
    href: "https://tercero.angad.me",
    description:
      "Find your third place: café, library or park, with hours, Wi-Fi and outlets kept current by regulars.",
  },
  {
    kind: "product",
    name: "edflex",
    href: "https://edflex.app",
    description: "Flex-period scheduling for schools.",
  },

  // ── Contract work ──────────────────────────
  {
    kind: "contract",
    name: "podium",
    href: "https://podium.hackclub.com",
    description: "Peer-judging for hackathons.",
  },
  {
    kind: "contract",
    name: "jet-fund",
    href: "https://github.com/hackclub/jet-fund",
    description: "Free flights, buses and trains for shipping code.",
  },

  // ── Open source ────────────────────────────
  {
    kind: "open-source",
    name: "amped",
    href: "https://github.com/slashtechno/amped",
    description: "Account switcher for Amp & Claude Code.",
  },
  {
    kind: "open-source",
    name: "cloudflare-gateway-adblocking",
    href: "https://github.com/slashtechno/cloudflare-gateway-adblocking",
    description: "Ad blocking via Cloudflare Zero Trust.",
  },
  {
    kind: "open-source",
    name: "dash-of-pi",
    href: "https://github.com/slashtechno/dash-of-pi",
    description: "WiFi dashcam on a Raspberry Pi.",
  },
  {
    kind: "open-source",
    name: "cortex",
    href: "https://github.com/slashtechno/cortex",
    description: "A personal, single-user autonomous agent.",
  },
] as const;

export function projectsByKind(kind: ProjectKind): SiteProject[] {
  return SITE_PROJECTS.filter((p) => p.kind === kind);
}
