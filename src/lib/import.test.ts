import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseSheet, readWorkbook } from './import';
import type { SheetInput } from './model';
import { pdfSelection } from './pdf-selection';
import { routeCard } from './route-card';
import { total } from './model';
import { makeOfflineHtml } from './export';
import { cardHeaderColor } from './card-colors';

const sheet = (body: unknown[][], date: unknown = new Date('2026-11-27T00:00:00Z')): SheetInput => ({
  name: 'Заказы', rows: [[null, null, null, null, null, 'SKU-01', 'SKU-02'], [null, null, null, null, null, 'Товар 1', 'Товар 2'], [null, null, 'УПД', 'Доставка', date, 999999, 999999], ...body],
});

test('demo workbook isolates incomplete rows and exports only valid orders by default', async () => {
  const source = await readFile(new URL('../../public/example.xlsx', import.meta.url));
  const buffer = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) as ArrayBuffer;
  const sheets = await readWorkbook(buffer);
  assert.equal(sheets.length, 1);
  assert.equal(sheets[0].descriptionColors?.[7], '#D9D2E9');
  const batch = parseSheet(sheets[0], 'example.xlsx', 'test');
  assert.equal(batch.orders.length, 14);
  assert.equal(batch.orders.reduce((sum, order) => sum + total(order), 0), 3360);
  assert.equal(batch.orders[0].customer, 'Демо 01');
  assert.equal(batch.orders[0].items[0].sku, 'ДЕМО-001');
  assert.equal(batch.orders[0].items[0].quantity, 500);
  assert.equal(batch.orders[0].items[0].fillColor, '#BDE8FF');
  assert.equal(batch.orders[0].items[1].sku, 'ДЕМО-002');
  assert.equal(batch.orders[3].items[0].quantity, 1200);
  assert.deepEqual(batch.issues.filter(i => i.severity === 'warning').map(i => i.row), [10, 11, 12, 13, 14, 15, 21]);
  assert.deepEqual(batch.issues.filter(i => i.severity === 'error').map(i => i.cell), ['F16', 'G17', 'H18', 'K19']);
  assert.deepEqual(pdfSelection(batch, undefined).orders.map(o => o.row), [4, 5, 6, 7, 8, 9, 22]);
});

test('missing customer warning retains the cell coordinate in a wide sheet', () => {
  const row: unknown[] = [];
  row[165] = 4430;
  const batch = parseSheet(sheet([row]), 'wide.xlsx', 'test');
  assert.match(batch.issues[0].message, /FJ4: 4430/);
});

test('zeros and blanks excluded; B ignored; cached formula and rich-text values preserved', () => {
  const batch = parseSheet(sheet([
    ['Заказ 1', 999, 100, 'с 10 до 18', 'Полный адрес и инструкция', 0, '1 000'],
    ['Заказ 2', 0, null, null, 'Адрес 2', { formula: '1+1', result: 2 }, null],
    [{ richText: [{ text: 'Имя ' }, { text: 'заказчика' }] }, null, null, null, 'Адрес 3', '', 5],
  ]), 'source.xlsx', 'test');
  assert.equal(batch.orders[0].items.length, 1);
  assert.equal(batch.orders[0].items[0].quantity, 1000);
  assert.equal(batch.orders[0].delivery, 'с 10 до 18');
  assert.equal(batch.orders[1].items[0].quantity, 2);
  assert.equal(batch.orders[2].customer, 'Имя заказчика');
  assert.equal(batch.issues.length, 0);
});

test('invalid, fractional, negative and uncached formula quantities identify the invalid cell', () => {
  for (const value of [-1, 1.5, 'пять', { formula: '1+1' }, { error: '#VALUE!' }, true]) {
    const batch = parseSheet(sheet([['Заказ', null, null, null, 'Адрес', value, 2]]), 'source.xlsx', 'test');
    assert.ok(batch.issues.some(issue => issue.severity === 'error' && issue.cell === 'F4'), String(value));
    assert.equal(batch.orders[0].items.length, 1);
  }
});

test('missing address warns and missing SKU flags the affected cell', () => {
  const data = sheet([['Заказ', null, 123, null, null, 2, 1]], '31.02.2026');
  data.rows[0][6] = null;
  const batch = parseSheet(data, 'source.xlsx', 'test');
  assert.equal(batch.orders.length, 1);
  assert.ok(batch.issues.some(i => i.cell === 'E4' && i.severity === 'warning'));
  assert.ok(batch.issues.some(i => i.cell === 'G4' && i.severity === 'error'));
});

test('PDF selection keeps incomplete customers available, isolates errors and respects overrides in sheet order', () => {
  const batch = parseSheet(sheet([
    ['Полный', null, null, null, 'Адрес', 1],
    ['Без адреса', null, null, null, null, 2],
    ['Без товаров', null, null, null, 'Адрес', 0],
    ['Только имя'],
    ['Ошибка', null, null, null, 'Адрес', -5, 3],
    ['Ещё один', null, null, null, 'Адрес', 1],
    ['Итого', null, null, null, null, 4],
  ]), 'source.xlsx', 'test');
  const rows = (overrides?: Record<string, boolean>) => pdfSelection(batch, overrides).orders.map(order => order.row);
  assert.deepEqual(batch.orders.map(order => order.row), [4, 5, 6, 7, 8, 9]);
  assert.deepEqual(batch.issues.filter(issue => issue.severity === 'error').map(i => i.cell), ['F8']);
  assert.deepEqual(rows(), [4, 9]);
  const [first, noAddress, empty, nameOnly, partial, last] = batch.orders;
  assert.deepEqual(rows({ [first.id]: false, [last.id]: false }), []);
  assert.deepEqual(rows({ [first.id]: false, [partial.id]: true, [empty.id]: true, [noAddress.id]: true, [nameOnly.id]: true }), [5, 6, 7, 8, 9]);
});

test('reports all missing fields once per populated row without blocking PDF selection', () => {
  const batch = parseSheet(sheet([
    ['Первый', null, null, null, 'Улица 1', 0, '0'],
    ['Второй', null, null, null, '', 3],
    [null, null, null, null, 'Улица 3', 4],
    [null, null, null, null, null, 2, 8],
    ['Пятый'],
    [null, null, null, null, 'Улица 6'],
    [null, null, 'служебное', null, null, ' ', { formula: '1-1', result: 0 }],
    ['Полный', null, null, null, 'Улица 8', 5],
  ]), 'source.xlsx', 'test');
  assert.deepEqual(batch.issues.map(issue => issue.row), [4, 5, 6, 7, 8, 9]);
  assert.ok(batch.issues.every(issue => issue.severity === 'warning' && issue.message.includes(`Строка ${issue.row}`)));
  const messages = batch.issues.map(issue => issue.message);
  assert.match(messages[0], /Первый.*нет товаров/);
  assert.match(messages[1], /Второй.*не указан адрес доставки.*E5/i);
  assert.match(messages[2], /не указан заказчик.*A6.*Улица 3/i);
  assert.match(messages[3], /не указан заказчик.*A7.*не указан адрес доставки.*E7.*F7: 2.*G7: 8/i);
  assert.match(messages[4], /Пятый.*не указан адрес доставки.*нет товаров/i);
  assert.match(messages[5], /не указан заказчик.*нет товаров.*Улица 6/i);
  assert.deepEqual(batch.orders.map(order => order.row), [4, 5, 8, 11]);
  assert.deepEqual(pdfSelection(batch, undefined).orders.map(order => order.row), [11]);
});

test('skips rows without customers before validating quantities and continues with subsequent orders', () => {
  const batch = parseSheet(sheet([
    [null, null, 123, null, 'Адрес', 'не число', 1],
    [],
    [' \t ', null, null, 'Доставка', null, 2],
    ['Заказ', null, null, null, 'Адрес клиента', 5],
  ]), 'source.xlsx', 'test');

  assert.deepEqual(batch.orders.map(order => [order.number, order.row]), [[1, 7]]);
  assert.deepEqual(batch.issues.map(issue => [issue.cell, issue.severity]), [['A4', 'warning'], ['A6', 'warning']]);
});

test('returns warnings when every populated row has no customer', () => {
  const batch = parseSheet(sheet([[null, null, null, null, null, 2]]), 'source.xlsx', 'test');

  assert.equal(batch.orders.length, 0);
  assert.deepEqual(batch.issues.map(issue => [issue.cell, issue.severity]), [['A4', 'warning']]);
});

test('reads the description-cell fill and keeps the original row on expanded cards', async () => {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Заказы');
  worksheet.getCell('F1').value = 'SKU-01';
  worksheet.getCell('F1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF000000' } };
  worksheet.getCell('F2').value = 'Полное описание';
  worksheet.getCell('F2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D2E9' } };
  worksheet.getCell('G1').value = 'SKU-02';
  worksheet.getCell('G2').value = 'Тематическая заливка';
  const themeColor = { theme: 1, tint: 0.5 };
  worksheet.getCell('G2').fill = { type: 'pattern', pattern: 'solid', fgColor: themeColor };
  worksheet.getCell('E3').value = '27.11.2026';
  worksheet.getRow(7).values = ['Заказчик', null, '---', null, 'Адрес', 500, 300];

  const [input] = await readWorkbook(await workbook.xlsx.writeBuffer());
  const batch = parseSheet(input, 'source.xlsx', 'test');
  assert.equal(batch.orders[0].row, 7);
  assert.deepEqual(batch.orders[0].items.map(item => item.fillColor), ['#D9D2E9', '#808080']);
  const html = makeOfflineHtml(batch, batch.orders);
  assert.match(html, /<b>7<\/b>/);
  assert.doesNotMatch(html, /УПД|27\.11\.2026|ноября/);
  assert.equal(input.rows[2][4], undefined);
  assert.equal(input.rows[6][2], undefined);
  assert.match(html, /background-color:#D9D2E9/);
  assert.match(html, /Полное описание/);
});

test('card header colors are unique across all supported rows', () => {
  const colors = Array.from({ length: 9997 }, (_, index) => cardHeaderColor(index + 4));
  assert.equal(new Set(colors).size, colors.length);
  assert.ok(colors.every(color => /^#[0-9a-f]{6}$/.test(color)));
});

test('E3 and column C have no effect on orders, warnings or card details', () => {
  const parse = (date: unknown, document: unknown) => parseSheet(sheet([
    ['Клиент', null, document, 'Курьер', 'Адрес', 10],
    [null, null, document],
  ], date), 'a.xlsx', 'x');
  const batch = parse(null, null);
  assert.deepEqual(batch.issues, []);
  assert.deepEqual(parse('31.02.2026', { error: '#VALUE!' }), batch);
  assert.deepEqual(parse('27.11.2026', '12345'), batch);
  assert.deepEqual(routeCard(batch.orders[0]).details.map(field => field.label), ['Заказчик', 'Адрес']);
});

test('HTML export escapes workbook content, includes full addresses and all items', () => {
  const batch = parseSheet(sheet([['<script>alert(1)</script>', null, null, null, 'Адрес "А" & <Б>', 500, 100]]), 'a.xlsx', 'x');
  const html = makeOfflineHtml(batch, batch.orders);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('Адрес &quot;А&quot; &amp; &lt;Б&gt;'));
  assert.ok(html.includes('SKU-01'));
  assert.ok(html.includes('SKU-02'));
  assert.ok(html.includes('500 шт'));
  assert.ok(html.includes('100 шт'));
});
