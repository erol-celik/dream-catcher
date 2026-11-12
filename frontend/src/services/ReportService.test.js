import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

import api from '../api/axios';
import { ReportService } from './ReportService';

const report = (status) => ({ status: 200, data: { id: 3, status, title: 'Başlık', summary: 'Özet', recurringThemes: ['deniz'] } });

beforeEach(() => {
  api.get.mockReset();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('ReportService', () => {
  it('returns null when there is no report yet', async () => {
    api.get.mockResolvedValue({ status: 204, data: '' });
    expect(await ReportService.getLatest()).toBeNull();
    expect(api.get).toHaveBeenCalledWith('/reports/latest');
  });

  it('returns the report body', async () => {
    api.get.mockResolvedValue(report('COMPLETED'));
    expect(await ReportService.getLatest()).toMatchObject({ id: 3, status: 'COMPLETED' });
  });

  it('polls until the report settles', async () => {
    api.get
      .mockResolvedValueOnce(report('PENDING'))
      .mockResolvedValueOnce(report('PENDING'))
      .mockResolvedValueOnce(report('COMPLETED'));

    const pending = ReportService.waitUntilSettled({ intervalMs: 3000, timeoutMs: 90000 });
    await vi.advanceTimersByTimeAsync(6000);

    expect(await pending).toMatchObject({ status: 'COMPLETED' });
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  it('settles on a failed report', async () => {
    api.get.mockResolvedValue(report('FAILED'));
    expect(await ReportService.waitUntilSettled()).toMatchObject({ status: 'FAILED' });
  });

  it('gives up after the timeout', async () => {
    api.get.mockResolvedValue(report('PENDING'));
    const pending = ReportService.waitUntilSettled({ intervalMs: 3000, timeoutMs: 9000 });
    await vi.advanceTimersByTimeAsync(12000);
    expect(await pending).toBeNull();
  });

  it('keeps polling through a temporary network error', async () => {
    api.get.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(report('COMPLETED'));
    const pending = ReportService.waitUntilSettled({ intervalMs: 3000, timeoutMs: 9000 });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toMatchObject({ status: 'COMPLETED' });
  });
});
