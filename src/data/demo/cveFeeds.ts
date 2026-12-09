import type { CveFeedItem } from '../../../types';
import { DEMO_CVES } from './vulnerabilities';

export interface DemoCveFeedRecord {
  cve_id: string;
  description: string;
  cvss_score: number;
  published_date: string;
  last_modified_date: string;
}

export const DEMO_CVE_FEEDS: DemoCveFeedRecord[] = DEMO_CVES.map((cve) => ({
  cve_id: cve.id,
  description: cve.description,
  cvss_score: cve.cvssScore,
  published_date: cve.published,
  last_modified_date: cve.lastModified,
}));

/** Demo CVE records in the CveFeedItem shape the dashboard and feed views consume. */
export const DEMO_CVE_FEED_ITEMS: CveFeedItem[] = DEMO_CVE_FEEDS.map((r) => ({
  title: r.cve_id,
  link: `https://nvd.nist.gov/vuln/detail/${r.cve_id}`,
  description: r.description,
  pubDate: r.published_date,
  source: 'CVEFeed',
  category: r.cvss_score >= 7 ? 'High Sev' : 'Latest',
  cveIds: [r.cve_id],
}));
