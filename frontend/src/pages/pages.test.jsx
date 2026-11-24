import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  publicApi: { post: vi.fn() },
  setRefreshHandler: vi.fn(),
}));

import api from '../api/axios';
import { db } from '../db/db';
import { ToastProvider } from '../components/ui/Toast';
import DreamEntry from './DreamEntry';
import DreamDetail from './DreamDetail';
import DreamLog from './DreamLog';
import Dashboard from './Dashboard';
import WeeklyReport from './WeeklyReport';
import { localDateTimeString } from '../utils/date';

const NINE_WORDS = 'bir iki üç dört beş altı yedi sekiz dokuz';
const VALID = 'Denizde yüzüyordum, köpekbalıkları etrafımı sarmıştı ve kıyıya doğru hızla kaçmaya çalışıyordum';

const renderAt = (path) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/entry" element={<DreamEntry />} />
          <Route path="/entry/:id" element={<DreamEntry />} />
          <Route path="/log" element={<DreamLog />} />
          <Route path="/dream/:id" element={<DreamDetail />} />
          <Route path="/report" element={<WeeklyReport />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  );

const addDream = (over = {}) =>
  db.local_dreams.add({
    clientId: crypto.randomUUID(), text: VALID, sentiment: 'GREAT', is_synced: 1,
    date: '2026-11-10T08:00:00', type: 'DREAM', ...over,
  });

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  api.get.mockResolvedValue({ status: 204, data: '' });
});

describe('DreamEntry', () => {
  it('keeps saving disabled until ten words are written and shows the progress', async () => {
    renderAt('/entry');
    const save = screen.getByRole('button', { name: 'Kaydet' });

    fireEvent.change(screen.getByRole('textbox'), { target: { value: NINE_WORDS } });
    expect(screen.getByText('9 / 10 kelime')).toBeInTheDocument();
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: `${NINE_WORDS} on` } });
    expect(screen.getByText('10 kelime')).toBeInTheDocument();
    expect(save).toBeEnabled();
  });

  it('shows a validation problem inline instead of a browser alert', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderAt('/entry');

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'dün gece asdfasdf diye bir yerde yürüyordum ve sonra uyandım birden' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Bu metni çözemedik');
    expect(alert).not.toHaveBeenCalled();
    expect(await db.local_dreams.count()).toBe(0);
  });

  it('saves the dream, clears the draft and returns to the dashboard', async () => {
    renderAt('/entry');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: VALID } });
    await userEvent.click(screen.getByRole('radio', { name: 'Kabus' }));
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(async () => expect(await db.local_dreams.count()).toBe(1));
    expect((await db.local_dreams.toArray())[0]).toMatchObject({ text: VALID, sentiment: 'NIGHTMARE', type: 'DREAM', is_synced: 0 });
    expect(localStorage.getItem('dream_draft')).toBeNull();
    expect(await screen.findByText('DreamCatcher')).toBeInTheDocument();
  });

  it('keeps the draft when the user backs out and restores it next time', async () => {
    const first = renderAt('/entry');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'yarım kalan rüya' } });
    await userEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    first.unmount();

    renderAt('/entry');

    expect(screen.getByRole('textbox')).toHaveValue('yarım kalan rüya');
    expect(screen.getByText('Taslak geri yüklendi')).toBeInTheDocument();
  });

  it('loads the dream to edit from the URL alone', async () => {
    const id = await addDream({ sentiment: 'NIGHTMARE' });
    renderAt(`/entry/${id}`);

    expect(await screen.findByDisplayValue(VALID)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Kabus' })).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Rüyayı Düzenle' })).toBeInTheDocument();
  });

  it('updates the existing dream and marks it for sync', async () => {
    const id = await addDream({ serverId: 5 });
    renderAt(`/entry/${id}`);

    const edited = `${VALID} ama sonra uyandım`;
    fireEvent.change(await screen.findByDisplayValue(VALID), { target: { value: edited } });
    await userEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(async () => expect((await db.local_dreams.get(id)).text).toBe(edited));
    expect(await db.local_dreams.get(id)).toMatchObject({ is_synced: 0, serverId: 5 });
    expect(await db.local_dreams.count()).toBe(1);
  });
});

describe('DreamDetail', () => {
  it('explains why an unsynced dream cannot be analyzed yet', async () => {
    const id = await addDream({ is_synced: 0 });
    renderAt(`/dream/${id}`);

    expect(await screen.findByRole('button', { name: /Yapay Zeka ile Analiz Et/ })).toBeDisabled();
    expect(screen.getByText('Bu rüya henüz senkronize edilmedi. Bağlantı gelince analiz edebilirsin.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('analyzes by server id, shows the result and remembers it', async () => {
    const id = await addDream({ serverId: 42 });
    api.get.mockResolvedValue({ status: 200, data: { id: 42, tags: [], sentiment: 'GREAT' } });
    api.post.mockResolvedValue({ data: { tags: ['deniz', 'korku'], sentiment: 'NEGATIVE' } });
    renderAt(`/dream/${id}`);

    await userEvent.click(await screen.findByRole('button', { name: /Yapay Zeka ile Analiz Et/ }));

    expect(await screen.findByText('#deniz')).toBeInTheDocument();
    expect(screen.getByText('Baskın duygu: Olumsuz')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/dreams/42/analyze');
    expect((await db.local_dreams.get(id)).analysis).toEqual({ tags: ['deniz', 'korku'], sentiment: 'NEGATIVE' });
  });

  it('shows a stored analysis without calling the server', async () => {
    const id = await addDream({ serverId: 42, analysis: { tags: ['orman'], sentiment: 'POSITIVE' } });
    renderAt(`/dream/${id}`);

    expect(await screen.findByText('#orman')).toBeInTheDocument();
    expect(screen.getByText('Baskın duygu: Olumlu')).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('picks up tags the background analysis already produced', async () => {
    const id = await addDream({ serverId: 42 });
    api.get.mockResolvedValue({ status: 200, data: { id: 42, tags: ['uçmak'], sentiment: 'POSITIVE' } });
    renderAt(`/dream/${id}`);

    expect(await screen.findByText('#uçmak')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/dreams/42');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('tells the user when the analysis fails', async () => {
    const id = await addDream({ serverId: 42 });
    api.get.mockRejectedValue(new Error('offline'));
    api.post.mockRejectedValue({ response: { status: 500 } });
    renderAt(`/dream/${id}`);

    await userEvent.click(await screen.findByRole('button', { name: /Yapay Zeka ile Analiz Et/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Analiz sırasında bir hata oluştu');
  });

  it('explains when the AI service is unavailable', async () => {
    const id = await addDream({ serverId: 42 });
    api.post.mockRejectedValue({ response: { status: 503 } });
    renderAt(`/dream/${id}`);

    await userEvent.click(await screen.findByRole('button', { name: /Yapay Zeka ile Analiz Et/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Yapay zeka servisine şu an ulaşılamıyor');
  });

  it('shows a not-found state for an unknown id', async () => {
    renderAt('/dream/999');
    expect(await screen.findByText('Rüya bulunamadı')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Günlüğe dön' })).toBeInTheDocument();
  });

  it('deletes after confirmation and goes back to the journal', async () => {
    const id = await addDream({ serverId: 42, analysis: { tags: [], sentiment: 'NEUTRAL' } });
    renderAt(`/dream/${id}`);

    await userEvent.click(await screen.findByRole('button', { name: 'Rüyayı sil' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sil' }));

    await waitFor(async () => expect((await db.local_dreams.get(id)).deleted).toBe(1));
    expect(await screen.findByRole('heading', { name: 'Rüya Günlüğü' })).toBeInTheDocument();
    expect(screen.queryByText(VALID)).not.toBeInTheDocument();
  });
});

describe('DreamLog', () => {
  it('invites to write the first dream when the journal is empty', async () => {
    renderAt('/log');
    expect(await screen.findByText('Henüz rüya kaydetmedin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'İlk rüyanı yaz' })).toBeInTheDocument();
  });

  it('distinguishes an empty search result from an empty journal', async () => {
    await addDream();
    renderAt('/log');
    await screen.findByText(VALID);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zürafa' } });

    expect(await screen.findByText('"zürafa" için sonuç bulunamadı')).toBeInTheDocument();
  });

  it('groups dreams under month headings', async () => {
    await addDream({ date: '2026-11-10T08:00:00', text: 'kasım rüyası' });
    await addDream({ date: '2026-10-03T08:00:00', text: 'ekim rüyası' });
    renderAt('/log');

    expect(await screen.findByRole('heading', { name: 'Kasım 2026' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ekim 2026' })).toBeInTheDocument();
  });
});

describe('Dashboard', () => {
  it('offers both daily actions on an empty day', async () => {
    renderAt('/');
    expect(await screen.findByRole('button', { name: 'Bugün Rüya Gördün Mü?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rüya görmedim / Hatırlamıyorum' })).toBeInTheDocument();
  });

  it('opens the focus sheet instead of a browser prompt', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockImplementation(() => null);
    renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Rüya görmedim / Hatırlamıyorum' }));

    expect(screen.getByRole('dialog', { name: 'Sorun değil! Bugünkü odağın ne?' })).toBeInTheDocument();
    expect(prompt).not.toHaveBeenCalled();
  });

  it("shows today's dream in Turkish and opens it for editing", async () => {
    const id = await addDream({ date: localDateTimeString(), text: VALID });
    renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: /Bugünün Rüyası/ }));

    expect(await screen.findByRole('heading', { name: 'Rüyayı Düzenle' })).toBeInTheDocument();
    expect(screen.getByDisplayValue(VALID)).toBeInTheDocument();
    expect(id).toBeGreaterThan(0);
  });

  it("shows today's focus and still lets the user add a dream", async () => {
    await addDream({ date: localDateTimeString(), text: 'Spor yapmak', type: 'DUMMY_FOCUS' });
    renderAt('/');

    expect(await screen.findByText('Bugünün Odağı')).toBeInTheDocument();
    expect(screen.getByText('Spor yapmak')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rüyanı hatırladın mı? Ekle' })).toBeInTheDocument();
  });

  it('announces an unseen weekly report and opens it', async () => {
    api.get.mockResolvedValue({
      status: 200,
      data: {
        id: 9, status: 'COMPLETED', weekStart: '2026-11-02', weekEnd: '2026-11-08', dreamCount: 4,
        title: 'Kaçış Haftası', summary: 'Bu hafta kaçış teması öne çıktı.', recurringThemes: ['deniz', 'kaçış'],
      },
    });
    renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: /Haftalık bilinçaltı özetin hazır/ }));

    expect(await screen.findByRole('heading', { name: 'Kaçış Haftası' })).toBeInTheDocument();
    expect(screen.getByText('Bu hafta kaçış teması öne çıktı.')).toBeInTheDocument();
    expect(screen.getByText('#kaçış')).toBeInTheDocument();
    expect(localStorage.getItem('dream_last_seen_report_id')).toBe('9');
  });

  it('does not announce a report that was already opened', async () => {
    localStorage.setItem('dream_last_seen_report_id', '9');
    api.get.mockResolvedValue({ status: 200, data: { id: 9, status: 'COMPLETED', title: 'x', recurringThemes: [] } });
    renderAt('/');

    await screen.findByRole('button', { name: 'Bugün Rüya Gördün Mü?' });
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /Haftalık bilinçaltı özetin hazır/ })).not.toBeInTheDocument();
  });
});

describe('WeeklyReport', () => {
  it('explains when there is no report yet', async () => {
    renderAt('/report');
    expect(await screen.findByText('Henüz haftalık özetin yok')).toBeInTheDocument();
  });
});
