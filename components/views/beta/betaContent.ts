import { FREE_PLAN_DAYS, PLAN_TIERS, type PlanTier } from '../../../src/data/planTiering';

export interface HeroChapterItem {
  num: string;
  shortLabel: string;
  title: string;
  caption: string;
  rightCaption: string;
  image: string;
  alt: string;
}

export interface ShowcaseItem {
  id: string;
  eyebrow: string;
  title: string;
  copy: string;
  detail: string;
  image: string;
  alt: string;
  leftCaption: string;
  rightCaption: string;
}

export interface WorkflowStep {
  step: string;
  label: string;
  title: string;
  description: string;
  detail: string;
  image: string;
  alt: string;
  plateNote: string;
  insetImage: string;
  insetAlt: string;
}

export interface CapabilityTabGroup {
  id: string;
  tabLabel: string;
  eyebrow: string;
  headline: string;
  summary: string;
  spotlightImage: string;
  spotlightAlt: string;
  spotlightCaption: string;
  items: Array<{
    index: string;
    name: string;
    detail: string;
    meta: string;
  }>;
}

export interface FaqItem {
  tag: string;
  q: string;
  a: string;
}

export const HERO_CHAPTERS: HeroChapterItem[] = [
  {
    num: '01',
    shortLabel: 'Command',
    title: 'Unified Threat Command',
    caption: 'Command Center · Quotas, critical hosts & security posture',
    rightCaption: 'Illustrative sample telemetry',
    image: '/media/beta/v2/hero-command-center.webp',
    alt: 'ANTITODE Command Center displaying active honeypots, ingestion quota, critical hosts, and current security posture',
  },
  {
    num: '02',
    shortLabel: 'Origin Map',
    title: '2D Origin Attribution',
    caption: 'Attack Map · Geographic spread & origin ranking',
    rightCaption: '200 sample events · 14 origins',
    image: '/media/beta/v2/threat-map-2d.webp',
    alt: 'ANTITODE 2D Attack Map plotting international attack vectors, country rankings, and top-severity source IPs',
  },
  {
    num: '03',
    shortLabel: 'Inspect',
    title: 'Event Stream & Payloads',
    caption: 'Honeypot Logs · Live event table & payload drawer',
    rightCaption: 'Cowrie sensor · Packet inspection',
    image: '/media/beta/v2/honeypot-logs.webp',
    alt: 'ANTITODE Honeypot Logs table with brute force events, source ports, and right-hand inspection panel',
  },
];

export const SHOWCASE_ITEMS = {
  threatIntelligence: {
    id: 'threat-intelligence',
    eyebrow: 'A · Threat Intelligence',
    title: 'Telemetry mapped to origin, reputation, and risk.',
    copy: 'Every connection attempt captured across your decoy hosts streams into ANTITODE, where GeoIP, ASN context, AbuseIPDB, and OTX enrichment turn raw SSH, telnet, and HTTP probes into prioritized events.',
    detail: '2D geospatial surface with severity breakdown, top attacking origins, and host-level scoring.',
    image: '/media/beta/v2/threat-map-2d.webp',
    alt: 'ANTITODE Attack Map showing 2D world origin arcs, active countries, and highest-severity attacker IP',
    leftCaption: 'Attack Map · 2D geospatial surface',
    rightCaption: 'Sample dataset · 200 events',
  },
  socWall: {
    id: 'soc-wall',
    eyebrow: 'B · SOC Operations Wall',
    title: 'Continuous situational visibility for responders.',
    copy: 'A dedicated full-screen monitoring mode pairing incoming honeypot telemetry with CISA KEV advisories, ransomware group activity, and public indicator feeds (URLhaus, Feodo C2, ThreatFox) in one consolidated wall.',
    detail: 'Switch between OPS, LIVE, VULN, IOC, and INTEL tabs with operator pause controls.',
    image: '/media/beta/v2/soc-wall-2d.webp',
    alt: 'ANTITODE SOC Wall displaying 2D map mode, ransomware watch, and CISA KEV analytics',
    leftCaption: 'SOC Operations Wall · 2D map mode',
    rightCaption: 'OPS / LIVE / VULN / IOC view',
  },
  iocIntelligence: {
    id: 'ioc-intelligence',
    eyebrow: 'C · IOC Intelligence',
    title: 'Structured indicators, audited and ready to export.',
    copy: 'Inspect attacker IPs, domains, hashes, and URLs with first-seen and last-seen timestamps, source attribution, and advanced query filters. Export cleanly as CSV across every plan, JSON on Pro, or STIX 2.1 bundles and TAXII 2.1 pushes on Enterprise.',
    detail: 'Single-click detail drawer showing observation history, tags, and indicator metadata.',
    image: '/media/beta/v2/ioc-manager.webp',
    alt: 'ANTITODE Indicators of Compromise manager with filtered IP list and right-hand detail drawer',
    leftCaption: 'IOC Manager · Observation inspector',
    rightCaption: 'CSV · JSON · STIX 2.1 · TAXII',
  },
  infrastructureShipper: {
    id: 'infrastructure-shipper',
    eyebrow: 'D · Infrastructure & Log Shipper',
    title: 'Deploy an isolated decoy and bind a signed shipper.',
    copy: 'Register any Ubuntu honeypot host, bind an allowed source IP, issue a one-time shipper token, and install the lightweight HTTPS log shipper. Events stream cleanly without exposing internal infrastructure.',
    detail: 'Supports Cowrie, Dionaea, Heralding, Glastopf, and custom honeypot deployments.',
    image: '/media/beta/v2/infrastructure-shippers.webp',
    alt: 'ANTITODE Infrastructure Manager Log Shippers tab showing registered sensor, allowed IP, and active status',
    leftCaption: 'Infrastructure Manager · Log Shippers',
    rightCaption: 'One-time token onboarding',
  },
} as const satisfies Record<string, ShowcaseItem>;

export const SHIPPER_SNIPPET = `# Issued once after registering a server & shipper in Infrastructure Manager
curl -fsSL https://<api-host>/shipper/install.sh | sudo bash -s -- \\
  --server-id "<server-id>" \\
  --token "<one-time-shipper-token>"

# Events validated per shipper IP and active workspace quota
POST /HoneyPotRoutes/v2/ingestHoneyPotLogs`;

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: '01',
    label: 'Deploy',
    title: 'Register infrastructure and configure a honeypot',
    description: 'Create a server entry in Infrastructure Manager, restrict the allowed source IP, and provision the Ubuntu log shipper with a single-use token.',
    detail: 'Cowrie · Dionaea · Heralding · Glastopf',
    image: '/media/beta/v2/infrastructure-shippers.webp',
    alt: 'ANTITODE Infrastructure Manager shipper table with active status and allowed IP',
    plateNote: 'Registered decoy & active HTTPS shipper',
    insetImage: '/media/beta/v2/inset-shipper-row.webp',
    insetAlt: 'Macro detail of an active registered shipper row',
  },
  {
    step: '02',
    label: 'Capture',
    title: 'Collect real interactions from attackers',
    description: 'As bots and threat actors probe SSH ports, HTTP endpoints, or credentials on your decoy, each interaction streams cleanly to your workspace.',
    detail: 'Source ports · Commands · Session timing',
    image: '/media/beta/v2/honeypot-logs.webp',
    alt: 'ANTITODE Honeypot Logs table with brute force events and inspection drawer',
    plateNote: 'Live event capture & session inspection',
    insetImage: '/media/beta/v2/inset-event-detail.webp',
    insetAlt: 'Zoomed event detail card showing source IP, destination port, and protocol',
  },
  {
    step: '03',
    label: 'Enrich',
    title: 'Add relevant threat intelligence and context',
    description: 'Events are enriched with country coordinates, ASN identity, threat scores, and external reputation lookups to separate background noise from targeted scans.',
    detail: 'GeoIP · AbuseIPDB · AlienVault OTX',
    image: '/media/beta/v2/threat-map-2d.webp',
    alt: 'ANTITODE 2D Threat Map displaying enriched attacker origins and country rankings',
    plateNote: 'Geospatial correlation & severity scoring',
    insetImage: '/media/beta/v2/inset-origin-ranking.webp',
    insetAlt: 'Zoomed origin country ranking and highest-severity signal card',
  },
  {
    step: '04',
    label: 'Investigate',
    title: 'Review events, indicators and threat activity',
    description: 'Pivot seamlessly from raw packets across IOC Manager, CVE & CISA KEV advisories, Ransomware Monitor, and built-in Network Investigation Tools.',
    detail: 'Cross-referenced indicators, CVEs & metadata',
    image: '/media/beta/v2/ioc-manager.webp',
    alt: 'ANTITODE IOC Manager displaying indicator observations and source reputation',
    plateNote: 'Indicator correlation & metadata audit',
    insetImage: '/media/beta/v2/inset-ioc-drawer.webp',
    insetAlt: 'Zoomed IOC inspector drawer showing first-seen and source attribution',
  },
  {
    step: '05',
    label: 'Export',
    title: 'Export supported intelligence in available formats',
    description: 'Deliver structured telemetry cleanly into your workflow — CSV everywhere, automated JSON on Pro, and STIX 2.1, PDF, TAXII 2.1 & SIEM connectors on Enterprise.',
    detail: 'CSV · JSON (Pro) · STIX / PDF / TAXII (Enterprise)',
    image: '/media/beta/v2/telemetry-timeline.webp',
    alt: 'ANTITODE Command Center security posture bar and 24-hour telemetry severity chart',
    plateNote: '24h severity timeline & export entitlements',
    insetImage: '/media/beta/v2/inset-export-entitlements.webp',
    insetAlt: 'Zoomed Export Entitlements card showing plan-scoped CSV and JSON exports',
  },
];

export const CAPABILITY_TABS: CapabilityTabGroup[] = [
  {
    id: 'monitoring',
    tabLabel: 'Monitoring',
    eyebrow: 'Collection & Situational Awareness',
    headline: 'Decoy telemetry, geospatial mapping, and live SOC monitoring.',
    summary: 'Built directly around real honeypot sensors and analyst wallboards — every event captured is timestamped, protocol-tagged, and preserved per your workspace retention window.',
    spotlightImage: '/media/beta/v2/honeypot-logs.webp',
    spotlightAlt: 'ANTITODE Honeypot Logs stream showing incoming brute force and scan events with inspection panel',
    spotlightCaption: 'Honeypot Logs · Real-time event stream & inspector',
    items: [
      {
        index: '01',
        name: 'Real honeypot telemetry',
        detail: 'Ingests real attacker interactions from Cowrie, Dionaea, Heralding, and Glastopf via HTTPS shippers — never synthetic placeholders.',
        meta: 'HTTPS Shippers · Ubuntu Installer',
      },
      {
        index: '02',
        name: 'Threat Map & SOC Wall',
        detail: '2D geospatial visualization with origin ranking paired with a full-screen SOC operations board for continuous triage.',
        meta: '2D Origin Map · Wallboard Mode',
      },
      {
        index: '03',
        name: 'Log Analysis & Forensics',
        detail: 'Search, filter, normalize, and inspect attacker source IPs, commands, and destination ports inside a single stream.',
        meta: 'Severity Scoring · Event Context',
      },
    ],
  },
  {
    id: 'intelligence',
    tabLabel: 'Threat & CVE Intel',
    eyebrow: 'Indicators, Vulnerabilities & Ransomware',
    headline: 'Correlate what hits your decoys against global threat context.',
    summary: 'Switch from your own sensor traffic straight into indexed IOCs, NVD & CISA KEV advisories, Exploit DB entries, and ransomware watch feeds without leaving the console.',
    spotlightImage: '/media/beta/v2/vulnerabilities.webp',
    spotlightAlt: 'ANTITODE CVE Database interface displaying CVSS scores, CISA KEV flags, and affected systems',
    spotlightCaption: 'CVE Database · NVD & CISA KEV catalog',
    items: [
      {
        index: '04',
        name: 'IOC management',
        detail: 'Track observed and curated IPs, domains, hashes, and URLs alongside ThreatFox, URLhaus, and Feodo C2 indicators.',
        meta: 'Observation History · Query Filters',
      },
      {
        index: '05',
        name: 'Vulnerability & exploit intel',
        detail: 'Search CVEs ranked by CVSS score alongside active CISA Known Exploited Vulnerabilities and Exploit DB references.',
        meta: 'NVD · CISA KEV · Exploit DB',
      },
      {
        index: '06',
        name: 'Ransomware monitoring',
        detail: 'Follow tracked ransomware extortion groups and disclosed victim timelines directly alongside your operational pulse.',
        meta: 'Group Activity · Victim Advisories',
      },
    ],
  },
  {
    id: 'governance',
    tabLabel: 'Tools & Exports',
    eyebrow: 'Network Investigation & Access Control',
    headline: 'Investigate indicators, govern team seats, and integrate cleanly.',
    summary: 'Built-in lookup utilities, role-based permissions with audit trails, and structured export pipelines matched honestly to your subscription plan.',
    spotlightImage: '/media/beta/v2/ransomware-monitor.webp',
    spotlightAlt: 'ANTITODE Ransomware Monitor interface displaying active groups and latest disclosed victim feed',
    spotlightCaption: 'Ransomware Monitor & Integrated Tooling',
    items: [
      {
        index: '07',
        name: 'Network investigation tools',
        detail: 'DNS & DoH queries, RDAP/WHOIS lookups, SPF/DMARC checks, TLS/HTTP header inspection, ASN lookup, ping, and subnet calculator.',
        meta: 'DNS · RDAP · Headers · Subnet',
      },
      {
        index: '08',
        name: 'Role-based access control',
        detail: 'Invite analysts with fine-grained permission groups instead of sharing credentials, backed by an administrative audit log.',
        meta: 'Scoped Seats · Audit Trail',
      },
      {
        index: '09',
        name: 'Data exports & integrations',
        detail: 'Formula-safe CSV on every tier; JSON exports on Pro; STIX 2.1 bundles, PDF threat reports, TAXII 2.1, and SIEM connectors on Enterprise.',
        meta: 'CSV · JSON · STIX 2.1 · TAXII',
      },
    ],
  },
];

// Note: src/data/planTiering.ts header comment notes "Basic: 3 Honeypots / Pro: 10 Honeypots",
// whereas PLAN_TIERS configuration specifies maxHoneypots: 15 (Basic) and 35 (Pro).
// Consuming PLAN_TIERS directly as the runtime source of truth (flagged for PO verification).
export const PRICING_TIER_ORDER: PlanTier[] = ['free', 'basic', 'pro', 'enterprise'];

export interface PricingPresentationRow {
  tier: (typeof PLAN_TIERS)[PlanTier];
  honeypotsLabel: string;
  seatsLabel: string;
  eventsLabel: string;
  retentionLabel: string;
  exportsLabel: string;
  ctaLabel: string;
  actionType: 'signup-free' | 'signup-basic' | 'signup-pro' | 'contact';
}

export const PRICING_ROWS: PricingPresentationRow[] = PRICING_TIER_ORDER.map((id) => {
  const tier = PLAN_TIERS[id];
  const isUnlimitedHoneypots = tier.maxHoneypots >= 9999;
  const isUnlimitedUsers = tier.maxUsers >= 9999;

  return {
    tier,
    honeypotsLabel: isUnlimitedHoneypots
      ? 'Unlimited'
      : `${tier.maxHoneypots} ${tier.maxHoneypots === 1 ? 'honeypot' : 'honeypots'}`,
    seatsLabel: isUnlimitedUsers
      ? 'Unlimited seats'
      : `${tier.maxUsers} ${tier.maxUsers === 1 ? 'analyst seat' : 'analyst seats'}`,
    eventsLabel: `${tier.maxEventsPerMonth.toLocaleString('en-IN')} / mo`,
    retentionLabel: `${tier.retentionDays}-day retention`,
    exportsLabel: tier.exportFormats.map((f) => (f === 'STIX' ? 'STIX 2.1' : f)).join(' · '),
    ctaLabel:
      id === 'free'
        ? 'Start free'
        : id === 'basic'
        ? 'Start 14-day Basic trial'
        : id === 'pro'
        ? 'Get started with Pro'
        : 'Contact sales',
    actionType:
      id === 'free'
        ? 'signup-free'
        : id === 'basic'
        ? 'signup-basic'
        : id === 'pro'
        ? 'signup-pro'
        : 'contact',
  };
});

export const FAQ_ITEMS: FaqItem[] = [
  {
    tag: '01 · Overview',
    q: 'What is ANTITODE?',
    a: 'ANTITODE is a honeypot operations and threat intelligence platform. You deploy isolated decoy systems that look like exposed servers or services; ANTITODE ingests real attacker interactions from them, enriches events with reputation and vulnerability context, and gives analysts tools to investigate and export findings.',
  },
  {
    tag: '02 · Isolation',
    q: 'Is deploying a honeypot safe alongside production systems?',
    a: 'Yes. Honeypots act as isolated decoy nodes separate from your production workloads. Attackers interacting with a decoy communicate only with that disposable host while syslog telemetry streams out via a scoped HTTPS log shipper.',
  },
  {
    tag: '03 · Onboarding',
    q: 'What do I need to get started on the public beta?',
    a: `A Linux server (such as an Ubuntu VM) where you want to deploy a decoy and a few minutes to create an account. The Free plan gives you 1 active honeypot, 1 analyst seat, and 1,000 events/month for ${FREE_PLAN_DAYS} days with no credit card required.`,
  },
  {
    tag: '04 · Billing',
    q: 'What happens after the free period ends?',
    a: `Free keeps ${FREE_PLAN_DAYS} days of rolling log retention and never auto-charges a card. When you're ready for longer retention and larger quotas, you can start a 14-day Basic trial (${PLAN_TIERS.basic.billingPeriod}) or upgrade to Pro (${PLAN_TIERS.pro.billingPeriod}) from Signup or Billing.`,
  },
  {
    tag: '05 · Portability',
    q: 'Which export formats and integrations are supported?',
    a: 'CSV export is included on every plan (Free, Basic, Pro, and Enterprise). Pro adds structured JSON exports. Enterprise unlocks STIX 2.1 bundles, PDF threat reports, TAXII 2.1 server/remote push, and SIEM/SOAR connectors.',
  },
];
