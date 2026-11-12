import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Search, SearchX, X } from 'lucide-react';
import DreamCard from '../components/DreamCard';
import IconButton from '../components/ui/IconButton';
import EmptyState from '../components/ui/EmptyState';
import { SENTIMENTS, USER_SENTIMENTS } from '../constants/sentiments';
import { useDreamLog } from '../hooks/useDreamLog';
import { formatMonth } from '../utils/date';

const SEARCH_DEBOUNCE_MS = 300;

function useDebounced(value, delayMs) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Splits a date-sorted list into consecutive month groups. */
function groupByMonth(dreams) {
  const groups = [];
  dreams.forEach((dream) => {
    const month = formatMonth(dream.date);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.dreams.push(dream);
    else groups.push({ month, dreams: [dream] });
  });
  return groups;
}

const DreamLog = () => {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [sentiment, setSentiment] = useState(null);
  const query = useDebounced(searchInput, SEARCH_DEBOUNCE_MS).trim();

  const { dreams, hasMore, loadMore, isLoading, totalCount } = useDreamLog({ query, sentiment });

  // Load the next page when the end of the list scrolls into view.
  const sentinelRef = useRef(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) loadMore();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadMore, dreams.length]);

  const journalIsEmpty = !isLoading && totalCount === 0;

  return (
    <div className="page page--full">
      <header className="page-header">
        <IconButton label="Geri" onClick={() => navigate('/')}>
          <ArrowLeft size={24} />
        </IconButton>
        <h1>Rüya Günlüğü</h1>
      </header>

      {journalIsEmpty ? (
        <EmptyState
          icon={<BookOpen size={48} aria-hidden="true" />}
          title="Henüz rüya kaydetmedin"
          description="Yazdığın her rüya burada birikir."
        >
          <button type="button" className="btn btn--primary" onClick={() => navigate('/entry')}>
            İlk rüyanı yaz
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="log__search">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              placeholder="Rüyalarda ara..."
              aria-label="Rüyalarda ara"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            {searchInput && (
              <IconButton label="Aramayı temizle" className="log__clear" onClick={() => setSearchInput('')}>
                <X size={18} />
              </IconButton>
            )}
          </div>

          <div className="chip-row" role="group" aria-label="Hisse göre filtrele">
            <button
              type="button"
              className={`chip ${sentiment === null ? 'chip--active' : ''}`}
              aria-pressed={sentiment === null}
              onClick={() => setSentiment(null)}
            >
              Tümü
            </button>
            {USER_SENTIMENTS.map((key) => (
              <button
                key={key}
                type="button"
                className={`chip ${sentiment === key ? 'chip--active' : ''}`}
                aria-pressed={sentiment === key}
                onClick={() => setSentiment(key)}
              >
                {SENTIMENTS[key].label}
              </button>
            ))}
          </div>

          <div className="log__list">
            {!isLoading && dreams.length === 0 && (
              <EmptyState
                icon={<SearchX size={40} aria-hidden="true" />}
                title={query ? `"${query}" için sonuç bulunamadı` : 'Bu filtreyle eşleşen rüya yok'}
              />
            )}

            {groupByMonth(dreams).map((group) => (
              <section key={group.month}>
                <h2 className="log__month">{group.month}</h2>
                {group.dreams.map((dream) => (
                  <DreamCard key={dream.id} dream={dream} />
                ))}
              </section>
            ))}

            {hasMore && (
              <button ref={sentinelRef} type="button" className="btn btn--ghost btn--block" onClick={loadMore}>
                Daha fazla göster
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default DreamLog;
