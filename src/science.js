export const ZODIACS = [
  ['白羊座', '♈', 'Aries', 2.5, 20, 12],
  ['金牛座', '♉', 'Taurus', 4.5, 18, 1],
  ['双子座', '♊', 'Gemini', 7, 23, 2],
  ['巨蟹座', '♋', 'Cancer', 8.5, 20, 3],
  ['狮子座', '♌', 'Leo', 10.5, 15, 4],
  ['室女座', '♍', 'Virgo', 13, 0, 5],
  ['天秤座', '♎', 'Libra', 15, -15, 6],
  ['天蝎座', '♏', 'Scorpius', 17, -28, 7],
  ['人马座', '♐', 'Sagittarius', 19, -28, 8],
  ['摩羯座', '♑', 'Capricornus', 21, -20, 9],
  ['宝瓶座', '♒', 'Aquarius', 22.5, -10, 10],
  ['双鱼座', '♓', 'Pisces', 1, 10, 11],
].map(([name, symbol, latin, ra, dec, month]) => ({ name, symbol, latin, ra, dec, month }));
const oxygenStrong = 0.48,
  oxygenWidth = 1.1;
export const FEATURES = [
  {
    name: '钙 K 线',
    rest: 393.4777,
    amp: -0.33,
    width: 1.4,
    type: '吸收谷',
    info: '恒星大气中的一价钙离子吸收特定波长的光，形成这条吸收线。',
  },
  {
    name: '钙 H 线',
    rest: 396.9588,
    amp: -0.27,
    width: 1.4,
    type: '吸收谷',
    info: '钙 H 线与 K 线常成对出现，可用来核对星系的红移。',
  },
  {
    name: 'Hβ 氢线',
    rest: 486.268,
    amp: 0.27,
    width: 1.2,
    type: '发射峰',
    info: '氢原子的电子从第 4 能级跃迁到第 2 能级时会发出 Hβ 光。',
  },
  {
    name: '[O III] 弱线',
    rest: 496.0295,
    amp: oxygenStrong / 2.98,
    width: oxygenWidth,
    type: '发射峰',
    info: '这条线和右侧的强线都来自失去两个电子的氧离子。它的强度约为强线的三分之一。',
  },
  {
    name: '[O III] 强线',
    rest: 500.824,
    amp: oxygenStrong,
    width: oxygenWidth,
    type: '发射峰',
    info: '这条发射线来自失去两个电子的氧离子，可用于研究电离气体。',
  },
];
export function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function makeSpectrum(z = 0.12) {
  const r = seeded(82),
    samples = [];
  for (let i = 0; i < 600; i++) {
    const wavelength = 390 + (i / 599) * 230;
    let source = 0.65 + (wavelength - 390) / 600;
    for (const f of FEATURES)
      source += f.amp * Math.exp(-0.5 * ((wavelength - f.rest * (1 + z)) / f.width) ** 2);
    const sky = 0.16 + 0.15 * Math.exp(-0.5 * ((wavelength - 557.9) / 1.2) ** 2),
      noise = (r() - 0.5) * 0.09;
    const counts = (source + sky + noise) * 1000 + 80;
    samples.push({ wavelength, source, sky, noise, counts, calibrated: (counts - 80) / 1000 });
  }
  return samples;
}
export function subtractSky(samples) {
  return samples.map((p) => p.calibrated - p.sky);
}
export function smooth(values) {
  return values.map((v, i) => {
    if (i < 1 || i >= values.length - 1) return v;
    return (values[i - 1] + 2 * v + values[i + 1]) / 4;
  });
}
export function armElbow(f) {
  const dx = f.x - f.bx,
    dy = f.y - f.by,
    d = Math.hypot(dx, dy),
    l = 0.058;
  const midx = (f.bx + f.x) / 2,
    midy = (f.by + f.y) / 2,
    h = Math.sqrt(Math.max(0, l * l - (d * d) / 4));
  return { x: midx - (dy / (d || 1)) * h, y: midy + (dx / (d || 1)) * h };
}
