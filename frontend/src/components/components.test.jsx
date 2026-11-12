import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../db/db';
import { ToastProvider, useToast } from './ui/Toast';
import BottomSheet from './ui/BottomSheet';
import SentimentPicker from './SentimentPicker';
import FocusSheet from './FocusSheet';
import WeekStrip from './WeekStrip';
import StreakWidget from './StreakWidget';
import SyncStatusBadge from './SyncStatusBadge';

afterEach(() => vi.useRealTimers());

describe('Toast', () => {
  const Trigger = () => {
    const toast = useToast();
    return <button onClick={() => toast.show('Rüyan kaydedildi', { type: 'success' })}>göster</button>;
  };

  it('shows a message and removes it after a while', () => {
    vi.useFakeTimers();
    render(<ToastProvider><Trigger /></ToastProvider>);

    fireEvent.click(screen.getByText('göster'));
    expect(screen.getByRole('status')).toHaveTextContent('Rüyan kaydedildi');

    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText('Rüyan kaydedildi')).not.toBeInTheDocument();
  });

  it('is a harmless no-op without a provider', () => {
    render(<Trigger />);
    expect(() => fireEvent.click(screen.getByText('göster'))).not.toThrow();
  });
});

describe('BottomSheet', () => {
  it('renders nothing while closed', () => {
    render(<BottomSheet open={false} onClose={() => {}} title="Başlık">içerik</BottomSheet>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on Escape and on backdrop click, but not on content click', () => {
    const onClose = vi.fn();
    render(<BottomSheet open onClose={onClose} title="Başlık"><p>içerik</p></BottomSheet>);

    expect(screen.getByRole('dialog', { name: 'Başlık' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('içerik'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('SentimentPicker', () => {
  it('marks the current value and reports a new choice', () => {
    const onChange = vi.fn();
    render(<SentimentPicker value="NEUTRAL" onChange={onChange} />);

    expect(screen.getByRole('radio', { name: 'Nötr' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Harika' }));
    expect(onChange).toHaveBeenCalledWith('GREAT');
  });
});

describe('FocusSheet', () => {
  it('saves the focus as an entry for today and closes', async () => {
    const onClose = vi.fn();
    render(<FocusSheet open onClose={onClose} />);

    const save = screen.getByRole('button', { name: 'Kaydet' });
    expect(save).toBeDisabled();

    await userEvent.type(screen.getByRole('textbox'), 'Spor yapmak');
    await userEvent.click(save);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await db.local_dreams.toArray()).toMatchObject([{ text: 'Spor yapmak', type: 'DUMMY_FOCUS' }]);
  });
});

describe('WeekStrip', () => {
  it('shows the last seven days with their state', () => {
    render(
      <WeekStrip
        today="2026-11-14"
        records={[
          { date: '2026-11-14T08:00:00', type: 'DREAM' },
          { date: '2026-11-14T09:00:00', type: 'DUMMY_FOCUS' },
          { date: '2026-11-13T08:00:00', type: 'DUMMY_FOCUS' },
          { date: '2026-11-13T09:00:00', type: 'DREAM' },
          { date: '2026-11-12T08:00:00', type: 'DUMMY_FOCUS' },
          { date: '2026-11-01T08:00:00', type: 'DREAM' },
        ]}
      />
    );

    const days = screen.getAllByRole('listitem');
    expect(days.map((d) => d.dataset.state)).toEqual(['empty', 'empty', 'empty', 'empty', 'focus', 'dream', 'dream']);
    expect(days[6]).toHaveAttribute('aria-current', 'date');
    expect(days[6]).toHaveAccessibleName('Cumartesi: rüya kaydedildi');
    expect(days[4]).toHaveAccessibleName('Perşembe: odak kaydedildi');
    expect(days[0]).toHaveAccessibleName('Pazar: kayıt yok');
  });
});

describe('StreakWidget', () => {
  it('shows the streak and nudges when today is still empty', () => {
    render(<StreakWidget dates={['2026-11-13T08:00:00', '2026-11-12T08:00:00']} today="2026-11-14" />);
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Bugün henüz kayıt yok')).toBeInTheDocument();
  });

  it('celebrates an active day', () => {
    render(<StreakWidget dates={['2026-11-14T08:00:00']} today="2026-11-14" />);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('gündür buradasın')).toBeInTheDocument();
  });
});

describe('SyncStatusBadge', () => {
  it('stays hidden when online and everything is synced', async () => {
    await db.local_dreams.add({ clientId: 'a', is_synced: 1, date: '2026-11-14T08:00:00', type: 'DREAM' });
    const { container } = render(<SyncStatusBadge />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it('counts records waiting for sync', async () => {
    await db.local_dreams.bulkAdd([
      { clientId: 'a', is_synced: 0, date: '2026-11-14T08:00:00', type: 'DREAM' },
      { clientId: 'b', is_synced: 0, date: '2026-11-14T09:00:00', type: 'DREAM' },
    ]);
    render(<SyncStatusBadge />);
    expect(await screen.findByText('2 kayıt senkron bekliyor')).toBeInTheDocument();
  });

  it('explains offline mode and hides again when back online', async () => {
    render(<SyncStatusBadge />);

    act(() => window.dispatchEvent(new Event('offline')));
    expect(screen.getByText('Çevrimdışı — kayıtların cihazında güvende')).toBeInTheDocument();

    act(() => window.dispatchEvent(new Event('online')));
    expect(screen.queryByText(/Çevrimdışı/)).not.toBeInTheDocument();
  });
});
