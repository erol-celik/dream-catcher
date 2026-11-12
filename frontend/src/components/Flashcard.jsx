import { useEffect, useState } from 'react';
import { FlashcardEngine } from '../services/FlashcardEngine';
import { db } from '../db/db';

const engine = new FlashcardEngine(db);

/** Shows a dream fact and, while `rotate` is true, swaps it every few seconds. */
const Flashcard = ({ rotate = true, intervalMs = 6000 }) => {
  const [card, setCard] = useState(null);

  useEffect(() => {
    let active = true;
    const next = async () => {
      const nextCard = await engine.getNextFlashcard();
      if (active) setCard(nextCard);
    };

    next();
    const timer = rotate ? setInterval(next, intervalMs) : null;

    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [rotate, intervalMs]);

  if (!card) return null;

  return (
    <div className="card flashcard" key={card.id}>
      <p className="card__title">{card.category}</p>
      <p className="flashcard__text">{card.text}</p>
    </div>
  );
};

export default Flashcard;
