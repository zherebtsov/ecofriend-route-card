import { cardHeaderColor, itemSwatch } from './card-colors';
import { plural, quantity, total, type Batch, type Order } from './model';

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export { makePdf } from './route-card-pdf';

export function pdfFilename(cardSuffix = '', generatedAt = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  const date = [generatedAt.getFullYear(), pad(generatedAt.getMonth() + 1), pad(generatedAt.getDate())].join('-');
  const time = [generatedAt.getHours(), generatedAt.getMinutes(), generatedAt.getSeconds()].map(pad).join('_');
  return `ekofriend-orders${cardSuffix}_${date}_${time}.pdf`;
}

const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function makeOfflineHtml(batch: Batch, orders: Order[], fontDataUrl?: string) {
  const cards = orders.map(order => `<article class="card" data-order="${escape(order.id)}">
    <header style="background-color:${cardHeaderColor(order.row)}"><b>${order.row}</b></header>
    <div class="body"><h2>${escape(order.customer)}</h2><p class="address">${escape(order.address)}</p>${order.delivery ? `<p>Доставка (из файла): ${escape(order.delivery)}</p>` : ''}
    <div class="section"><h3>Состав заказа</h3><span class="progress">0 из ${order.items.length}</span></div>
    ${order.items.map(item => {
      const swatch = itemSwatch(item.fillColor);
      return `<label class="item"><input type="checkbox" data-item="${escape(item.id)}"><span><strong>${swatch ? `<i class="swatch" style="background-color:${swatch}" aria-hidden="true"></i>` : ''}${escape(item.sku)}</strong><small>${escape(item.description)}</small></span><b>${quantity(item.quantity)} шт</b></label>`;
    }).join('')}
    <div class="total"><span>Итого</span><b>${quantity(total(order))} шт</b></div><button class="finish" disabled>Заказ собран</button></div></article>`).join('');
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Карточки · ekofriend</title><style>${fontDataUrl ? `@font-face{font-family:"Open Sans";src:url("${fontDataUrl}") format("truetype");font-weight:300 800;font-style:normal}` : ''}
    *{box-sizing:border-box}body{margin:0;background:#f6f7f2;color:#203d33;font:16px/1.5 "Open Sans",sans-serif}.shell{max-width:680px;margin:auto;padding:20px}.brand{font-size:26px;font-weight:750;margin:0 0 8px}h1{font-size:25px}h2{font-size:25px;line-height:1.3;margin:0 0 16px;overflow-wrap:anywhere}h3{font-size:17px;margin:0}.note{font-size:13px;color:#667067}.card{background:white;border:1px solid #dee4db;border-radius:16px;overflow:hidden;margin:24px 0}.card header{background:#dfe8ce;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px}header b{font-size:42px}header span{font-size:13px}.body{padding:24px}.address{white-space:pre-wrap;overflow-wrap:anywhere}.muted{color:#69726a;font-size:13px}.section{display:flex;justify-content:space-between;align-items:center;border-top:1px solid #dee4db;padding-top:20px;margin-top:24px}.progress{font-size:13px}.item{display:flex;gap:12px;align-items:flex-start;border:1px solid #dee4db;border-radius:10px;padding:16px 12px;margin:12px 0;cursor:pointer}.item input{accent-color:#23483c;width:24px;height:24px;flex-shrink:0;margin:0}.item span{flex:1;min-width:0}.item strong{display:block;overflow-wrap:anywhere}.item small{display:block;color:#69726a;font-size:12px;margin-top:6px;overflow-wrap:anywhere}.item>b{white-space:nowrap;font-size:18px}.item:has(input:checked){background:#f1f5ea}.total{display:flex;justify-content:space-between;align-items:center;background:#e4ebdd;padding:16px;border-radius:10px;margin-top:20px}.total b{font-size:25px}button{font:600 16px "Open Sans",sans-serif;cursor:pointer}.finish{background:#23483c;color:white;width:100%;border:0;border-radius:10px;padding:16px;margin-top:20px}.finish:disabled{opacity:.42;cursor:default}.done .finish{background:#e4ebdd;color:#23483c}.done header:after{content:'✓';font-size:24px}@media(max-width:400px){.shell{padding:12px}.body{padding:18px}.item{gap:8px}.item>b{font-size:16px}}
    .swatch{display:inline-block;width:11px;height:11px;margin-right:6px;border:1px solid #536a5070;border-radius:3px}
    </style></head><body><main class="shell"><div class="brand">ekofriend</div><h1>Карточки заказов</h1><p>${orders.length} ${plural(orders.length, ['карточка', 'карточки', 'карточек'])}</p><p class="note">Отмечайте товары при сборке. Прогресс сохраняется только в этом браузере, если доступно локальное хранилище. Откройте этот HTML-файл в браузере.</p>${cards}<p class="note">Порядок карточек соответствует таблице. Маршрут доставки не рассчитывается.</p></main><script>
    const key='ekofriend-offline-v1:${encodeURIComponent(batch.id)}';let state={};try{state=JSON.parse(localStorage.getItem(key)||'{}')}catch{};function save(){try{localStorage.setItem(key,JSON.stringify(state))}catch{}}document.querySelectorAll('.card').forEach(card=>{const boxes=[...card.querySelectorAll('input')],button=card.querySelector('button');const refresh=()=>{const count=boxes.filter(b=>b.checked).length;card.querySelector('.progress').textContent=count+' из '+boxes.length;button.disabled=count!==boxes.length;const done=!!state['done:'+card.dataset.order]&&count===boxes.length;card.classList.toggle('done',done);button.textContent=done?'Собрано · отменить':'Заказ собран'};boxes.forEach(box=>{box.checked=!!state[box.dataset.item];box.addEventListener('change',()=>{state[box.dataset.item]=box.checked;if(!box.checked)state['done:'+card.dataset.order]=false;save();refresh()})});button.addEventListener('click',()=>{const id='done:'+card.dataset.order;state[id]=!state[id];save();refresh()});refresh()});
    </script></body></html>`;
}

// Embed the same font so downloaded checklists remain self-contained offline.
export async function makeOfflineHtmlWithFont(batch: Batch, orders: Order[]) {
  const response = await fetch('./fonts/OpenSans.ttf');
  if (!response.ok) throw new Error('Не удалось загрузить шрифт для карточек. Попробуйте ещё раз.');
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Не удалось подготовить шрифт для карточек.'));
    reader.readAsDataURL(blob);
  });
  return makeOfflineHtml(batch, orders, dataUrl);
}
