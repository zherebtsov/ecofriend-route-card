import type { Batch, ImportIssue, Item, Order, SheetInput } from './model';
import { solidFillColor, workbookTheme } from './xlsx-colors';

export function cellValue(input: unknown): unknown {
  if (input === null || input === undefined || input instanceof Date) return input;
  if (typeof input !== 'object') return input;
  const value = input as Record<string, unknown>;
  if ('formula' in value || 'sharedFormula' in value) return 'result' in value ? cellValue(value.result) : { error: 'Нет сохранённого результата формулы' };
  if ('richText' in value && Array.isArray(value.richText)) return value.richText.map(t => t.text).join('');
  if ('text' in value) return value.text;
  return value;
}

export const text = (input: unknown) => {
  const value = cellValue(input);
  return value === null || value === undefined ? '' : typeof value === 'object' && !(value instanceof Date) ? '' : String(value).replace(/\s+/g, ' ').trim();
};

function columnName(index: number) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}

export function parseSheet(sheet: SheetInput, filename: string, fingerprint: string): Batch {
  const { rows } = sheet;
  const headers = rows[0] ?? [];
  if (!headers.slice(5).some(value => text(value))) throw new Error('В первой строке, начиная с колонки F, не найдены артикулы. Проверьте выбранный лист и структуру таблицы.');
  const issues: ImportIssue[] = [];
  const orders: Order[] = [];
  const width = Math.max(headers.length, ...rows.map(row => row?.length ?? 0));
  for (let index = 3; index < rows.length; index++) {
    const row = rows[index];
    if (!row) continue;
    const sourceRow = index + 1;
    const customer = text(row[0]);
    const address = text(row[4]);
    const delivery = text(row[3]);
    if (!address && !delivery && /^(лист|итого|всего)$/i.test(customer)) {
      issues.push({ row: sourceRow, severity: 'warning', message: `Строка ${sourceRow} «${customer}» пропущена как служебная.` });
      continue;
    }
    const id = `${fingerprint}:${sheet.name}:${sourceRow}`;
    const items: Item[] = [];
    const orphanCells: string[] = [];
    for (let col = 5; col < width; col++) {
      const value = cellValue(row[col]);
      if (value === undefined || value === null || value === 0) continue;
      const cell = `${columnName(col)}${sourceRow}`;
      const sku = text(headers[col]);
      const normalised = typeof value === 'string' ? value.replace(/[\s\u00a0]/g, '').replace(',', '.') : value;
      if (normalised === '') continue;
      const n = typeof normalised === 'number' ? normalised : typeof normalised === 'string' && /^\d+(?:\.\d+)?$/.test(normalised) ? Number(normalised) : NaN;
      if (n === 0) continue;
      if (!customer) {
        orphanCells.push(`${cell}: ${text(value) || 'ошибка значения'}`);
        continue;
      }
      if (!Number.isSafeInteger(n) || n < 0) {
        issues.push({ row: sourceRow, cell, severity: 'error', message: `${cell}: количество должно быть целым неотрицательным числом. Формулам нужен сохранённый результат из Excel.` });
        continue;
      }
      if (!sku) {
        issues.push({ row: sourceRow, cell, severity: 'error', message: `${cell}: есть количество ${n}, но артикул в первой строке не указан.` });
        continue;
      }
      items.push({ id: `${id}:${col}`, sku, description: text(rows[1]?.[col]), quantity: n, fillColor: sheet.descriptionColors?.[col] });
    }
    if (!customer && !address && !delivery && !orphanCells.length) continue;

    const warnings: string[] = [];
    if (!customer) warnings.push(`Не указан заказчик (A${sourceRow}).`);
    if (!address) warnings.push(`Не указан адрес доставки (E${sourceRow}).`);
    if (!items.length && !orphanCells.length) warnings.push('В заказе нет товаров.');
    if (warnings.length) {
      const context = customer ? `«${customer}»` : 'карточка не создана';
      if (!customer && address) warnings.push(`Адрес доставки: ${address}.`);
      if (orphanCells.length) warnings.push(`Количества: ${orphanCells.join(', ')}.`);
      issues.push({
        row: sourceRow,
        cell: !customer ? `A${sourceRow}` : !address ? `E${sourceRow}` : undefined,
        severity: 'warning',
        message: `Строка ${sourceRow}, ${context}. ${warnings.join(' ')}`,
      });
    }
    if (!customer) continue;
    orders.push({ id, number: orders.length + 1, row: sourceRow, customer, address, delivery, items });
  }
  if (!orders.length && !issues.some(issue => issue.cell === `A${issue.row}`)) {
    throw new Error('На выбранном листе нет заказов. Заказчики и количества должны начинаться с четвёртой строки.');
  }
  return { id: `${fingerprint}:${sheet.name}`, filename, sheet: sheet.name, orders, issues };
}

export async function readWorkbook(buffer: ArrayBuffer): Promise<SheetInput[]> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch (error) {
    // ExcelJS 4.4 expects unprefixed SpreadsheetML element names.
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(buffer);
    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    if (!workbookXml?.includes('<x:workbook ')) throw error;
    const namespace = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    for (const file of zip.file(/^xl\/(workbook|styles|sharedStrings|worksheets\/sheet\d+)\.xml$/)) {
      const xml = await file.async('string');
      if (xml.includes(namespace)) {
        zip.file(file.name, xml.replace(namespace, namespace.replace('xmlns:x', 'xmlns')).replace(/<(\/?)x:/g, '<$1'));
      }
    }
    await workbook.xlsx.load(await zip.generateAsync({ type: 'arraybuffer' }));
  }
  const theme = workbookTheme(workbook.model.themes);
  return workbook.worksheets.filter(sheet => sheet.state !== 'veryHidden').map(sheet => {
    if (sheet.rowCount > 10000 || sheet.columnCount > 512) throw new Error('Таблица слишком большая. Оставьте до 10 000 строк и 512 столбцов.');
    const rows: unknown[][] = [];
    sheet.eachRow({ includeEmpty: true }, (row, index) => {
      const values: unknown[] = [];
      rows[index - 1] = values;
      if (index === 3) return;
      row.eachCell((cell, column) => {
        if (column >= 6 || (index >= 4 && (column === 1 || column === 4 || column === 5))) {
          values[column - 1] = cell.value;
        }
      });
    });
    const descriptionColors = rows[0]?.map((_, index) => index >= 5 ? solidFillColor(sheet.getCell(2, index + 1).fill, theme) : undefined);
    return { name: sheet.name, rows, descriptionColors };
  });
}

export async function fingerprint(buffer: ArrayBuffer) {
  if (globalThis.crypto?.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
  }
  // HTTP over a local network may not expose SubtleCrypto. This ID is only a local storage key.
  let hash = 2166136261;
  for (const byte of new Uint8Array(buffer)) hash = Math.imul(hash ^ byte, 16777619);
  return `local-${(hash >>> 0).toString(16)}-${buffer.byteLength}`;
}
