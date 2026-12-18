import type { Color, Fill } from 'exceljs';
import { rgbChannels, rgbHex } from './card-colors';

const themeSlots = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];

function fromArgb(value?: string) {
  return value && /^(?:[0-9a-f]{2})?[0-9a-f]{6}$/i.test(value) ? `#${value.slice(-6).toUpperCase()}` : undefined;
}

export function workbookTheme(themes: unknown) {
  const xml = (themes as { theme1?: string } | undefined)?.theme1;
  const scheme = xml?.match(/<(?:[\w.-]+:)?clrScheme\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?clrScheme>/)?.[1];
  return themeSlots.map(slot => {
    const color = scheme?.match(new RegExp(`<(?:[\\w.-]+:)?${slot}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${slot}>`))?.[1];
    const rgb = color?.match(/<(?:[\w.-]+:)?srgbClr\b[^>]*\bval=["']([0-9a-f]{6})["']/i)?.[1];
    const systemRgb = color?.match(/<(?:[\w.-]+:)?sysClr\b[^>]*\blastClr=["']([0-9a-f]{6})["']/i)?.[1];
    return fromArgb(rgb ?? systemRgb);
  });
}

export function solidFillColor(fill: Fill | undefined, theme: (string | undefined)[]) {
  if (fill?.type !== 'pattern' || fill.pattern !== 'solid') return undefined;

  for (const candidate of [fill.fgColor, fill.bgColor]) {
    const color = candidate as (Partial<Color> & { tint?: number }) | undefined;
    if (!color) continue;
    const rgb = fromArgb(color.argb) ?? (color.theme === undefined ? undefined : theme[color.theme]);
    if (!rgb) continue;
    if (!color.tint) return rgb;

    // Excel applies tints to HSL lightness, keeping the hue and saturation.
    const channels = rgbChannels(rgb);
    const lightness = (Math.max(...channels) + Math.min(...channels)) / 2;
    const tint = Math.min(1, Math.max(-1, color.tint));
    const tintedLightness = lightness + tint * (tint < 0 ? lightness : 255 - lightness);
    const chromaRange = Math.min(lightness, 255 - lightness);
    const scale = chromaRange ? Math.min(tintedLightness, 255 - tintedLightness) / chromaRange : 0;
    const [red, green, blue] = channels.map(channel => tintedLightness + (channel - lightness) * scale);
    return rgbHex(red, green, blue).toUpperCase();
  }
  return undefined;
}
