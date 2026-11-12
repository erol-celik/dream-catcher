import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { db } from '../db/db';

beforeEach(async () => {
  await db.open();
});

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await Promise.all(db.tables.map((table) => table.clear()));
});
