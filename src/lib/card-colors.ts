export function rgbHex(red: number, green: number, blue: number) {
  return `#${[red, green, blue].map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

export function rgbChannels(color: string): [number, number, number] {
  return [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16)) as [number, number, number];
}

export function itemSwatch(color?: string) {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
}

const headerColors = [
  '#d5e7ad', '#ffe1a3', '#e1c4f6', '#b5dfef', '#ffc8d4', '#aee6d4',
  '#ffd2aa', '#b9cbff', '#e5e9a1', '#f6b6d6', '#9fdec8', '#c9b7fb',
  '#ffecba', '#b8e3f9', '#c9e6ad', '#f6bfb7', '#bcdde1', '#edd0ab',
];

export function cardHeaderColor(sourceRow: number) {
  const index = sourceRow - 4;
  if (headerColors[index]) return headerColors[index];

  // Permute the pale RGB cube with a coprime step. Its 110,592 colors cover
  // all supported row numbers, and the hand-picked colors above lie outside it.
  const base = 48;
  const color = (index * 11491) % (base ** 3);
  return rgbHex(200 + Math.floor(color / (base ** 2)), 200 + Math.floor(color / base) % base, 200 + color % base);
}
