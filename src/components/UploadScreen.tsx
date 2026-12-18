import { useRef, useState } from 'react';
import { FileSpreadsheet, LoaderCircle, LockKeyhole, Upload } from 'lucide-react';
import { Steps } from './Shell';

export function TableHelp() {
  return <section className="table-guide" aria-labelledby="table-guide-title">
    <h2 id="table-guide-title">Какая таблица подойдёт?</h2>
    <p className="guide-intro">Подойдёт таблица Excel (.xlsx), где у каждого заказчика своя строка, а у каждого товара свой столбец.</p>
    <dl className="guide-columns">
      <div><dt>A4</dt><dd><b>Заказчики</b><span>В A4 укажите имя первого заказчика или название компании. Остальных заказчиков впишите ниже в A5, A6 и так далее.</span></dd></div>
      <div><dt>E4</dt><dd><b>Адреса доставки</b><span>В E4 укажите адрес заказчика из A4, в E5 — адрес заказчика из A5 и так далее.</span></dd></div>
      <div><dt>F1</dt><dd><b>Артикулы и описания</b><span>Впишите артикулы в F1, G1, H1 и далее вправо. Под каждым артикулом во второй строке укажите описание товара.</span></dd></div>
      <div><dt>F4</dt><dd><b>Количество в штуках</b><span>На пересечении строки заказчика и столбца артикула укажите, сколько штук он заказал. Если товар не заказывали, оставьте ячейку пустой или поставьте 0.</span></dd></div>
    </dl>
    <p className="guide-note">В примере ниже ООО «Демо Пак» (A4) заказало 500 штук товара ДЕМО-001 (F1). Поэтому в <b>F4</b> стоит <b>500</b>.</p>
    <figure className="spreadsheet-example"><div className="sheet-image-scroll" tabIndex={0} role="region" aria-label="Пример структуры Excel, можно прокрутить по горизонтали"><img src="./table-structure.svg" width="1440" height="430" alt="Схема Excel: артикулы ДЕМО-001, ДЕМО-002 и ДЕМО-003 в F1–H1, описания во второй строке; с четвёртой строки вымышленные заказчики, адреса и количества." /></div><figcaption>Пример структуры таблицы. Все имена, компании, адреса и артикулы вымышлены.<span className="sheet-scroll-hint">Прокрутите таблицу по горизонтали, чтобы увидеть все столбцы.</span></figcaption></figure>
  </section>;
}

interface Props {
  onFile: (file: File) => void;
  loading: boolean;
  error: string;
}

export function UploadScreen({ onFile, loading, error }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  return <main className="upload-main"><div className="intro"><h1>Создание маршрутных карточек в PDF</h1></div><Steps />
    <div className="upload-layout"><section className="upload-panel"><h2>Начнём с таблицы</h2><p className="panel-description">Загрузите файл с заказами — мы разложим их по карточкам.</p>
      <div className={`drop-zone ${dragging ? 'dragging' : ''} ${loading ? 'loading' : ''}`} onDragEnter={event => { event.preventDefault(); dragDepth.current++; setDragging(true); }} onDragOver={event => event.preventDefault()} onDragLeave={event => { event.preventDefault(); dragDepth.current--; if (!dragDepth.current) setDragging(false); }} onDrop={event => { event.preventDefault(); dragDepth.current = 0; setDragging(false); if (loading) return; if (event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]); }} aria-busy={loading}>
        {loading ? <LoaderCircle className="upload-icon spin" size={57} strokeWidth={1.4} /> : <div className="upload-file-icon"><FileSpreadsheet size={62} strokeWidth={1.25} /><Upload size={23} strokeWidth={1.8} /></div>}
        <h3>{loading ? 'Читаем таблицу…' : dragging ? 'Отпустите файл здесь' : 'Перетащите Excel-файл сюда'}</h3><p>{loading ? 'Проверяем заказы, адреса и количества' : 'или выберите его на устройстве'}</p><button className="button primary upload-button" onClick={() => inputRef.current?.click()} disabled={loading}><Upload size={19} />Выбрать файл</button><small>.xlsx · до 10 МБ</small>
        <input ref={inputRef} className="visually-hidden" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Загрузить Excel-файл" onChange={event => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ''; }} />
      </div>
      {error ? <div className="error-message" role="alert">{error}</div> : null}
      <p className="privacy-line"><LockKeyhole size={16} /><span>Файл обрабатывается только на вашем устройстве</span></p>
    </section></div><TableHelp />
  </main>;
}
