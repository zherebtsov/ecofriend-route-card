import { cardHeaderColor, itemSwatch, rgbChannels, rgbHex } from './card-colors';
import { positions, quantity, total, type Order } from './model';

export const routeCardPalette = {
  ink: '#18392d',
  muted: '#465c51',
  border: '#d6ddd5',
  details: '#f1f4f0',
  totalRule: '#cbddb3',
};

function tint(color: string, toward: string, fraction: number) {
  const [red, green, blue] = rgbChannels(color);
  const [targetRed, targetGreen, targetBlue] = rgbChannels(toward);
  return rgbHex(
    red + (targetRed - red) * fraction,
    green + (targetGreen - green) * fraction,
    blue + (targetBlue - blue) * fraction,
  );
}

export function routeCard(order: Order) {
  const header = cardHeaderColor(order.row);
  const stripes = [tint(header, '#ffffff', 0.27), tint(header, routeCardPalette.ink, 0.07)];

  return {
    row: order.row,
    customer: order.customer,
    header,
    details: [
      { label: 'Заказчик', value: order.customer, emphasized: true },
      { label: 'Адрес', value: order.address || 'Адрес не указан' },
    ],
    delivery: order.delivery,
    items: order.items.map((item, index) => ({
      ...item,
      swatch: itemSwatch(item.fillColor),
      amount: `${quantity(item.quantity)} шт`,
      background: stripes[index % 2],
    })),
    total: `${positions(order.items.length)} · ${quantity(total(order))} шт`,
  };
}
