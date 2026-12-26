// Turns one accent colour into the few tokens the stylesheet derives everything else from.

const INK = "#111827";
const PAPER = "#f5f4ef";
const NIGHT = "#0c0f15";

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const toHex = (rgb: Rgb) =>
  `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;

function luminance(hex: string) {
  const [r, g, b] = toRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** Text colour for a solid accent fill, always at least 4.5:1. */
export function readableOn(fill: string) {
  const best = (options: string[]) =>
    options.reduce((a, b) => (contrast(fill, b) > contrast(fill, a) ? b : a));
  const preferred = best([INK, "#ffffff"]);
  return contrast(fill, preferred) >= 4.5 ? preferred : best(["#000000", "#ffffff"]);
}

/** Shifts the accent toward `toward` until it is visible (3:1) as a ring or indicator. */
function visibleOn(accent: string, surface: string, toward: string) {
  const from = toRgb(accent);
  const to = toRgb(toward);
  for (let step = 0; step <= 1; step += 0.05) {
    const mixed = toHex(from.map((v, i) => v + (to[i]! - v) * step) as Rgb);
    if (contrast(mixed, surface) >= 3) return mixed;
  }
  return toward;
}

export function accentVariables(accent: string): Record<string, string> {
  return {
    "--brand": accent,
    "--brand-foreground": readableOn(accent),
    "--brand-on-light": visibleOn(accent, PAPER, INK),
    "--brand-on-dark": visibleOn(accent, NIGHT, "#ffffff"),
  };
}
