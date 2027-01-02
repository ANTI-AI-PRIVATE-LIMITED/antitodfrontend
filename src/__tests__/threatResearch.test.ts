import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { API_ENDPOINTS } from '../../config/config';
import { researchService } from '../../api/services/researchService';
import { routeForView, viewForPath } from '../data/routes';
import { findNavItem } from '../data/navigation';

const ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Threat Research Frontend — Public Shareable Pages, Editorial Studio & News Workflow', () => {
  test('registers public, customer, and platform-staff research endpoints & navigation routes', () => {
    expect(API_ENDPOINTS.PUBLIC_RESEARCH).toBe('/PublicRoutes/research');
    expect(API_ENDPOINTS.STAFF_RESEARCH_REVIEW).toBe('/AdminRoutes/staff/research/:articleId/review');
    expect(API_ENDPOINTS.STAFF_RESEARCH_PUBLISH).toBe('/AdminRoutes/staff/research/:articleId/publish');

    expect(routeForView('research_studio')).toBe('/research-studio');
    expect(viewForPath('/research-studio')).toBe('research_studio');
    expect(findNavItem('research_studio')?.platformOnly).toBe(true);
  });

  test('demo dataset keeps drafts private from public lookups while staff studio sees drafts', async () => {
    const prevSearch = (globalThis as any).window?.location?.search;
    (globalThis as any).window = (globalThis as any).window || {};
    (globalThis as any).window.location = { search: '?demo=true' };

    try {
      const pubList = await researchService.listPublic();
      expect(pubList.articles.length).toBeGreaterThanOrEqual(2);
      expect(pubList.articles.some((a) => a.slug === 'unpublished-ransomware-extortion-draft')).toBe(false);

      const draftLookup = await researchService.getPublicBySlug('unpublished-ransomware-extortion-draft');
      expect(draftLookup).toBeNull();

      const staffList = await researchService.listStaff();
      expect(staffList.articles.some((a) => a.status === 'draft')).toBe(true);
    } finally {
      if (prevSearch !== undefined) {
        (globalThis as any).window.location.search = prevSearch;
      }
    }
  });

  test('wires public /research routes in AppRouter, Beta nav/footer, NewsPage handoff, and Staff Studio', () => {
    const routerSrc = readRel('src/AppRouter.tsx');
    expect(routerSrc).toContain('parsePublicResearchSlug');
    expect(routerSrc).toContain('PublicResearchPage');

    const navbarSrc = readRel('components/views/beta/BetaNavbar.tsx');
    const footerSrc = readRel('components/views/beta/BetaPricingFaqFooter.tsx');
    expect(navbarSrc).toContain('href="/research"');
    expect(footerSrc).toContain('href="/research"');

    const newsSrc = readRel('src/pages/NewsPage.tsx');
    expect(newsSrc).toContain('Reviewed Research');
    expect(newsSrc).toContain('Draft Research');
    expect(newsSrc).toContain('/research-studio?');

    const studioSrc = readRel('src/pages/ResearchStudioPage.tsx');
    expect(studioSrc).toContain('Approve Review');
    expect(studioSrc).toContain('Publish Live');
    expect(studioSrc).toContain('Verified Sources');
  });
});
