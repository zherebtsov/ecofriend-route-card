import { CheckCheck } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Order } from '../lib/model';
import { routeCard, routeCardPalette } from '../lib/route-card';
import './route-card.css';

const palette = {
  '--card-ink': routeCardPalette.ink,
  '--card-muted': routeCardPalette.muted,
  '--card-border': routeCardPalette.border,
  '--card-details': routeCardPalette.details,
  '--card-total-rule': routeCardPalette.totalRule,
} as CSSProperties;

interface PdfChoice {
  included: boolean;
  hasErrors: boolean;
  busy: boolean;
  onChange: (id: string, included: boolean) => void;
}

export function RouteCard({ order, completed, pdf }: { order: Order; completed?: boolean; pdf?: PdfChoice }) {
  const card = routeCard(order);

  return <article className="route-card" data-included={pdf?.included} aria-label={`Карточка ${card.row}`} style={palette}>
    <header className="route-card-header" style={{ backgroundColor: card.header }}>
      <div className="route-card-number">
        <strong>{card.row}</strong>
        <span>Строка в Excel</span>
      </div>
      <strong className="route-card-brand">ekofriend</strong>
    </header>
    {completed ? <p className="route-card-status"><CheckCheck size={16} aria-hidden="true" />Собрано</p> : null}
    <dl className="route-card-details">
      {card.details.map(({ label, value, emphasized }) => <div key={label}>
        <dt>{label}</dt>
        <dd>{emphasized ? <strong>{value}</strong> : value}</dd>
      </div>)}
    </dl>
    {card.delivery ? <p className="route-card-delivery"><strong>Доставка</strong> {card.delivery}</p> : null}
    <section className="route-card-composition" aria-label="Состав заказа">
      <h2>Состав заказа</h2>
      {pdf?.hasErrors ? <p className="route-card-warning">Позиции с ошибками не попадут в PDF.</p> : null}
      {card.items.length > 0 ? <table className="route-card-products" aria-label="Артикулы и количество">
        <colgroup><col /><col className="route-card-amount-column" /></colgroup>
        <tbody>
          {card.items.map(item => <tr key={item.id}>
            <th scope="row">
              {item.swatch ? <span className="route-card-swatch" style={{ backgroundColor: item.swatch }} aria-hidden="true" /> : null}
              <strong>{item.sku}</strong>
              {item.description ? <p>{item.description}</p> : null}
            </th>
            <td className="route-card-quantity" style={{ backgroundColor: item.background }}>{item.amount}</td>
          </tr>)}
        </tbody>
      </table> : <p className="route-card-empty">Нет товаров</p>}
    </section>
    <footer className="route-card-total">
      <strong>Итого</strong>
      <strong>{card.total}</strong>
    </footer>
    {pdf ? <label className="route-card-choice">
      <input type="checkbox" checked={pdf.included} disabled={pdf.busy}
        aria-label={`Включить в PDF карточку ${card.row}, ${order.customer}`}
        onChange={event => pdf.onChange(order.id, event.target.checked)} />
      Включить в PDF
    </label> : null}
  </article>;
}
