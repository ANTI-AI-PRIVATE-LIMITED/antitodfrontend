import { describe, expect, spyOn, test, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import apiClient from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import { incidentsService } from '../../api/services/incidentsService';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('05 Incident Management Frontend — Endpoints, Service & Navigation Wiring', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('registers all /AdminRoutes/incidents endpoints cleanly', () => {
    expect(API_ENDPOINTS.INCIDENTS_LIST).toBe('/AdminRoutes/incidents');
    expect(API_ENDPOINTS.INCIDENT_DETAIL).toBe('/AdminRoutes/incidents/:caseId');
    expect(API_ENDPOINTS.INCIDENT_ASSIGN).toBe('/AdminRoutes/incidents/:caseId/assign');
    expect(API_ENDPOINTS.INCIDENT_STATUS).toBe('/AdminRoutes/incidents/:caseId/status');
  });

  test('incidentsService.list sends the status filter and returns cases', async () => {
    spies.push(
      spyOn(apiClient, 'get').mockImplementation(async (url: string, opts?: any) => {
        expect(url).toBe(API_ENDPOINTS.INCIDENTS_LIST);
        expect(opts?.params?.status).toBe('open');
        return {
          data: {
            total: 1,
            cases: [
              {
                caseId: 'case-1',
                customerId: 'cust-1',
                title: 'Repeated SSH brute force',
                severity: 'high',
                status: 'open',
                ownerAdminId: null,
                createdByAdminId: 'adm-1',
                resolutionNotes: null,
                createdAt: '2026-12-24T08:00:00.000Z',
                updatedAt: '2026-12-24T08:00:00.000Z',
                resolvedAt: null,
                closedAt: null,
              },
            ],
          },
        } as any;
      })
    );

    const result = await incidentsService.list({ status: 'open' });
    expect(result.total).toBe(1);
    expect(result.cases[0].title).toBe('Repeated SSH brute force');
  });

  test('acceptance: assign then close-with-notes call the right endpoints with the right body', async () => {
    spies.push(
      spyOn(apiClient, 'post').mockImplementation(async (url: string, body?: any) => {
        if (url === '/AdminRoutes/incidents/case-1/assign') {
          expect(body.ownerAdminId).toBe('adm-2');
          return { data: { caseId: 'case-1', ownerAdminId: 'adm-2', status: 'open' } } as any;
        }
        if (url === '/AdminRoutes/incidents/case-1/status') {
          expect(body.status).toBe('closed');
          expect(body.resolutionNotes).toContain('Confirmed internal pentest');
          return {
            data: { caseId: 'case-1', status: 'closed', resolutionNotes: body.resolutionNotes },
          } as any;
        }
        throw new Error(`Unexpected POST ${url}`);
      })
    );

    const assigned = await incidentsService.assign('case-1', 'adm-2');
    expect(assigned.ownerAdminId).toBe('adm-2');

    const closed = await incidentsService.updateStatus('case-1', 'closed', 'Confirmed internal pentest, not an attack.');
    expect(closed.status).toBe('closed');
    expect(closed.resolutionNotes).toContain('Confirmed internal pentest');
  });

  test('wires IncidentsPage into ViewRouter, navigation, and the route slug table', () => {
    const viewRouter = fs.readFileSync(path.join(ROOT, 'src/components/ViewRouter.tsx'), 'utf8');
    expect(viewRouter).toContain("import IncidentsPage from '../pages/IncidentsPage'");
    expect(viewRouter).toContain("case 'incidents':");

    const navigation = fs.readFileSync(path.join(ROOT, 'src/data/navigation.ts'), 'utf8');
    expect(navigation).toContain("id: 'incidents'");

    const routes = fs.readFileSync(path.join(ROOT, 'src/data/routes.ts'), 'utf8');
    expect(routes).toContain("incidents: 'incident-management'");

    const incidentsPage = fs.readFileSync(path.join(ROOT, 'src/pages/IncidentsPage.tsx'), 'utf8');
    expect(incidentsPage).not.toContain('--at-panel');
    expect(incidentsPage).toContain('bg-[var(--at-surface-raised)]');
    expect(incidentsPage).toContain('aria-expanded={showAssignMenu}');
  });
});
