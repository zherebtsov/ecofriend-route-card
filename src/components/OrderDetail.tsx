import { ArrowLeft, ArrowRight, Check, CheckCheck, Download, Info, RotateCcw } from 'lucide-react';
import type { Batch, Order, Progress } from '../lib/model';
import { RouteCard } from './RouteCard';

export function OrderDetail({ order, batch, progress, onBack, onCheck, onComplete, onExport, onNext }: {
  order: Order; batch: Batch; progress: Progress; onBack: () => void; onCheck: (id: string) => void;
  onComplete: () => void; onExport: () => void; onNext: (() => void) | null;
}) {
  const checked = order.items.filter(item => progress.checked[item.id]).length;
  const allChecked = order.items.length > 0 && checked === order.items.length;
  const completed = !!progress.completed[order.id];
  const hasErrors = batch.issues.some(issue => issue.row === order.row && issue.severity === 'error');

  return <main className="detail-main">
    <button className="back-button" onClick={onBack}><ArrowLeft size={20} />Все карточки</button>
    <RouteCard order={order} completed={completed} />
    <section className="detail-card detail-body detail-checklist" aria-labelledby="checklist-title">
      <div className="detail-section-label">
        <h2 id="checklist-title">Отметки сборки</h2>
        <span aria-live="polite">{checked} из {order.items.length}</span>
      </div>
      <div className="progress-track" role="progressbar" aria-label="Собрано позиций" aria-valuenow={checked} aria-valuemax={order.items.length} aria-valuemin={0}>
        <span style={{ width: `${order.items.length ? checked / order.items.length * 100 : 0}%` }} />
      </div>
      <div className="detail-items">{order.items.map(item => <label className={`detail-item ${progress.checked[item.id] ? 'checked' : ''}`} key={item.id}>
        <input type="checkbox" checked={!!progress.checked[item.id]} onChange={() => onCheck(item.id)} />
        <span className="item-check" aria-hidden="true">{progress.checked[item.id] ? <Check size={19} /> : null}</span>
        <div className="item-content"><div className="item-main"><b>{item.sku}</b></div></div>
      </label>)}</div>
      <p className="assembly-hint">
        {completed ? <CheckCheck size={18} /> : <Info size={17} />}
        <span>{completed ? 'Все позиции проверены. Заказ собран.' : allChecked ? 'Все позиции отмечены. Подтвердите сборку.' : 'Отметьте каждую позицию при сборке.'}</span>
      </p>
    </section>
    <div className="detail-actions">
      <button className={`button ${completed ? 'secondary' : 'primary'}`} disabled={!allChecked || hasErrors} onClick={onComplete}>
        {completed ? <RotateCcw size={19} /> : <Check size={20} />}{completed ? 'Отменить завершение' : 'Заказ собран'}
      </button>
      <button className="button secondary" onClick={onExport} disabled={hasErrors}><Download size={19} />Скачать / передать</button>
      {completed && onNext ? <button className="next-order" onClick={onNext}>Следующий заказ<ArrowRight size={17} /></button> : null}
    </div>
  </main>;
}
