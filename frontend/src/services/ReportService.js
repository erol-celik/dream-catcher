import api from '../api/axios';

const SETTLED = new Set(['COMPLETED', 'FAILED', 'INSUFFICIENT_DATA']);
const LAST_SEEN_KEY = 'dream_last_seen_report_id';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const ReportService = {
  /** Latest weekly report of the user, or null when there is none. */
  async getLatest() {
    const response = await api.get('/reports/latest');
    return response.status === 204 || !response.data ? null : response.data;
  },

  /** Polls until the latest report is finished. Resolves null on timeout. */
  async waitUntilSettled({ intervalMs = 3000, timeoutMs = 90000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      try {
        const report = await this.getLatest();
        if (report && SETTLED.has(report.status)) return report;
      } catch {
        // Temporary network problem: keep polling until the deadline.
      }
      if (Date.now() + intervalMs > deadline) return null;
      await sleep(intervalMs);
    }
  },

  isUnseen(report) {
    return Boolean(report) && report.status === 'COMPLETED' && String(report.id) !== localStorage.getItem(LAST_SEEN_KEY);
  },

  markSeen(report) {
    if (report) localStorage.setItem(LAST_SEEN_KEY, String(report.id));
  },
};
