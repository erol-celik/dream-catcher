import { db } from '../db/db';
import { localDateTimeString } from '../utils/date';

function newRecord(fields) {
  return {
    clientId: crypto.randomUUID(),
    is_synced: 0,
    date: localDateTimeString(),
    updated_at: new Date().toISOString(),
    ...fields,
  };
}

/** Single place where local records are created, changed and removed. */
export const DreamStore = {
  isVisible(record) {
    return record.deleted !== 1;
  },

  isDream(record) {
    return record.type !== 'DUMMY_FOCUS';
  },

  createDream({ text, sentiment }) {
    return db.local_dreams.add(newRecord({ text, sentiment, type: 'DREAM' }));
  },

  addFocus(text) {
    return db.local_dreams.add(newRecord({ text: text.trim(), sentiment: 'NEUTRAL', type: 'DUMMY_FOCUS' }));
  },

  async updateDream(id, { text, sentiment }) {
    await db.local_dreams
      .where('id')
      .equals(id)
      .modify((record) => {
        if (record.text !== text) delete record.analysis;
        record.text = text;
        record.sentiment = sentiment;
        record.type = 'DREAM';
        record.is_synced = 0;
        record.updated_at = new Date().toISOString();
      });
  },

  /** Synced dreams become tombstones until the server confirms; local-only ones go at once. */
  async deleteDream(id) {
    const record = await db.local_dreams.get(id);
    if (!record) return;
    if (record.is_synced === 1 || record.serverId) {
      await db.local_dreams.update(id, { deleted: 1, is_synced: 0, updated_at: new Date().toISOString() });
    } else {
      await db.local_dreams.delete(id);
    }
  },
};
