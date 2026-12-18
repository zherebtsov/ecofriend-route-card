import { Check, CircleAlert, Download, FileSpreadsheet, FileText, Info, LayoutGrid, List, LoaderCircle, Search, X } from 'lucide-react';
import { useId, useMemo, useState, type Ref } from 'react';
import { RouteCard } from './RouteCard';
import { ordersCount, plural, positions, type Batch, type Order, type Progress } from '../lib/model';
import { pdfSelection } from '../lib/pdf-selection';

const filterFields = [
  { key: 'customer', label: 'Заказчик' },
  { key: 'address', label: 'Адрес доставки' },
  { key: 'sku', label: 'Артикул' },
] as const;

type FilterKey = typeof filterFields[number]['key'];
const emptyFilters: Record<FilterKey, ReadonlySet<string>> = {
  customer: new Set(),
  address: new Set(),
  sku: new Set(),
};

const filterCollator = new Intl.Collator('ru', { numeric: true });
const sortFilterValues = (values: Set<string>) => [...values].sort(filterCollator.compare);

function FilterChipGroup({ label, options, selected, onToggle }: {
  label: string;
  options: string[];
  selected: ReadonlySet<string>;
  onToggle: (option: string) => void;
}) {
  const labelId = useId();

  return <div className="order-filter" role="group" aria-labelledby={labelId}>
    <p className="order-filter-label" id={labelId}>{label}</p>
    {options.length > 0 ? <div className="order-filter-chips">
      {options.map(option => <button key={option} type="button" className="order-filter-chip" aria-pressed={selected.has(option)} onClick={() => onToggle(option)}>
        {selected.has(option) ? <Check size={15} aria-hidden="true" /> : null}
        <span>{option}</span>
      </button>)}
    </div> : <p className="order-filter-empty">Нет значений</p>}
  </div>;
}

export function OrdersScreen({ batch, progress, pdfBusy, pdfError, downloadButtonRef, onSelectForPdf, onDownloadPdf }: {
  batch: Batch;
  progress: Progress;
  pdfBusy: boolean;
  pdfError: string;
  downloadButtonRef: Ref<HTMLButtonElement>;
  onSelectForPdf: (id: string, included: boolean) => void;
  onDownloadPdf: (orders: Order[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [view, setView] = useState('grid');
  const filterOptions = useMemo(() => {
    const customers = new Set<string>();
    const addresses = new Set<string>();
    const skus = new Set<string>();

    for (const order of batch.orders) {
      customers.add(order.customer);
      if (order.address) addresses.add(order.address);
      for (const item of order.items) skus.add(item.sku);
    }

    return { customer: sortFilterValues(customers), address: sortFilterValues(addresses), sku: sortFilterValues(skus) };
  }, [batch.orders]);
  const errors = batch.issues.filter(i => i.severity === 'error').length;
  const warnings = batch.issues.filter(i => i.severity === 'warning').length;
  const selection = useMemo(() => pdfSelection(batch, progress.pdfSelection), [batch, progress.pdfSelection]);
  const selectedCount = selection.orders.length;
  const query = search.toLocaleLowerCase('ru').trim();
  const quantityQuery = /^(\d+(?:\s+\d{3})*)(?:\s*(шт\.?))?$/u.exec(query);
  const searchedQuantity = quantityQuery ? Number(quantityQuery[1].replace(/\s/g, '')) : null;
  const hasFilters = Object.values(filters).some(values => values.size > 0);
  const visible = batch.orders.filter(order => {
    if (filters.customer.size && !filters.customer.has(order.customer)) return false;
    if (filters.address.size && !filters.address.has(order.address)) return false;
    if (filters.sku.size && !order.items.some(item => filters.sku.has(item.sku))) return false;
    if (!query) return true;

    if (searchedQuantity !== null && order.items.some(item => item.quantity === searchedQuantity)) return true;
    if (quantityQuery?.[2]) return false;

    const searchText = `${order.customer} ${order.address} ${order.items.map(item => item.sku).join(' ')}`;
    return searchText.toLocaleLowerCase('ru').includes(query);
  });

  function toggleFilter(key: FilterKey, option: string) {
    setFilters(current => {
      const values = new Set(current[key]);
      if (values.has(option)) values.delete(option);
      else values.add(option);
      return { ...current, [key]: values };
    });
  }

  return <main className="orders-main"><div className="page-heading"><h1>Проверьте созданные карточки</h1></div>
    <section className="source-bar source-summary" aria-label="Источник заказов и сводка распознавания">
      <div className="source-file"><FileSpreadsheet size={25} /><div><b title={batch.filename}>{batch.filename}</b></div></div>
      <div className="source-summary-meta">
        <span className="recognition"><Check size={17} />{ordersCount(batch.orders.length)} распознано</span>
        <span className="pdf-count" aria-live="polite">В PDF выбрано {selectedCount} из {batch.orders.length}</span>
        {errors ? <span className="summary-status has-errors"><CircleAlert size={17} />{errors} {plural(errors, ['ошибка', 'ошибки', 'ошибок'])} в таблице</span> : <span className="recognition"><Check size={17} />Без ошибок</span>}
        {warnings ? <span className="summary-status has-warnings"><Info size={17} />{warnings} {plural(warnings, ['предупреждение', 'предупреждения', 'предупреждений'])}</span> : null}
        <span><FileText size={17} />Лист «{batch.sheet}»</span>
        <span>{positions(batch.orders.reduce((sum, order) => sum + order.items.length, 0))}</span>
      </div>
    </section>
    {batch.issues.length ? <section className="import-review" aria-labelledby="import-review-title">
      <h2 id="import-review-title">Замечания к таблице</h2>
      <p className="import-review-description">{errors ? 'Позиции с ошибками пропущены. Чтобы восстановить их, исправьте таблицу и загрузите её снова.' : 'Проверьте предупреждения ниже.'}</p>
      <div className="issues-list">{batch.issues.map((issue, index) => <div className={`import-issue ${issue.severity}`} key={index}>
        {issue.severity === 'error' ? <CircleAlert size={20} /> : <Info size={20} />}
        <div><b>{issue.severity === 'error' ? 'Нужно проверить' : 'Предупреждение'}{issue.cell ? ` · ${issue.cell}` : ''}</b><p>{issue.message}</p></div>
      </div>)}</div>
    </section> : null}
    {batch.orders.length === 0 ? <div className="empty-results">
      <FileSpreadsheet size={35} strokeWidth={1.3} />
      <h2>Карточки не созданы</h2>
      <p>Укажите заказчиков в столбце A и загрузите Excel снова.</p>
    </div> : <>
    <div className="order-filters" role="group" aria-label="Фильтры карточек">
      {filterFields.map(({ key, label }) => <FilterChipGroup
        key={key}
        label={label}
        options={filterOptions[key]}
        selected={filters[key]}
        onToggle={option => toggleFilter(key, option)}
      />)}
      {hasFilters ? <button className="text-button clear-order-filters" onClick={() => setFilters(emptyFilters)}>Сбросить фильтры</button> : null}
    </div>
    <div className="orders-toolbar">
      <div className="search-field">
        <Search size={19} />
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Заказчик, адрес, артикул, кол-во" aria-label="Поиск заказов" />
        {search ? <button className="icon-button" onClick={() => setSearch('')} aria-label="Очистить поиск"><X size={17} /></button> : null}
      </div>
      <div className="view-toggle" role="group" aria-label="Вид списка">
        <button className={view === 'grid' ? 'active' : ''} aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="Карточки"><LayoutGrid size={19} /></button>
        <button className={view === 'list' ? 'active' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label="Список"><List size={20} /></button>
      </div>
    </div>
    {visible.length ? <div className={`orders-grid ${view === 'list' ? 'as-list' : ''}`}>
      {visible.map(order => <RouteCard
        key={order.id}
        order={order}
        completed={!!progress.completed[order.id]}
        pdf={{
          included: selection.selectedIds.has(order.id),
          hasErrors: selection.errorRows.has(order.row),
          busy: pdfBusy,
          onChange: onSelectForPdf,
        }}
      />)}
    </div> : <div className="empty-results">
      <Search size={35} strokeWidth={1.3} />
      <h2>Карточки не найдены</h2>
      <p>Измените запрос или выбранные фильтры.</p>
      <button className="button secondary" onClick={() => { setSearch(''); setFilters(emptyFilters); }}>Показать все заказы</button>
    </div>}
    <div className="orders-download">
      <p className="orders-download-note">
        {selectedCount ? `В PDF выбрано ${selectedCount} из ${batch.orders.length}` : 'Выберите хотя бы одну карточку для PDF.'}
        {query || hasFilters ? ' Поиск и фильтры не меняют выбор.' : ''}
      </p>
      {pdfError ? <p className="error-message" role="alert">{pdfError}</p> : null}
      <button ref={downloadButtonRef} type="button" className="button primary" onClick={() => onDownloadPdf(selection.orders)} disabled={!selectedCount || pdfBusy} aria-busy={pdfBusy}>
        {pdfBusy ? <LoaderCircle className="spin" size={23} /> : <Download size={23} />}
        {pdfBusy ? 'Готовим PDF…' : 'Скачать карточки в PDF'}
      </button>
    </div>
    </>}
  </main>;
}
