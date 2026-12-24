// Use the very same GLB as WebGL, retaining every primitive and index.
// This reader is specific to the packed positions and indices in observatory.glb.
export function mobileAssembly(buffer) {
  const view = new DataView(buffer),
    len = view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, len)));
  const nodes = doc.nodes;
  const find = (name) => nodes.find((n) => n.name === name);
  const [mount, axis] = ['Telescope', 'Elevation'].map((n) => find(n).matrix.slice(12, 15));
  function read(i) {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    const offset = 28 + len + (v.byteOffset || 0) + (a.byteOffset || 0);
    if (a.componentType === 5126 && a.type === 'VEC3')
      return new Float32Array(buffer, offset, 3 * a.count);
    if (a.componentType === 5125 && a.type === 'SCALAR') return new Uint32Array(buffer, offset, a.count);
    throw Error('不支持的模型数据格式');
  }
  const meshes = [];
  for (const [group, name] of ['Building', 'Enclosure', 'Telescope', 'Azimuth', 'Elevation'].entries()) {
    for (const id of find(name).children) {
      const node = nodes[id];
      if (node.mesh == null) continue;
      const g = node.name === 'DoorLeft' ? 8 : node.name === 'DoorRight' ? 9 : group;
      for (const part of doc.meshes[node.mesh].primitives) {
        const verts = read(part.attributes.POSITION),
          tri = read(part.indices);
        const color = parseInt(doc.materials[part.material].name.slice(3), 16);
        meshes.push({
          group: g,
          verts,
          tri,
          points: new Float32Array(verts.length),
          rgb: [color >> 16, (color >> 8) & 255, color & 255],
        });
      }
    }
  }
  const rad = Math.PI / 180;
  let depth, image;
  function draw(canvas, s, night, portrait = false) {
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height,
      a = w / h;
    if (!image || image.width !== w || image.height !== h) {
      image = ctx.createImageData(w, h);
      depth = new Float32Array(w * h);
    }
    const pixels = new Uint32Array(image.data.buffer);
    pixels.fill(0);
    depth.fill(0);
    const bare = s.step === 4 || portrait,
      tracking = s.step === 6;
    const az = (s.step === 3 ? 0 : s.az) * rad,
      pitch = (90 - (s.step === 3 ? 77 : s.alt)) * rad;
    const ca = Math.cos(az),
      sa = Math.sin(az),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const smooth = (t) => {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    };
    const u = smooth(tracking ? s.tracking : (s.open - 0.08) / 0.92);
    const turn = tracking ? az + rad * s.trackingSweep * (0.5 - s.tracking) * 0.5 : 0;
    const yaw = tracking ? turn : Math.atan(portrait ? 0.76 : bare ? 0.91 : 0.32 - 0.29 * u);
    const tilt = tracking
      ? Math.atan(0.25 + 0.37 * u)
      : Math.atan((portrait ? 0.33 : bare ? 0.13 : 0.39 + 0.34 * u) * Math.cos(yaw));
    const ct = Math.cos(tilt),
      st = Math.sin(tilt),
      cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    const distance = portrait
      ? 34
      : tracking
        ? Math.max(31, 21 / a) * (1 - u) + Math.max(78, 57 / a) * u
        : (bare ? 31 : 75 - 32 * u) / Math.min(1, a * 1.07);
    const center = portrait ? 14.1 : bare ? 14.25 : tracking ? 15.4 - 1.8 * u : 13.6 + 2.55 * u;
    const lens = h / (2 * Math.tan(15.5 * rad));
    function project(p, k, x, y, z, g) {
      if (g === 4) {
        const yy = y * cp - z * sp + axis[1];
        z = y * sp + z * cp;
        y = yy;
      }
      if (g === 8) x -= 5.2 * s.open;
      if (g === 9) x += 5.2 * s.open;
      if (g >= 2 && g <= 4) y += mount[1];
      if (g === 1 || g === 3 || g === 4 || g >= 8) {
        const xx = x * ca + z * sa;
        z = z * ca - x * sa;
        x = xx;
      }
      y -= center;
      const side = x * cy - z * sy,
        front = x * sy + z * cy,
        inv = 1 / (distance - front * ct - y * st);
      p[k] = w * 0.5 + side * lens * inv;
      p[k + 1] = h * 0.5 - (y * ct - front * st) * lens * inv;
      p[k + 2] = inv;
    }
    function triangle(q, i, j, k, c, light) {
      const x = q[i],
        y = q[i + 1],
        z = q[i + 2],
        bx = q[j],
        by = q[j + 1],
        cx = q[k],
        cy = q[k + 1];
      const dx = bx - x,
        dy = by - y,
        ex = cx - x,
        ey = cy - y,
        det = dx * ey - dy * ex;
      if (Math.abs(det) < 0.02 || z <= 0 || q[j + 2] <= 0 || q[k + 2] <= 0) return;
      const x0 = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
        x1 = Math.min(w - 1, Math.floor(Math.max(x, bx, cx)));
      const y0 = Math.max(0, Math.ceil(Math.min(y, by, cy))),
        y1 = Math.min(h - 1, Math.floor(Math.max(y, by, cy)));
      if (x0 > x1 || y0 > y1) return;
      const dz = q[j + 2] - z,
        ez = q[k + 2] - z;
      const ux = ey / det,
        uy = -ex / det,
        vx = -dy / det,
        vy = dx / det;
      const nx = ((ux * dz + vx * ez) * lens) / z,
        ny = ((uy * dz + vy * ez) * lens) / z;
      const lit = Math.max(
        -0.42,
        Math.min(0.58, (0.28 - 0.62 * nx + 0.71 * ny) / Math.sqrt(1 + nx * nx + ny * ny)),
      );
      const scale = (light ? 0.97 : 0.94 - 0.28 * night) + lit * 0.78;
      const r = Math.min(255, c[0] * scale + light * 39),
        g = Math.min(255, c[1] * scale + light * 25),
        b = Math.min(255, c[2] * scale + light * 10 + night * 10);
      const color = (255 << 24) | (b << 16) | (g << 8) | r;
      for (let py = y0; py <= y1; py++) {
        let u = (x0 - x) * ux + (py - y) * uy,
          v = (x0 - x) * vx + (py - y) * vy,
          index = py * w + x0;
        for (let px = x0; px <= x1; px++, index++, u += ux, v += vx) {
          if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
          const d = z + u * dz + v * ez;
          if (d > depth[index]) {
            depth[index] = d;
            pixels[index] = color;
          }
        }
      }
    }
    const brightness = bare || tracking ? 1 : smooth((s.open - 0.04) / 0.9);
    for (const { group: g, verts: v, tri: f, points: q, rgb } of meshes) {
      const scope = g >= 2 && g <= 4;
      if (bare && !scope) continue;
      for (let i = 0; i < v.length; i += 3) project(q, i, v[i], v[i + 1], v[i + 2], g);
      for (let i = 0; i < f.length; i += 3)
        triangle(q, 3 * f[i], 3 * f[i + 1], 3 * f[i + 2], rgb, scope ? brightness : 0);
    }
    ctx.putImageData(image, 0, 0);
    if (brightness > 0) {
      const spot = [],
        radius = Math.min(w, h) * 0.023;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [g, r, y, n, c] of [
        [3, 5.82, 0.94, 32, '255,171,75'],
        [4, 3.78, 5.64, 12, '255,196,90'],
        [4, 3.88, 0.95, 16, '115,230,255'],
      ]) {
        for (let i = 0; i < n; i++) {
          const t = (2 * Math.PI * i) / n;
          project(spot, 0, Math.cos(t) * r, y, Math.sin(t) * r, g);
          const [x, y0, d] = spot;
          if (
            x < 0 ||
            y0 < 0 ||
            x >= w ||
            y0 >= h ||
            d * 1.018 < depth[Math.floor(y0) * w + Math.floor(x)]
          )
            continue;
          const grad = ctx.createRadialGradient(x, y0, 0, x, y0, radius);
          grad.addColorStop(0, 'rgba(' + c + ',' + brightness + ')');
          grad.addColorStop(0.29, 'rgba(' + c + ',' + brightness * 0.47 + ')');
          grad.addColorStop(1, 'rgba(' + c + ',0)');
          ctx.fillStyle = grad;
          ctx.fillRect(x - radius, y0 - radius, radius * 2, radius * 2);
        }
      }
      ctx.restore();
    }
  }
  return draw;
}
