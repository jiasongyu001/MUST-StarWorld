// Meridional reference section in mm. +z points from the secondary to the focus.
// [semi-diameter, front vertex z, centre thickness, front R, rear R,
//  front tilt, rear tilt (degrees), front polynomial A4, A6, A8]. null = plane.
// Only the two facing ADC surfaces are inclined, about their own vertices.
// Tracking changes the wedge azimuths; this view uses the design reference section.
const lenses = [
  [800, -890, 165, 3259, 8515.4, 0, 0, -7.901e-12, 7.148e-18, 5.958e-25],
  [725, -335, 110, 4226.8, 2098.3, 0, 0, 1.881e-11, -1.479e-17, -1.046e-24],
  [680, 715, 80, -2016.1, 5985.2, 0, 0.28],
  [680, 820, 125, 4560.7, null, -0.27, 0],
  [680, 1170, 190, 2152.8, 24716.5, 0, 0, -1.202e-11, 1.688e-17, -4.358e-24],
];

function face(z, radius, tilt = 0, conic = 0, a4 = 0, a6 = 0, a8 = 0) {
  const c = radius === null ? 0 : 1 / radius;
  const angle = (tilt * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  // Evaluate the sag and tangent at local transverse coordinate u, then rotate.
  function sample(u) {
    const q = u * u;
    const root = Math.sqrt(1 - (1 + conic) * c * c * q);
    const sag = (c * q) / (1 + root) + q * q * (a4 + q * (a6 + q * a8));
    const slope = (c * u) / root + u * q * (4 * a4 + q * (6 * a6 + q * 8 * a8));
    return {
      x: u * cos - sag * sin,
      z: z + sag * cos + u * sin,
      dx: cos - slope * sin,
      dz: sin + slope * cos,
    };
  }
  return { z, tilt, sample };
}

const primary = face(0, -16256, 0, -1.193);
const focus = face(2110.4, -11698.7, 0, 0, -3.768e-11, 5.87e-17);
const glass = lenses.map(([r, z, d, a, b, front, rear, ...terms]) => ({
  r,
  front: face(z, a, front, 0, ...terms),
  rear: face(z + d, b, rear),
}));

// Sphere/asphere intercepts and Snell refraction at representative visible light.
function trace(x, secondary) {
  let ray = { x, z: -8500 },
    theta = 0;
  const path = [ray];
  function hit(surface, ratio) {
    const k = Math.tan(theta);
    let u = ray.x + k * (surface.z - ray.z);
    for (let i = 0; i < 6; i++) {
      const p = surface.sample(u);
      const step = (p.x - ray.x - k * (p.z - ray.z)) / (p.dx - k * p.dz);
      u -= step;
      if (Math.abs(step) < 1e-8) break;
    }
    ray = surface.sample(u);
    path.push(ray);
    const normal = -Math.atan2(ray.dz, ray.dx);
    if (ratio === -1) theta = 2 * normal - theta;
    else if (ratio) theta = normal + Math.asin(ratio * Math.sin(theta - normal));
  }
  hit(primary, -1);
  hit(secondary, -1);
  const n = 1.46;
  for (const lens of glass) {
    hit(lens.front, 1 / n);
    hit(lens.rear, n);
  }
  hit(focus);
  return path;
}

// For the schematic, refocus the secondary for the single index used above.
// The resulting offset is a rendering choice, not a mechanical set point.
function refocus() {
  const mirror = (z) => face(z, -8073, 0, -6.543);
  function spread(z) {
    const m = mirror(z);
    return trace(2470, m).pop().x - trace(-2470, m).pop().x;
  }
  let z = -5520;
  for (let i = 0; i < 3; i++) {
    const d = spread(z);
    z -= d / (spread(z + 1) - d);
  }
  return mirror(z);
}

// Use the same scale on both axes so the small wedge angles are preserved.
export function opticalSection(cx, cy, scale) {
  const secondary = refocus();
  const point = ({ x, z }) => [cx + scale * x, cy + scale * z];
  const edge = (surface, left, right) =>
    Array.from({ length: 49 }, (_, i) => point(surface.sample(left + ((right - left) * i) / 48)));
  const rays = [-1, 1].flatMap((sign) =>
    [1380, 1910, 2470, 3100].map((x) => trace(sign * x, secondary).map(point)),
  );
  return {
    mirrors: [edge(primary, -3250, -900), edge(primary, 900, 3250), edge(secondary, -1200, 1200)],
    lenses: glass.map(({ r, front, rear }) => ({
      front: edge(front, -r, r),
      rear: edge(rear, -r, r),
      tilt: front.tilt || rear.tilt,
    })),
    rays,
    focus: edge(focus, -600, 600),
  };
}
