import assert from 'node:assert/strict';
import test from 'node:test';
import { pdfFilename } from './export';

test('PDF names include local generation time and preserve the card suffix', () => {
  const generatedAt = new Date(2026, 0, 3, 0, 5, 9);
  assert.equal(pdfFilename('', generatedAt), 'ekofriend-orders_2026-01-03_00_05_09.pdf');
  assert.equal(pdfFilename('-7', generatedAt), 'ekofriend-orders-7_2026-01-03_00_05_09.pdf');
});
