import { expect, spyOn, test } from 'bun:test';
import api from '../../api/client';
import { billingService } from '../../api/services/billingService';
import { viewForPath } from '../data/routes';

test('billing alerts read and replace only the current customer settings', async () => {
  const data = { users: null, honeypots: 90, eventsThisMonth: 75 };
  const get = spyOn(api, 'get').mockResolvedValue({ data } as any);
  const put = spyOn(api, 'put').mockResolvedValue({ data } as any);
  try {
    expect(await billingService.getUsageAlerts()).toEqual(data);
    expect(get).toHaveBeenCalledWith('/AdminRoutes/billing/usage-alerts');
    expect(await billingService.saveUsageAlerts(data)).toEqual(data);
    expect(put).toHaveBeenCalledWith('/AdminRoutes/billing/usage-alerts', data);
    expect(viewForPath('/billing')).toBe('billing');
  } finally {
    get.mockRestore();
    put.mockRestore();
  }
});
