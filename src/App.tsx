import { useEffect, useRef, useState } from 'react';
import { CheckCheck, FileSpreadsheet, X } from 'lucide-react';
import { Header, Footer, Dialog, Steps } from './components/Shell';
import { UploadScreen } from './components/UploadScreen';
import { OrdersScreen } from './components/OrdersScreen';
import { OrderDetail } from './components/OrderDetail';
import { ExportDialog } from './components/ExportDialog';
import { download, makePdf, pdfFilename } from './lib/export';
import { fingerprint, parseSheet, readWorkbook } from './lib/import';
import { EMPTY_PROGRESS, ordersCount, type Batch, type Order, type Progress, type SheetInput } from './lib/model';
import { loadBatch, loadProgress, saveBatch, saveProgress } from './lib/storage';

const hashNumber = () => Number(window.location.hash.match(/^#card-(\d+)$/)?.[1]) || 0;
type PdfExport = { status: 'idle' | 'pending' | 'done' } | { status: 'error'; message: string };

export default function App() {
  const [batch, setBatch] = useState<Batch | null>(loadBatch);
  const [progress, setProgress] = useState<Progress>(() => loadProgress(batch?.id));
  const [activeNumber, setActiveNumber] = useState(hashNumber);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exportOrders, setExportOrders] = useState<Order[] | null>(null);
  const [pdfExport, setPdfExport] = useState<PdfExport>({ status: 'idle' });
  const pdfJob = useRef<AbortController | null>(null);
  const downloadButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<{ sheets: SheetInput[]; filename: string; id: string } | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [toast, setToast] = useState<{ message: string; placement: 'default' | 'top-right' } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const handler = () => { setActiveNumber(hashNumber()); window.scrollTo(0, 0); };
    window.addEventListener('popstate', handler);
    window.addEventListener('hashchange', handler);
    return () => { window.removeEventListener('popstate', handler); window.removeEventListener('hashchange', handler); clearTimeout(toastTimer.current); pdfJob.current?.abort(); };
  }, []);
  const navigate = (number = 0) => {
    window.history.pushState(null, '', `${window.location.pathname}${number ? `#card-${number}` : ''}`);
    setActiveNumber(number);
    window.scrollTo(0, 0);
  };
  const notify = (message: string, placement: 'default' | 'top-right' = 'default') => {
    setToast({ message, placement }); clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 6500);
  };
  function applyBatch(next: Batch) {
    setBatch(next); setProgress(loadProgress(next.id)); setError(''); setPending(null); navigate();
    try { saveBatch(next); } catch { notify('Хранилище браузера недоступно. После закрытия страницы файл понадобится загрузить снова.'); }
  }
  async function importBuffer(buffer: ArrayBuffer, filename: string) {
    const [sheets, id] = await Promise.all([readWorkbook(buffer), fingerprint(buffer)]);
    if (!sheets.length) throw new Error('В файле нет доступных листов.');
    if (sheets.length > 1) { setPending({ sheets, filename, id }); setSheetIndex(0); }
    else applyBatch(parseSheet(sheets[0], filename, id));
  }
  async function handleFile(file: File) {
    if (loading) return;
    setError('');
    if (!/\.xlsx$/i.test(file.name)) { setError('Нужен файл Excel в формате .xlsx. Сохраните таблицу в этом формате и выберите её снова.'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('Файл больше 10 МБ. Удалите лишние листы или изображения и попробуйте снова.'); return; }
    setLoading(true);
    try { await importBuffer(await file.arrayBuffer(), file.name); }
    catch (e) { setError(e instanceof Error && !/zip|central directory|invalid signature|end of/i.test(e.message) ? e.message : 'Не удалось открыть Excel. Проверьте, что файл не повреждён и не защищён паролем.'); }
    finally { setLoading(false); }
  }
  function updateProgress(next: Progress) {
    setProgress(next);
    if (batch) try { saveProgress(batch.id, next); } catch { notify('Отметки доступны до закрытия страницы: браузер не разрешил их сохранить.'); }
  }
  const activeOrder = batch?.orders.find(o => o.number === activeNumber);
  const checkItem = (id: string) => {
    if (!activeOrder) return;
    const checked = { ...progress.checked, [id]: !progress.checked[id] };
    updateProgress({ ...progress, checked, completed: { ...progress.completed, [activeOrder.id]: false } });
  };
  const complete = () => {
    if (!activeOrder || !activeOrder.items.every(item => progress.checked[item.id]) || batch?.issues.some(i => i.row === activeOrder.row && i.severity === 'error')) return;
    const done = !progress.completed[activeOrder.id];
    updateProgress({ ...progress, completed: { ...progress.completed, [activeOrder.id]: done } });
    if (done) notify(`Карточка ${activeOrder.row}: заказ собран`);
  };
  function selectForPdf(id: string, included: boolean) {
    if (pdfJob.current) return;
    updateProgress({ ...progress, pdfSelection: { ...progress.pdfSelection, [id]: included } });
    setPdfExport({ status: 'idle' });
  }
  async function downloadCards(orders: Order[]) {
    if (!orders.length || pdfJob.current) return;

    const job = new AbortController();
    pdfJob.current = job;
    setPdfExport({ status: 'pending' });
    try {
      const bytes = await makePdf(orders);
      if (job.signal.aborted) return;

      download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), pdfFilename());
      setPdfExport({ status: 'done' });
      notify(`PDF готов: ${ordersCount(orders.length)}.`, 'top-right');
    } catch (error) {
      if (!job.signal.aborted) {
        setPdfExport({ status: 'error', message: error instanceof Error ? error.message : 'Не удалось создать PDF. Попробуйте ещё раз.' });
      }
    } finally {
      if (pdfJob.current === job) pdfJob.current = null;
    }
  }
  function newFile() {
    pdfJob.current?.abort();
    pdfJob.current = null;
    setPdfExport({ status: 'idle' });
    setBatch(null); setProgress(EMPTY_PROGRESS); setError(''); navigate();
    try { saveBatch(null); } catch { /* The current session still clears the list. */ }
  }
  function scrollToDownload() {
    const button = downloadButton.current;
    if (!button) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    button.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'center' });
    button.focus({ preventScroll: true });
  }

  const nextOrder = batch?.orders.find(o => o.number > (activeOrder?.number ?? 0) && !progress.completed[o.id]);
  const exportStep = exportOrders || pdfExport.status === 'pending' || pdfExport.status === 'done';
  return <><Header loaded={!!batch} onHome={() => navigate()} onNew={newFile} />
    {batch ? <div className="workflow-progress"><Steps active={exportStep ? 3 : 2} onUpload={newFile} onDownload={!activeOrder && batch.orders.length > 0 ? scrollToDownload : undefined} /></div> : null}
    {batch ? activeOrder ? <OrderDetail key={activeOrder.id} order={activeOrder} batch={batch} progress={progress} onBack={() => navigate()} onCheck={checkItem} onComplete={complete} onExport={() => setExportOrders([activeOrder])} onNext={nextOrder ? () => navigate(nextOrder.number) : null} /> : <OrdersScreen
      batch={batch}
      progress={progress}
      pdfBusy={pdfExport.status === 'pending'}
      pdfError={pdfExport.status === 'error' ? pdfExport.message : ''}
      downloadButtonRef={downloadButton}
      onSelectForPdf={selectForPdf}
      onDownloadPdf={downloadCards}
    /> : <UploadScreen onFile={handleFile} loading={loading} error={error} />}
    {!activeOrder ? <Footer /> : null}
    {pending ? <Dialog title="Выберите лист с заказами" onClose={() => { setPending(null); setLoading(false); }}><p className="dialog-description">В файле несколько листов. Импортируем заказы с одного из них.</p><div className="sheet-options">{pending.sheets.map((sheet, i) => <label key={i} className={sheetIndex === i ? 'active' : ''}><input type="radio" name="sheet" checked={sheetIndex === i} onChange={() => setSheetIndex(i)} /><FileSpreadsheet size={22} /><span>{sheet.name}</span></label>)}</div><button className="button primary full-width" onClick={() => { try { applyBatch(parseSheet(pending.sheets[sheetIndex], pending.filename, pending.id)); } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось прочитать лист.'); setPending(null); } }}>Открыть заказы</button></Dialog> : null}
    {exportOrders && batch ? <ExportDialog batch={batch} orders={exportOrders} onClose={() => setExportOrders(null)} onSuccess={message => notify(message, 'top-right')} /> : null}
    {toast ? <div className="toast" data-placement={toast.placement} role="status"><CheckCheck size={20} /><span>{toast.message}</span><button onClick={() => setToast(null)} aria-label="Закрыть уведомление"><X size={17} /></button></div> : null}
  </>;
}
