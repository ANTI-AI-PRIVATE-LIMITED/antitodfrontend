import { Eye,
  Activity,
  Bell,
  BookOpen,
  Bug,
  Building2,
  Cable,
  CloudCog,
  CreditCard,
  Crosshair,
  Database,
  FileText,
  Globe,
  HardDrive,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  MonitorPlay,
  Newspaper,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  Siren,
  Skull,
  Users,
  type LucideIcon,
} from 'lucide-react';

/**
 * View lifecycle status for v1 product launch.
 *
 * - 'live'    — Fully functional, ship to customers.
 * - 'preview' — Visible in sidebar with a "Preview" badge. Accessible but may
 *               use demo data or lack backend integration.
 * - 'hidden'  — Removed from sidebar, command palette, and search entirely.
 *               The ViewRouter fallback still catches direct URL access.
 *
 * Default is 'live' when omitted (backwards-compatible).
 */
export type ViewStatus = 'live' | 'preview' | 'hidden';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  desc: string;
  /** @default 'live' */
  status?: ViewStatus;
  /** Prefix of required permission (e.g. 'osm.' or 'integrations.') */
  permissionPrefix?: string;
  /** Visible only to authenticated platform (non-customer, non-demo) sessions */
  platformOnly?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const AI_ENABLED = (import.meta as any)?.env?.VITE_AI_ENABLED === 'true';

/** Resolve the effective status of a nav item (defaults to 'live'). */
export function viewStatus(item: NavItem): ViewStatus {
  // Intel Grounding needs a Gemini API key on the backend. Until one is configured it stays hidden
  // everywhere; set VITE_AI_ENABLED=true at build time (and GEMINI_API_KEY on the API) to bring it back.
  if (item.id === 'intel_search' && !AI_ENABLED) return 'hidden';
  return item.status ?? 'live';
}

/** True when the item should be rendered in the sidebar / command palette. */
export function isVisible(item: NavItem): boolean {
  return viewStatus(item) !== 'hidden';
}

/** True when the item carries the "Preview" badge. */
export function isPreview(item: NavItem): boolean {
  return false;
}

// Product/module vocabulary is intentionally sourced from the original Xyberah-Admin
// application. The redesign changes presentation, not the module taxonomy.
export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Operations',
    items: [
      { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard', desc: 'Real-time threat monitoring and global status overview.' },
      { id: 'honeypot_logs', icon: Database, label: 'Honeypot Logs', desc: 'Search, filter, and inspect honeypot events with threat intelligence.' },
      { id: 'soc_wall', icon: MonitorPlay, label: 'SOC Wall', desc: 'Cinematic full-screen visualization mode.' },
      { id: 'attackmap', icon: Crosshair, label: 'Threat Map', desc: 'Geospatial visualization of active cyber attacks.' },
      { id: 'ransomware', icon: Skull, label: 'Ransomware Monitor', desc: 'Track active ransomware groups and leak sites.' },
    ],
  },
  {
    title: 'Forensics',
    items: [
      { id: 'analysis', icon: FileText, label: 'Log Analysis', desc: 'Parse, normalize, and score raw server logs.' },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { id: 'intel_search', icon: Search, label: 'Intel Grounding', desc: 'Deep research tool using Gemini Search Grounding.' },
      { id: 'actors', icon: Users, label: 'Threat Actors', desc: 'Detailed profiles of APT groups and cybercriminals.' },
      { id: 'cve', icon: Shield, label: 'Vulnerabilities', desc: 'Search CVE database and KEV catalog.' },
      { id: 'exploits', icon: Bug, label: 'Exploit DB', desc: 'Database of public exploits and PoCs.' },
      { id: 'news', icon: Newspaper, label: 'Intel Feed', desc: 'Aggregated cybersecurity news and advisories.' },
      { id: 'iocs', icon: ShieldAlert, label: 'IOC Manager', desc: 'Manage and export Indicators of Compromise.' },
    ],
  },
  {
    title: 'Tools',
    items: [
      { id: 'nettools', icon: HardDrive, label: 'Network Tools', desc: 'DNS lookup, Whois, Traceroute, and more.' },
      { id: 'webcheck', icon: Globe, label: 'Web Check', desc: 'Deep website analysis and header inspection.' },
    ],
  },
  {
    title: 'Infrastructure',
    items: [
      { id: 'infrastructure', icon: CloudCog, label: 'Infrastructure', desc: 'Manage servers, agents, log shippers, containers, and honeypot deployments.' },
    ],
  },
  {
    title: 'Integrations',
    items: [

      { id: 'integrations', icon: Cable, label: 'Integrations & Alert Rules', desc: 'Alert routing rules (Email, Slack, Webhooks) with cooldowns, plus SIEM/SOAR threat feeds.', status: 'live', permissionPrefix: 'integrations.' },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'access_control', icon: Users, label: 'Access Control', desc: 'Manage users, RBAC groups, and inspect the security audit trail.' },
      { id: 'billing', icon: CreditCard, label: 'Billing', desc: 'Plan usage, Razorpay checkout, upgrades, and cancellations.' },
      { id: 'accounts', icon: Building2, label: 'Tenant Accounts', desc: 'SuperAdmin customer subscriptions, usage, and onboarding calls.', platformOnly: true },
      { id: 'campaigns', icon: Megaphone, label: 'Launch Campaigns', desc: 'Trackable links and CTR for Product Hunt and other launch channels.', platformOnly: true },
      { id: 'service_health', icon: Activity, label: 'Service Health', desc: 'Live API availability, ingestion lag, and background worker status.', platformOnly: true },
      { id: 'research_studio', icon: BookOpen, label: 'Research Studio', desc: 'Draft, editorially review, schedule, and publish peer-reviewed threat research briefs.', platformOnly: true },
      { id: 'support_queue', icon: Inbox, label: 'Support Queue', desc: 'Staff triage queue for customer support tickets, internal notes, and resolutions.', platformOnly: true },
      { id: 'support_tickets', icon: LifeBuoy, label: 'Support Tickets', desc: 'Submit tracked security support tickets, attach redacted logs, and monitor replies.' },
      { id: 'incidents', icon: Siren, label: 'Incident Management', desc: 'Group alerts into a durable case with an owner, severity, shared timeline, and resolution notes.' },
      { id: 'investigation', icon: Share2, label: 'Investigation Graph', desc: 'Visualize how assets, indicators, actors and incidents connect, with evidence behind every edge.' },
      { id: 'watchlists', icon: Eye, label: 'Threat Watchlists', desc: 'Watch domains, IPs, actors and CVEs and get notified when they change.' },
      { id: 'notifications', icon: Bell, label: 'Notification Center', desc: 'Durable inbox of threat, health, agent, watchlist, and ticket updates with cross-device read state.' },
      { id: 'help', icon: HelpCircle, label: 'System Guide', desc: 'Documentation, shortcuts, and help topics.' },
    ],
  },
];

export const BOTTOM_ITEMS: NavItem[] = [
  { id: 'settings', icon: Settings, label: 'Settings', desc: 'Application settings.' },
];

export const ALL_NAV_ITEMS = [...NAV_GROUPS.flatMap((group) => group.items), ...BOTTOM_ITEMS];

/**
 * NAV_GROUPS with hidden items stripped out and empty groups removed.
 * Use this in the sidebar and command palette instead of raw NAV_GROUPS.
 */
export const VISIBLE_NAV_GROUPS: NavGroup[] = NAV_GROUPS
  .map((group) => ({ ...group, items: group.items.filter(isVisible) }))
  .filter((group) => group.items.length > 0);

/** Flat list of all visible nav items (for command palette search). */
export const VISIBLE_NAV_ITEMS = VISIBLE_NAV_GROUPS.flatMap((group) => group.items);

// Backwards compatibility with the IDs used by the current redesign screens.
export const VIEW_ALIASES: Record<string, string> = {
  attack_map: 'attackmap',
  ioc: 'iocs',
  exploit: 'exploits',
};

export function canonicalViewId(id: string) {
  return VIEW_ALIASES[id] ?? id;
}

export function findNavItem(id: string) {
  const canonical = canonicalViewId(id);
  return ALL_NAV_ITEMS.find((item) => item.id === canonical);
}

export function findNavGroup(id: string) {
  const canonical = canonicalViewId(id);
  return NAV_GROUPS.find((group) => group.items.some((item) => item.id === canonical));
}

export function isNavItemAllowed(
  item: NavItem,
  ctx: {
    permissions: string[];
    permissionsLoaded: boolean;
    isDemo?: boolean;
    isCustomer?: boolean;
  },
): boolean {
  if (item.platformOnly) {
    return !ctx.isDemo && ctx.permissionsLoaded && !ctx.isCustomer;
  }
  if (!item.permissionPrefix) return true;
  if (!ctx.permissionsLoaded) return true;
  return ctx.permissions.some((p) => p.startsWith(item.permissionPrefix!));
}
