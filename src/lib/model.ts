export interface Item {
  id: string;
  sku: string;
  description: string;
  quantity: number;
  fillColor?: string;
}

export interface Order {
  id: string;
  number: number; // Sequence used by existing card URLs.
  row: number;
  customer: string;
  address: string;
  delivery: string;
  items: Item[];
}

export interface ImportIssue {
  row?: number;
  cell?: string;
  severity: 'warning' | 'error';
  message: string;
}

export interface Batch {
  id: string;
  filename: string;
  sheet: string;
  orders: Order[];
  issues: ImportIssue[];
}

export interface SheetInput {
  name: string;
  rows: unknown[][];
  descriptionColors?: (string | undefined)[];
}

export interface Progress {
  checked: Record<string, boolean>;
  completed: Record<string, boolean>;
  pdfSelection?: Record<string, boolean>;
}

export const EMPTY_PROGRESS: Progress = { checked: {}, completed: {} };
export const numberFormat = new Intl.NumberFormat('ru-RU');
export const quantity = (n: number) => numberFormat.format(n);
export const total = (order: Order) => order.items.reduce((sum, item) => sum + item.quantity, 0);
export function plural(n: number, forms: [string, string, string]) {
  const mod = Math.abs(n) % 100;
  return forms[mod > 10 && mod < 20 ? 2 : mod % 10 === 1 ? 0 : mod % 10 >= 2 && mod % 10 <= 4 ? 1 : 2];
}
export const positions = (n: number) => `${n} ${plural(n, ['позиция', 'позиции', 'позиций'])}`;
export const ordersCount = (n: number) => `${n} ${plural(n, ['заказ', 'заказа', 'заказов'])}`;
