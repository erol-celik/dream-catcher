import Dexie from 'dexie';

export const db = new Dexie('DreamCatcherDB');

db.version(2).stores({
  local_dreams: '++id, clientId, text, sentiment, is_synced, date'
});

db.version(3).stores({
  local_dreams: '++id, clientId, text, sentiment, is_synced, date, type',
  seen_flashcards: 'flashcardId, seenAt'
});

// v4: drops the full-text and sentiment indexes, adds serverId and the delete tombstone.
// Unindexed record fields: text, sentiment, updated_at, sync_error, analysis.
db.version(4).stores({
  local_dreams: '++id, clientId, is_synced, date, type, serverId, deleted',
  seen_flashcards: 'flashcardId, seenAt'
});
