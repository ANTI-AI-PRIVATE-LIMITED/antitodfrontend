import React, { useEffect } from 'react';
import {
  ShieldCheck,
  Radar,
  Globe2,
  FileBarChart,
  Zap,
  ArrowRight,
  Server,
  Bug,
  ShieldAlert,
  Network,
  Lock,
  Check,
  Download,
  Eye,
} from 'lucide-react';
import { trackCampaignPageview } from '../../api/services/campaignTracking';
import { PLAN_TIERS, FREE_PLAN_DAYS } from '../../src/data/planTiering';

interface BetaLandingViewProps {
  onGetStarted: () => void;
  onNavigateToLogin: () => void;
}

const SectionLabel: React.FC<{ n: string; title: string }> = ({ n, title }) => (
  <div className="flex items-center justify-center gap-2 mb-3 font-mono text-[11px] text-neutral-500 uppercase tracking-[0.2em]">
    <span className="text-accent">{n}</span>
    <span className="w-6 h-px bg-neutral-700" />
    {title}
  </div>
);

const SAMPLE_FEED: { label: string; severity: 'High' | 'Medium' | 'Low'; detail: string }[] = [
  { label: 'SSH brute force', severity: 'High', detail: 'Cowrie · 41 attempts · root' },
  { label: 'Port scan', severity: 'Medium', detail: 'Dionaea · 22/tcp, 2222/tcp' },
  { label: 'Credential probe', severity: 'Medium', detail: 'Heralding · telnet' },
  { label: 'HTTP exploit attempt', severity: 'High', detail: 'Glastopf · /wp-login.php' },
];

const SEVERITY_STYLE: Record<string, string> = {
  High: 'text-red-400 border-red-500/30 bg-red-500/10',
  Medium: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
  Low: 'text-neutral-400 border-neutral-500/30 bg-neutral-500/10',
};

const CAPABILITIES: { icon: typeof ShieldCheck; title: string; body: string }[] = [
  {
    icon: Bug,
    title: 'Real honeypot telemetry',
    body: 'Cowrie, Dionaea, Heralding, Glastopf and more — your honeypots ship real attacker activity straight into the platform, not simulated data.',
  },
  {
    icon: Globe2,
    title: 'Live Threat Map & SOC Wall',
    body: 'Watch attack sources resolve geographically in real time, with a dedicated SOC-style wall view for always-on monitoring.',
  },
  {
    icon: ShieldAlert,
    title: 'IOC Manager with STIX/TAXII',
    body: 'Indicators pulled from public feeds and your own honeypot data, exportable as STIX 2.1 bundles or pushed over TAXII on higher tiers.',
  },
  {
    icon: Server,
    title: 'Vulnerability & exploit intel',
    body: 'CVE and KEV data sourced from NVD and CISA, kept warm and cached so you see what matters without hunting for it.',
  },
  {
    icon: Radar,
    title: 'Ransomware monitor',
    body: 'A live feed of ransomware victims and activity, correlated alongside your own telemetry.',
  },
  {
    icon: Network,
    title: 'Network tools built in',
    body: 'DNS, WHOIS, email security checks, ASN lookups, certificate logs and a subnet calculator — no separate tooling needed.',
  },
  {
    icon: Lock,
    title: 'Role-based access control',
    body: 'Invite analysts with scoped permissions instead of sharing one login — control who sees and exports what.',
  },
  {
    icon: FileBarChart,
    title: 'Export-ready, always',
    body: 'CSV on every plan; JSON, STIX 2.1 and PDF on Pro and above — plug straight into whatever SOC tooling you already run.',
  },
];

const HOW_IT_WORKS: { step: string; title: string; body: string }[] = [
  {
    step: '01',
    title: 'Register a server, drop in a shipper',
    body: 'Spin up a honeypot (or point us at one you already run), register it in ANTITODE, and install the lightweight log shipper with a one-time token.',
  },
  {
    step: '02',
    title: 'Real attackers start showing up',
    body: 'The moment someone probes your honeypot, the event streams in — IP, technique, payload — enriched with GeoIP, AbuseIPDB and OTX data automatically.',
  },
  {
    step: '03',
    title: 'Watch, score, and export',
    body: 'See it live on the Threat Map and SOC Wall, let automatic scoring flag what matters, and export indicators in the format your team already uses.',
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'What is ANTITODE?',
    a: 'A honeypot and threat intelligence platform. You deploy decoy systems that look like real, attackable infrastructure; ANTITODE ingests every attacker interaction with them, enriches it with threat intelligence, and gives you a dashboard to monitor, score, and export it.',
  },
  {
    q: 'Is this safe to run near my real infrastructure?',
    a: 'Yes — a honeypot is an isolated decoy, not your production system. Attackers interacting with it never touch anything real. That isolation is the entire point of the technique.',
  },
  {
    q: 'What do I need to get started?',
    a: 'A server to run the honeypot on and a few minutes. Register it in ANTITODE, install the lightweight log shipper with a one-time token, and events start flowing in.',
  },
  {
    q: 'What happens after the free trial?',
    a: `You get 1 honeypot and real data for ${FREE_PLAN_DAYS} days, no card required. After that, upgrade to Basic or Pro to keep going — or let it lapse, no auto-charge.`,
  },
  {
    q: 'Can I get my data out if I leave?',
    a: 'Yes. CSV export is available on every plan; JSON, STIX 2.1 and PDF on Pro and above. Nothing is locked in.',
  },
];

export const BetaLandingView: React.FC<BetaLandingViewProps> = ({ onGetStarted, onNavigateToLogin }) => {
  useEffect(() => {
    trackCampaignPageview();
  }, []);

  return (
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden bg-[#0a0a0a] custom-scrollbar">
      <div className="cyber-grid-bg fixed inset-0 pointer-events-none"></div>
      <div className="scanlines pointer-events-none fixed inset-0 z-50 opacity-5 mix-blend-overlay"></div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-10 sm:mb-16">
          <div className="flex items-center gap-2">
            <img src="/logo-mark.png" alt="" width={32} height={32} className="h-8 w-8 object-contain" />
            <span className="text-white font-cyber font-bold tracking-wider">ANTITODE</span>
          </div>
          <button
            type="button"
            onClick={onNavigateToLogin}
            className="text-neutral-400 hover:text-white text-sm font-mono transition-colors"
          >
            Log in
          </button>
        </div>

        {/* Hero */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-10 lg:gap-8 items-center mb-14 sm:mb-20">
          <div className="text-center lg:text-left animate-fade-in">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 font-mono text-xs mb-5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Public beta — be among the first in
            </div>
            <h1 className="text-3xl sm:text-5xl font-cyber font-bold text-white tracking-wider mb-5 leading-tight">
              See who's <em className="text-accent not-italic">actually</em> attacking you
            </h1>
            <p className="text-neutral-300 text-base sm:text-lg leading-relaxed mb-8">
              A honeypot &amp; threat intelligence platform. Deploy decoy systems, capture real
              attacker behavior, and turn it into scored, exportable intelligence — without building
              any of that infrastructure yourself.
            </p>
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-accent text-white font-semibold text-sm hover:bg-accent/90 transition-colors shadow-lg shadow-accent/20"
            >
              Create your free account
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-neutral-500 font-mono text-xs mt-3">
              No credit card required · 1 honeypot free for {FREE_PLAN_DAYS} days
            </p>

            {/* Stats strip — what the FREE tier you're signing up for actually gives you.
                Paid-tier numbers (35 honeypots, 90-day retention, STIX/TAXII) live in the pricing
                cards further down, scoped to the plan that actually has them. */}
            <div className="flex items-center justify-center lg:justify-start gap-6 mt-8 font-mono text-xs text-neutral-400">
              <span>
                <span className="text-white font-semibold">1</span> honeypot free
              </span>
              <span className="w-px h-3 bg-neutral-700" />
              <span>
                <span className="text-white font-semibold">3-day</span> log retention
              </span>
              <span className="w-px h-3 bg-neutral-700" />
              <span>
                <span className="text-white font-semibold">CSV</span> export
              </span>
            </div>
          </div>

          {/* Sample feed panel — explicitly illustrative, not live/simulated real-time data */}
          <div className="bg-[#111]/90 border border-neutral-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-[11px] text-neutral-500 uppercase tracking-wider">
                Example event feed
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-neutral-500">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                Illustrative
              </span>
            </div>
            <div className="space-y-2">
              {SAMPLE_FEED.map((e) => (
                <div
                  key={e.label}
                  className="flex items-center justify-between gap-3 bg-black/30 border border-neutral-800/80 rounded-lg px-3 py-2.5"
                >
                  <div>
                    <div className="text-white text-xs font-medium">{e.label}</div>
                    <div className="text-neutral-500 text-[11px] font-mono">{e.detail}</div>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${SEVERITY_STYLE[e.severity]}`}
                  >
                    {e.severity}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* What is a honeypot, briefly */}
        <div className="max-w-3xl mx-auto mb-16 sm:mb-20 text-center">
          <SectionLabel n="01" title="The concept" />
          <h2 className="text-white font-cyber font-bold text-xl sm:text-2xl tracking-wide mb-3">
            What is a honeypot, and why does it matter?
          </h2>
          <p className="text-neutral-400 text-sm sm:text-base leading-relaxed">
            A honeypot is a decoy system designed to look like a real, attackable target — a server,
            a login page, a database. Attackers (and the bots that scan the internet for them) find
            it and try to break in, giving you a live feed of real attack techniques, IPs, and
            payloads, with zero risk to your actual infrastructure. ANTITODE collects that feed,
            enriches it with threat intelligence, and gives you a dashboard to act on it.
          </p>
        </div>

        {/* How it works */}
        <div className="mb-16 sm:mb-20">
          <SectionLabel n="02" title="How it works" />
          <h2 className="text-white font-cyber font-bold text-xl sm:text-2xl tracking-wide text-center mb-8 sm:mb-10">
            From registration to intelligence, in three steps
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {HOW_IT_WORKS.map(({ step, title, body }) => (
              <div key={step} className="relative">
                <div className="text-accent font-cyber font-bold text-3xl mb-3 opacity-60">{step}</div>
                <h3 className="text-white font-semibold text-sm mb-2">{title}</h3>
                <p className="text-neutral-400 text-xs leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Capabilities grid */}
        <div className="mb-16 sm:mb-20">
          <SectionLabel n="03" title="What's included" />
          <h2 className="text-white font-cyber font-bold text-xl sm:text-2xl tracking-wide text-center mb-8 sm:mb-10">
            Everything you need in one place
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CAPABILITIES.map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="bg-[#111]/80 border border-neutral-800 rounded-xl p-5 hover:border-neutral-700 transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-white font-semibold text-sm mb-1.5">{title}</h3>
                <p className="text-neutral-400 text-xs leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Plan teaser */}
        <div className="mb-16 sm:mb-20">
          <SectionLabel n="04" title="Pricing" />
          <h2 className="text-white font-cyber font-bold text-xl sm:text-2xl tracking-wide text-center mb-2">
            Start free, scale when you need to
          </h2>
          <p className="text-neutral-500 text-sm text-center mb-8 sm:mb-10">
            No card required for Free. Upgrade any time as your honeypot fleet grows.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(['free', 'basic', 'pro'] as const).map((tierId) => {
              const tier = PLAN_TIERS[tierId];
              return (
                <div
                  key={tierId}
                  className={`relative rounded-xl border p-5 flex flex-col ${
                    tier.popular ? 'border-accent/50 bg-accent/5' : 'border-neutral-800 bg-[#111]/80'
                  }`}
                >
                  {tier.popular && (
                    <span className="absolute -top-2.5 left-5 px-2 py-0.5 rounded-full bg-accent text-white text-[10px] font-mono uppercase tracking-wider">
                      {tier.badge}
                    </span>
                  )}
                  <h3 className="text-white font-semibold text-sm mb-1">{tier.name}</h3>
                  <div className="text-white font-cyber font-bold text-lg mb-2">{tier.billingPeriod}</div>
                  <p className="text-neutral-400 text-xs leading-relaxed mb-4">{tier.description}</p>
                  <ul className="space-y-1.5 mt-auto">
                    {tier.features.slice(0, 3).map((f) => (
                      <li key={f} className="flex items-start gap-1.5 text-neutral-300 text-xs">
                        <Check className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        {/* Trust / safety strip */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10 mb-16 sm:mb-20 text-center">
          <div className="flex items-center gap-2 text-neutral-400 text-xs font-mono">
            <Eye className="w-4 h-4 text-accent" />
            Zero risk to your real infrastructure
          </div>
          <div className="flex items-center gap-2 text-neutral-400 text-xs font-mono">
            <Download className="w-4 h-4 text-accent" />
            Export anytime, no lock-in
          </div>
          <div className="flex items-center gap-2 text-neutral-400 text-xs font-mono">
            <Zap className="w-4 h-4 text-accent" />
            Live in minutes, not days
          </div>
        </div>

        {/* FAQ */}
        <div className="max-w-2xl mx-auto mb-16 sm:mb-20">
          <SectionLabel n="05" title="Questions" />
          <h2 className="text-white font-cyber font-bold text-xl sm:text-2xl tracking-wide text-center mb-8 sm:mb-10">
            Before you dive in
          </h2>
          <div className="space-y-5">
            {FAQ.map(({ q, a }) => (
              <div key={q} className="border-b border-neutral-800 pb-5">
                <h3 className="text-white font-semibold text-sm mb-1.5">{q}</h3>
                <p className="text-neutral-400 text-xs sm:text-sm leading-relaxed">{a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="text-center">
          <h2 className="text-white font-cyber font-bold text-xl sm:text-2xl tracking-wide mb-4">
            Ready to see your first attacker?
          </h2>
          <button
            type="button"
            onClick={onGetStarted}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-accent text-white font-semibold text-sm hover:bg-accent/90 transition-colors shadow-lg shadow-accent/20"
          >
            Create your free account
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default BetaLandingView;
