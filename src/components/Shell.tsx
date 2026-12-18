import { useEffect, useRef, type ReactNode } from 'react';
import { Check, Leaf, Plus, X } from 'lucide-react';

export function Brand({ onClick }: { onClick: () => void }) {
  return <button className="brand" onClick={onClick} aria-label="ekofriend — главная"><Leaf aria-hidden="true" /><span>ekofriend</span></button>;
}

export function Header({ loaded, onHome, onNew }: { loaded: boolean; onHome: () => void; onNew: () => void }) {
  return <header className="site-header"><div className="header-inner"><div className="brand-group"><Brand onClick={onHome} /><span className="brand-divider" /><span className="brand-context">Операционные инструменты</span></div>
    {loaded ? <button className="button lime small" onClick={onNew}><Plus size={19} /><span>Новый файл</span></button> : null}
  </div></header>;
}

export function Footer() {
  return <footer className="site-footer"><span><Leaf size={22} />Порядок в заказах. Забота о деталях.</span><span>Данные остаются у вас</span></footer>;
}

export function Steps({ active = 1, compact = false, onUpload, onDownload }: {
  active?: number;
  compact?: boolean;
  onUpload?: () => void;
  onDownload?: () => void;
}) {
  const stepActions = [onUpload, undefined, onDownload];
  return <ol className={`steps${compact ? ' steps-compact' : ''}`} aria-label="Этапы работы">{['Загрузите таблицу', 'Проверьте созданные карточки', 'Скачайте карточки в PDF'].map((step, index) => {
    const action = stepActions[index];
    const content = <><span className="step-number">{index + 1 < active ? <Check size={17} aria-hidden="true" /> : index + 1}</span><span>{step}</span></>;
    return <li key={step} className={index + 1 === active ? 'active' : index + 1 < active ? 'done' : ''} aria-current={index + 1 === active ? 'step' : undefined}>{action ? <button type="button" className="step-link" onClick={action} aria-label={step}>{content}</button> : content}</li>;
  })}</ol>;
}

export function Dialog({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    const close = () => closeRef.current();
    dialog.addEventListener('close', close);
    return () => { dialog.removeEventListener('close', close); };
  }, []);
  return <dialog ref={ref} className={`dialog ${wide ? 'wide' : ''}`} onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); } }} aria-labelledby="dialog-title">
    <div className="dialog-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" onClick={onClose} aria-label="Закрыть окно"><X size={21} /></button></div>{children}
  </dialog>;
}

