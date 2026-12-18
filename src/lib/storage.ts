import { EMPTY_PROGRESS, type Batch, type ImportIssue, type Progress } from './model';

const BATCH_KEY = 'ekofriend:batch:v1';
export function loadBatch(): Batch | null {
  try {
    const raw = JSON.parse(localStorage.getItem(BATCH_KEY) || 'null') as (Omit<Batch, 'issues'> & { issues: (ImportIssue & { excludable?: boolean })[] }) | null;
    if (!raw || typeof raw.id !== 'string' || !Array.isArray(raw.orders) || !Array.isArray(raw.issues)) return null;

    // Normalize validation from imports saved before manual PDF selection.
    raw.issues = raw.issues.filter(issue =>
      issue.cell !== 'E3' && !issue.message.endsWith('нет товаров с корректным количеством.')
    );
    for (const issue of raw.issues) {
      if (issue.row && issue.cell === `E${issue.row}`) issue.severity = 'warning';
    }

    // Older imports stored rows without customers as errors, sometimes with a placeholder order.
    const missingCustomerRows = new Set<number>();
    const warnings: ImportIssue[] = [];
    for (const issue of raw.issues) {
      const row = issue.row;
      if (row === undefined) continue;
      if (!issue.excludable && issue.message !== `В строке ${row} не указан заказчик.`) continue;

      missingCustomerRows.add(row);
      warnings.push({ row, cell: `A${row}`, severity: 'warning', message: `Строка ${row} пропущена: в столбце A не указан заказчик.` });
    }
    if (!missingCustomerRows.size) return raw;

    return {
      ...raw,
      orders: raw.orders.filter(order => !missingCustomerRows.has(order.row)),
      issues: [...raw.issues.filter(issue => issue.row === undefined || !missingCustomerRows.has(issue.row)), ...warnings],
    };
  } catch { return null; }
}
export function saveBatch(batch: Batch | null) {
  if (batch) localStorage.setItem(BATCH_KEY, JSON.stringify(batch));
  else localStorage.removeItem(BATCH_KEY);
}
export function loadProgress(batchId?: string): Progress {
  try {
    const value = JSON.parse(localStorage.getItem(`ekofriend:progress:v1:${batchId}`) || 'null');
    return value?.checked && value?.completed ? value : EMPTY_PROGRESS;
  } catch { return EMPTY_PROGRESS; }
}
export function saveProgress(batchId: string, progress: Progress) {
  localStorage.setItem(`ekofriend:progress:v1:${batchId}`, JSON.stringify(progress));
}
