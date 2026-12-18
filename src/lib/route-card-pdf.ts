import type { PDFFont, PDFPage, RGB } from 'pdf-lib';
import { rgbChannels } from './card-colors';
import type { Order } from './model';
import { routeCard, routeCardPalette } from './route-card';

const PAGE_WIDTH = 419.53;
const PAGE_HEIGHT = 595.28;
const MARGIN = 18;
const TOP = 20;
const RIGHT = PAGE_WIDTH - MARGIN;
const CARD_WIDTH = RIGHT - MARGIN;
const FIRST_HEADER = 71;
const CONTINUED_HEADER = 53;
const FIRST_BODY = TOP + FIRST_HEADER + 11;
const CONTINUED_BODY = TOP + CONTINUED_HEADER + 30;
const BODY_LIMIT = PAGE_HEIGHT - TOP - 39;
const LABEL_WIDTH = 91;
const AMOUNT_WIDTH = 108;
const AMOUNT_LEFT = RIGHT - AMOUNT_WIDTH;

type Style = { font: PDFFont; size: number; lineHeight: number; color: RGB };
type TextLine = { text: string; style: Style };
type Section = 'details' | 'delivery' | 'items';
type Row = { lines: TextLine[]; label?: string; amount?: string; fill?: string; swatch?: string };
type Block = { section: Section; top: number; rows: Row[] };
type CardPage = { blocks: Block[]; bottom: number };

function wrap(text: string, style: Style, maxWidth: number): TextLine[] {
  const clean = text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  const fits = (value: string) => style.font.widthOfTextAtSize(value, style.size) <= maxWidth;
  return clean.split(/\r?\n/).flatMap(paragraph => {
    const lines: TextLine[] = [];
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (fits(joined)) {
        line = joined;
        continue;
      }
      if (line) lines.push({ text: line, style });
      line = '';
      for (const character of word) {
        if (line && !fits(line + character)) {
          lines.push({ text: line, style });
          line = '';
        }
        line += character;
      }
    }
    lines.push({ text: line, style });
    return lines;
  });
}

function rowHeight(section: Section, lines: TextLine[]) {
  const textHeight = lines.reduce((height, line) => height + line.style.lineHeight, 0);
  return section === 'items' ? Math.max(39, textHeight + 9) : Math.max(24, textHeight + 10);
}

function paginate(sections: { section: Section; rows: Row[] }[]) {
  const pages: CardPage[] = [{ blocks: [], bottom: FIRST_BODY }];
  let page = pages[0];

  for (const { section, rows } of sections) {
    for (const row of rows) {
      let remainder = row;
      while (remainder.lines.length) {
        let block = page.blocks.at(-1);
        const sameSection = block?.section === section;
        const gap = section === 'items' ? (page.blocks.length ? 34 : 24) : section === 'delivery' ? 3 : 0;
        const top = page.bottom + (sameSection ? 0 : gap);
        const available = BODY_LIMIT - top;
        const fullHeight = rowHeight(section, remainder.lines);
        const freshCapacity = BODY_LIMIT - CONTINUED_BODY - (section === 'items' ? 24 : gap);

        // A product starts on the next page if all its text can fit there.
        if (fullHeight > available && page.blocks.length &&
            (fullHeight <= freshCapacity || available < rowHeight(section, remainder.lines.slice(0, 1)))) {
          page = { blocks: [], bottom: CONTINUED_BODY };
          pages.push(page);
          continue;
        }

        let lineCount = 0;
        const fragment: TextLine[] = [];
        for (const line of remainder.lines) {
          fragment.push(line);
          if (rowHeight(section, fragment) > available) {
            fragment.pop();
            break;
          }
          lineCount++;
        }
        if (!lineCount) throw new Error('Не удалось разместить строку карточки на странице PDF.');

        if (!block || !sameSection) {
          block = { section, top, rows: [] };
          page.blocks.push(block);
        }
        block.rows.push({ ...remainder, lines: fragment });
        page.bottom = top + rowHeight(section, fragment);
        // Only exceptionally tall entries need fragments. Show their quantity once.
        remainder = { ...remainder, lines: remainder.lines.slice(lineCount), amount: undefined, swatch: undefined };
      }
    }
  }

  return pages;
}

function roundedPath(width: number, height: number, radius: number, left = true, top = true, bottom = true) {
  const tl = left && top ? radius : 0;
  const tr = top ? radius : 0;
  const br = bottom ? radius : 0;
  const bl = left && bottom ? radius : 0;
  return [
    `M ${tl} 0 H ${width - tr} Q ${width} 0 ${width} ${tr}`,
    `V ${height - br} Q ${width} ${height} ${width - br} ${height}`,
    `H ${bl} Q 0 ${height} 0 ${height - bl}`,
    `V ${tl} Q 0 0 ${tl} 0 Z`,
  ].join(' ');
}

function drawText(page: PDFPage, text: string, x: number, baseline: number, style: Style) {
  if (text) page.drawText(text, { x, y: PAGE_HEIGHT - baseline, font: style.font, size: style.size, color: style.color });
}

function drawRight(page: PDFPage, text: string, right: number, baseline: number, style: Style, maxWidth: number) {
  const naturalWidth = style.font.widthOfTextAtSize(text, style.size);
  const size = naturalWidth > maxWidth ? style.size * maxWidth / naturalWidth : style.size;
  drawText(page, text, right - Math.min(naturalWidth, maxWidth), baseline, { ...style, size });
}

function drawRule(page: PDFPage, top: number, color: RGB, thickness = 0.55) {
  page.drawLine({
    start: { x: MARGIN, y: PAGE_HEIGHT - top },
    end: { x: RIGHT, y: PAGE_HEIGHT - top },
    color,
    thickness,
  });
}

export async function makePdf(orders: Order[]): Promise<Uint8Array> {
  const [{ PDFDocument, rgb }, { default: fontkit }, response, boldResponse] = await Promise.all([
    import('pdf-lib'), import('@pdf-lib/fontkit'), fetch('./fonts/OpenSans-Regular.ttf'), fetch('./fonts/OpenSans-Bold.ttf'),
  ]);
  if (!response.ok || !boldResponse.ok) throw new Error('Не удалось загрузить шрифт для PDF. Попробуйте ещё раз.');
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [font, bold] = await Promise.all([
    response.arrayBuffer().then(buffer => pdf.embedFont(buffer, { subset: true })),
    boldResponse.arrayBuffer().then(buffer => pdf.embedFont(buffer, { subset: true })),
  ]);
  pdf.setTitle('Маршрутные карточки');
  pdf.setAuthor('ekofriend');

  const pdfColor = (hex: string) => {
    const [red, green, blue] = rgbChannels(hex);
    return rgb(red / 255, green / 255, blue / 255);
  };
  const ink = pdfColor(routeCardPalette.ink);
  const muted = pdfColor(routeCardPalette.muted);
  const border = pdfColor(routeCardPalette.border);
  const detailsFill = pdfColor(routeCardPalette.details);
  const totalRule = pdfColor(routeCardPalette.totalRule);
  const style = (size: number, lineHeight: number, face = font, color = ink): Style => ({ font: face, color, size, lineHeight });
  const labelStyle = style(10.3, 14, font, muted);
  const valueStyle = style(10.8, 14.6);
  const customerStyle = style(11.6, 15.3, bold);
  const skuStyle = style(12.1, 15.1, bold);
  const descriptionStyle = style(9.4, 12.4, font, muted);

  for (const order of orders) {
    const card = routeCard(order);
    const header = pdfColor(card.header);
    const detailRows = card.details.map(({ label, value, emphasized }) => ({
      label,
      lines: wrap(value, emphasized ? customerStyle : valueStyle, CARD_WIDTH - LABEL_WIDTH - 11),
    }));
    const itemTextWidth = CARD_WIDTH - AMOUNT_WIDTH - 34;
    const items = card.items.map(item => ({
      lines: [
        ...wrap(item.sku, skuStyle, itemTextWidth),
        ...(item.description ? wrap(item.description, descriptionStyle, itemTextWidth) : []),
      ],
      amount: item.amount,
      fill: item.background,
      swatch: item.swatch,
    }));
    const pages = paginate([
      { section: 'details', rows: detailRows },
      { section: 'delivery', rows: card.delivery ? [{ label: 'Доставка', lines: wrap(card.delivery, valueStyle, CARD_WIDTH - LABEL_WIDTH - 11) }] : [] },
      { section: 'items', rows: items.length ? items : [{ lines: [{ text: 'Нет товаров', style: valueStyle }] }] },
    ]);

    let compositionStarted = false;
    for (const [index, layout] of pages.entries()) {
      const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      const first = index === 0;
      const last = index === pages.length - 1;
      const headerHeight = first ? FIRST_HEADER : CONTINUED_HEADER;
      page.drawSvgPath(roundedPath(CARD_WIDTH, headerHeight, 8), { x: MARGIN, y: PAGE_HEIGHT - TOP, color: header });
      drawText(page, String(card.row), MARGIN + 13, TOP + (first ? 44 : 33), style(first ? 38 : 29, 0, bold));
      drawText(page, 'Строка в Excel', MARGIN + 15, TOP + (first ? 59 : 45), style(9.7, 0));
      const numbered = pages.length > 1;
      drawRight(page, 'ekofriend', RIGHT - 13, TOP + (first ? (numbered ? 33 : 40) : 24), style(first ? 16 : 14, 0, bold), 130);
      if (numbered) drawRight(page, `Стр. ${index + 1} из ${pages.length}`, RIGHT - 13, TOP + (first ? 48 : 39), style(9.7, 0, font, muted), 130);
      if (!first) {
        const name = wrap(card.customer, customerStyle, CARD_WIDTH - 20);
        drawText(page, name[0].text + (name.length > 1 ? '…' : ''), MARGIN + 1, CONTINUED_BODY - 8, customerStyle);
      }

      for (const block of layout.blocks) {
        const isItems = block.section === 'items';
        const height = block.rows.reduce((sum, row) => sum + rowHeight(block.section, row.lines), 0);
        const panel = roundedPath(CARD_WIDTH, height, 5);
        if (block.section === 'details') {
          page.drawSvgPath(panel, { x: MARGIN, y: PAGE_HEIGHT - block.top, color: detailsFill });
        }
        if (isItems) {
          const title = compositionStarted ? 'Состав заказа · продолжение' : 'Состав заказа';
          drawText(page, title, MARGIN + 1, block.top - 8, style(16, 0, bold));
          compositionStarted = true;
        }

        let top = block.top;
        for (const [rowIndex, row] of block.rows.entries()) {
          const height = rowHeight(block.section, row.lines);
          const center = top + height / 2;
          const textHeight = row.lines.reduce((sum, line) => sum + line.style.lineHeight, 0);
          let textTop = center - textHeight / 2;
          if (isItems) {
            if (row.fill) {
              const stripe = roundedPath(AMOUNT_WIDTH, height, 5, false, rowIndex === 0, rowIndex === block.rows.length - 1);
              page.drawSvgPath(stripe, { x: AMOUNT_LEFT, y: PAGE_HEIGHT - top, color: pdfColor(row.fill) });
            }
            if (row.swatch) page.drawCircle({ x: MARGIN + 13, y: PAGE_HEIGHT - textTop - 7.7, size: 4.3, color: pdfColor(row.swatch) });
          }
          if (rowIndex) drawRule(page, top, border);
          if (row.label) drawText(page, row.label, MARGIN + 11, center + 3.5, labelStyle);
          for (const line of row.lines) {
            drawText(page, line.text, MARGIN + (isItems ? 25 : LABEL_WIDTH), textTop + line.style.size, line.style);
            textTop += line.style.lineHeight;
          }
          if (row.amount) drawRight(page, row.amount, RIGHT - 12, center + 5.7, style(17.4, 0, bold), AMOUNT_WIDTH - 22);
          top += height;
        }

        if (block.section !== 'delivery') {
          page.drawSvgPath(panel, { x: MARGIN, y: PAGE_HEIGHT - block.top, borderColor: border, borderWidth: 0.55 });
        }
      }

      if (last) {
        const rule = layout.bottom + 12;
        drawRule(page, rule, totalRule, 1.65);
        drawText(page, 'Итого', MARGIN + 2, rule + 17, style(15.2, 0, bold));
        drawRight(page, card.total, RIGHT - 2, rule + 17, style(14.2, 0, bold), CARD_WIDTH - 70);
      } else {
        drawRight(page, 'Продолжение на следующей странице', RIGHT - 2, layout.bottom + 20, style(10.3, 0, font, muted), CARD_WIDTH);
      }
    }
  }

  return pdf.save();
}
