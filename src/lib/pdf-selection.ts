import type { Batch, Progress } from './model';

export function pdfSelection(batch: Batch, overrides: Progress['pdfSelection']) {
  const errorRows = new Set(batch.issues.filter(issue => issue.severity === 'error').map(issue => issue.row));
  const orders = batch.orders.filter(order => {
    const complete = Boolean(order.customer && order.address && order.items.length) && !errorRows.has(order.row);
    return overrides?.[order.id] ?? complete;
  });
  return { orders, selectedIds: new Set(orders.map(order => order.id)), errorRows };
}
