import { useEffect, useRef, useState } from 'react';
import { Check, Download, FileCode2, FileText, Info, LoaderCircle, Share2 } from 'lucide-react';
import { download, makeOfflineHtmlWithFont, makePdf, pdfFilename } from '../lib/export';
import { ordersCount, type Batch, type Order } from '../lib/model';
import { Dialog, Steps } from './Shell';

export function ExportDialog({ batch, orders, onClose, onSuccess }: { batch: Batch; orders: Order[]; onClose: () => void; onSuccess: (message: string) => void }) {
  const [format, setFormat] = useState('pdf');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState<File | null>(null);
  const [canShare, setCanShare] = useState(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function create() {
    setBusy(true); setError('');
    try {
      const cardSuffix = orders.length === 1 && batch.orders.length > 1 ? `-${orders[0].row}` : '';
      const data = format === 'pdf' ? await makePdf(orders) : await makeOfflineHtmlWithFont(batch, orders);
      if (!active.current) return;
      const name = format === 'pdf' ? pdfFilename(cardSuffix) : `ekofriend-orders${cardSuffix}.html`;
      const file = new File([data as BlobPart], name, { type: format === 'pdf' ? 'application/pdf' : 'text/html;charset=utf-8' });
      download(file, name);
      setReady(file);
      setCanShare(!!navigator.canShare?.({ files: [file] }));
      onSuccess(`${format === 'pdf' ? 'PDF' : 'HTML'} готов: ${ordersCount(orders.length)}. Можно отправить сборщику.`);
    } catch (e) { if (active.current) setError(e instanceof Error ? e.message : 'Не удалось создать файл. Попробуйте ещё раз.'); }
    finally { if (active.current) setBusy(false); }
  }
  async function share() {
    if (!ready) return;
    try { await navigator.share({ files: [ready], title: 'Маршрутные карточки ekofriend' }); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) setError('Не удалось открыть меню отправки. Отправьте скачанный файл через мессенджер.'); }
  }
  return <Dialog title="Передать на сборку" onClose={onClose}><Steps active={3} compact /><p className="dialog-description">{ordersCount(orders.length)}</p><div className="export-formats">{[
    { id: 'pdf', icon: FileText, title: 'PDF для отправки и печати', description: 'Каждый заказ — с новой страницы. Открывается на любом телефоне.' },
    { id: 'html', icon: FileCode2, title: 'HTML с отметками товаров', description: 'Автономные карточки с чек-листом. Сборщик открывает файл в браузере.' },
  ].map(option => <label key={option.id} className={`format-option ${format === option.id ? 'active' : ''}`}><input type="radio" name="format" value={option.id} checked={format === option.id} disabled={busy} onChange={() => { setFormat(option.id); setReady(null); }} /><option.icon size={25} strokeWidth={1.5} /><span><b>{option.title}</b><small>{option.description}</small></span><span className="radio-indicator">{format === option.id ? <Check size={13} /> : null}</span></label>)}</div><div className="info-note"><Info size={18} /><span>{format === 'pdf' ? 'Скачайте файл, затем отправьте его сборщику в привычном мессенджере. PDF содержит полные адреса и все позиции.' : 'Файл работает без интернета. Отметки хранятся у сборщика в браузере и не передаются менеджеру автоматически.'}</span></div>{error ? <div className="error-message" role="alert">{error}</div> : null}{ready ? <div className="export-success" role="status"><Check size={18} /><span>Файл готов и передан на скачивание.</span></div> : null}<div className="dialog-actions">{ready && canShare ? <button className="button primary" onClick={share}><Share2 size={18} />Отправить файл</button> : <button className="button primary" onClick={create} disabled={busy}>{busy ? <LoaderCircle className="spin" size={19} /> : <Download size={19} />}{busy ? 'Создаём карточки…' : `${ready ? 'Скачать ещё раз' : `Скачать ${format.toUpperCase()}`}`}</button>}<button className="button secondary" onClick={onClose} disabled={busy}>{ready ? 'Готово' : 'Отмена'}</button></div></Dialog>;
}
