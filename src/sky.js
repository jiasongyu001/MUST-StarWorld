// Coordinates are preprojected onto each constellation's tangent plane.
// The positive x axis points west, positive y points north.
const rad = Math.PI / 180;
export const MUST_RADIUS = 1.4;
export function angularCircle(x, y) {
  const a = Math.atan(x * rad),
    d = Math.atan(y * rad * Math.cos(a));
  const r = MUST_RADIUS * rad;
  return Array.from({ length: 97 }, (_, i) => {
    const t = (i * Math.PI) / 48;
    const lat = Math.asin(Math.sin(d) * Math.cos(r) + Math.cos(d) * Math.sin(r) * Math.cos(t));
    const lon =
      a + Math.atan2(Math.sin(t) * Math.sin(r) * Math.cos(d), Math.cos(r) - Math.sin(d) * Math.sin(lat));
    return [Math.tan(lon) / rad, Math.tan(lat) / Math.cos(lon) / rad];
  });
}

export async function loadSky() {
  const response = await fetch('./assets/fields.json');
  if (!response.ok) throw Error('星图加载失败');
  const fields = await response.json();
  const cache = new Map();
  return {
    draw(ctx, index, width, height, mode, software = false) {
      const key = [index, width, height, mode].join('/');
      if (!cache.has(key)) {
        const { lines, stars } = fields[index];
        const points = lines.flat();
        const extent = (i) => Math.max(...points.map((p) => Math.abs(p[i])));
        const scale =
          mode === 'aim'
            ? (Math.min(width - 48, height - 110) * rad) / (2 * Math.tan(9 * rad))
            : 0.87 * Math.min((width - 58) / (2 * extent(0)), (height - 145) / (2 * extent(1)));
        const xy = ([x, y]) => [width / 2 + x * scale, height / 2 + 5 - y * scale];
        const layer = document.createElement('canvas');
        const ratio = Math.min(devicePixelRatio || 1, 2);
        layer.width = width * ratio;
        layer.height = height * ratio;
        const c = layer.getContext('2d', { willReadFrequently: software });
        c.scale(ratio, ratio);
        c.save();
        c.beginPath();
        c.rect(10, 42, width - 20, height - 82);
        c.clip();
        for (const p of stars) {
          const [x, y] = xy(p),
            r = p[2];
          if (x < 9 || x > width - 9 || y < 40 || y > height - 38) continue;
          c.fillStyle = ['#c6dcff', '#e4e9ef', '#ffd7ae'][p[4]];
          c.globalAlpha = p[3] / 255;
          c.beginPath();
          c.arc(x, y, r, 0, 2 * Math.PI);
          c.fill();
          if (r > 1.98) {
            c.globalAlpha = 0.2;
            c.beginPath();
            c.arc(x, y, r * 2.4, 0, 2 * Math.PI);
            c.fill();
          }
        }
        c.globalAlpha = 1;
        if (mode !== 'stars') {
          c.strokeStyle = '#83e6dc66';
          for (const line of lines) {
            c.beginPath();
            line.forEach((p, i) => (i ? c.lineTo(...xy(p)) : c.moveTo(...xy(p))));
            c.stroke();
          }
        }
        c.restore();
        c.fillStyle = '#8198b1';
        c.font = '9px sans-serif';
        c.fillText('北 N', width / 2 - 12, 55);
        c.fillText('东 E', 14, height / 2);
        if (cache.size >= 4) cache.delete(cache.keys().next().value);
        cache.set(key, { layer, layout: { xy, lines } });
      }
      const { layer, layout } = cache.get(key);
      ctx.drawImage(layer, 0, 0, width, height);
      return layout;
    },
  };
}
