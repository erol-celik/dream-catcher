import { Frown, Meh, Smile } from 'lucide-react';

/** Display data for every sentiment the user or the AI can assign. */
export const SENTIMENTS = {
  NIGHTMARE: { label: 'Kabus', color: 'var(--sentiment-nightmare)', Icon: Frown },
  NEUTRAL: { label: 'Nötr', color: 'var(--sentiment-neutral)', Icon: Meh },
  GREAT: { label: 'Harika', color: 'var(--sentiment-great)', Icon: Smile },
  POSITIVE: { label: 'Olumlu', color: 'var(--sentiment-great)', Icon: Smile },
  NEGATIVE: { label: 'Olumsuz', color: 'var(--sentiment-nightmare)', Icon: Frown },
  MIXED: { label: 'Karışık', color: 'var(--sentiment-neutral)', Icon: Meh },
};

/** Sentiments the user can pick when writing a dream. */
export const USER_SENTIMENTS = ['NIGHTMARE', 'NEUTRAL', 'GREAT'];

export function getSentiment(key) {
  return SENTIMENTS[key] ?? SENTIMENTS.NEUTRAL;
}
