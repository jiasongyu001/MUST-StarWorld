import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createDoorController } from './doors.js';
export async function createObservatory(host, bytes) {
  const root = (await new GLTFLoader().parseAsync(bytes, './')).scene;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.localClippingEnabled = true;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(31, 1, 0.1, 190);
  host.append(renderer.domElement);
  scene.add(root);
  const get = (n) => root.getObjectByName(n),
    dome = get('Enclosure'),
    building = get('Building'),
    az = get('Azimuth'),
    tube = get('Elevation'),
    doors = createDoorController(root);
  const plane = new T.Plane(new T.Vector3(-0.34, 0, -0.94).normalize(), 0.2);
  for (const g of [building, dome])
    g.traverse((o) => {
      if (o.isMesh) o.material = o.material.clone();
    });
  scene.add(new T.HemisphereLight(0xe4efff, 0x7c95b5, 1.44));
  for (const [p, c, i] of [
    [[8, 24, 17], 0xffebd7, 1.56],
    [[-12, 20, -15], 0x9acfff, 2.3],
    [[12, 5, -9], 0x89beff, 0.75],
  ]) {
    const l = new T.DirectionalLight(c, i);
    l.position.set(...p);
    scene.add(l);
  }
  const lights = scene.children.filter((o) => o.isLight);
  const original = lights.map((l) => [l.color.clone(), l.intensity]);
  const sunlight = [0xffddca, 0xffbc7e, 0xffad80, 0xaba0de].map((c) => new T.Color(c));
  const moonlight = [0x9ebee8, 0x91b4e9, 0xa1ceff, 0x799ac8].map((c) => new T.Color(c));
  function twilight(t) {
    lights.forEach((l, i) => {
      l.color.lerpColors(sunlight[i], moonlight[i], t);
      l.intensity = T.MathUtils.lerp([1.5, 2.35, 2.9, 0.85][i], [0.77, 0.69, 1.42, 0.38][i], t);
    });
    dirty = true;
  }
  // Exhibition lighting is for the opening sequence and the following telescope views.
  const telescope = get('Telescope'),
    lit = [];
  telescope.traverse((o) => {
    if (!o.isMesh || !o.material.emissive) return;
    o.material = o.material.clone();
    const tint = o.name.endsWith('65d4ec')
      ? 0x59ecff
      : o.name.startsWith('Struts')
        ? 0xffd695
        : o.name.endsWith('bacbd8') || o.name.endsWith('a6b6cb')
          ? 0xffe4b3
          : o.name.endsWith('23374d')
            ? 0x21304a
            : o.name.includes('a92553')
              ? 0xe34c24
              : 0x96623a;
    lit.push([o.material, o.material.emissive.clone(), new T.Color(tint)]);
  });
  const gold = new T.PointLight(0xffb554, 0, 16, 2),
    ice = new T.PointLight(0x7deaff, 0, 12, 2);
  // Mount both light sources on the elevation assembly, preserving their opening pose.
  for (const [lamp, x, y, z] of [
    [gold, -2.7, 18, 5.4],
    [ice, 1, 17, -1],
  ]) {
    lamp.position.set(x, y - 15.05, z).applyAxisAngle(new T.Vector3(1, 0, 0), (-13 * Math.PI) / 180);
    tube.add(lamp);
  }
  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const gc = glow.getContext('2d'),
    gradient = gc.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, color] of [
    [0, '#fff'],
    [0.07, '#fff'],
    [0.15, '#ffffffaa'],
    [0.32, '#ffffff55'],
    [0.65, '#ffffff12'],
    [1, '#ffffff00'],
  ])
    gradient.addColorStop(stop, color);
  gc.fillStyle = gradient;
  gc.fillRect(0, 0, 128, 128);
  const map = new T.CanvasTexture(glow);
  const lamps = [0xffb554, 0x8beaff].map(
    (color) =>
      new T.SpriteMaterial({
        map,
        color,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
  );
  const fixtures = new T.Group();
  tube.add(fixtures);
  function lampRing(radius, y, n, size, material) {
    for (let i = 0; i < n; i++) {
      const lamp = new T.Sprite(lamps[material]),
        a = (2 * Math.PI * i) / n;
      lamp.position.set(radius * Math.cos(a), y, radius * Math.sin(a));
      lamp.scale.setScalar(size);
      fixtures.add(lamp);
    }
  }
  lampRing(3.78, 5.64, 12, 1.55, 0);
  lampRing(3.88, 0.95, 16, 1.8, 0);
  lampRing(3.1, 0.04, 12, 1.2, 1);
  lampRing(1.45, 6.35, 6, 1.05, 1);
  const baseLights = new T.Group();
  az.add(baseLights);
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      lamp = new T.Sprite(lamps[0]);
    lamp.position.set(5.82 * Math.cos(a), 0.94, 5.82 * Math.sin(a));
    lamp.scale.setScalar(1.32);
    baseLights.add(lamp);
  }
  function accent() {
    const t =
      s.step === 3 ? T.MathUtils.smoothstep(open, 0.04, 0.94) : [4, 6, 10].includes(s.step) ? 1 : 0;

    fixtures.visible = baseLights.visible = t > 0;
    lamps.forEach((m) => (m.opacity = t));
    gold.intensity = 58 * t;
    ice.intensity = 19 * t;
    for (const [mat, base, color] of lit) mat.emissive.copy(base).lerp(color, t * 0.61);
    if (s.step === 6) {
      // Half-speed orbit, centred on the slit at mid-exposure to avoid edge occlusion.
      const cameraAz =
        dome.rotation.y + T.MathUtils.degToRad(s.trackingSweep * (0.5 - s.tracking) * 0.5);
      const u = T.MathUtils.smoothstep(s.tracking, 0, 1);
      const center = new T.Vector3(0, 15.4 - 1.8 * u, 0);
      const direction = new T.Vector3(0, 0.25 + 0.37 * u, 1)
        .normalize()
        .applyAxisAngle(new T.Vector3(0, 1, 0), cameraAz);
      const near = Math.max(31, 21 / cam.aspect),
        far = Math.max(78, 57 / cam.aspect);
      cam.position.copy(center).addScaledVector(direction, near + (far - near) * u);
      cam.lookAt(center);
    }
    if (s.step === 3) {
      const zoom = T.MathUtils.smoothstep(open, 0.08, 1);
      const center = new T.Vector3(0, 13.6 + 2.55 * zoom, 0);
      const direction = new T.Vector3(0.32 - 0.29 * zoom, 0.39 + 0.34 * zoom, 1).normalize();
      cam.position
        .copy(center)
        .addScaledVector(direction, (75 - 32 * zoom) / Math.min(1, cam.aspect * 1.07));
      cam.lookAt(center);
    }
  }
  let s = {},
    open = 0,
    dirty = true,
    clipped = false;
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    dirty = true;
    resize();
  });
  function resize() {
    if (host.hidden || !host.clientHeight) return;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    cam.aspect = w / h;
    cam.zoom = s.step === 0 ? 1.1 : 1;
    const size = renderer.getSize(new T.Vector2());
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
    const [d, y, v] =
      s.step === 0
        ? [37.5, 14.1, [0.46, 0.27, 1]]
        : s.step === 4
          ? [31, 14.25, [0.91, 0.13, 1]]
          : s.step === 10
            ? [35, 15, [0.5, 0.16, 1]]
            : [75, 13.6, [0.32, 0.39, 1]];
    const center = new T.Vector3(0, y, 0);
    cam.position
      .copy(center)
      .addScaledVector(new T.Vector3(...v).normalize(), d / Math.min(1, cam.aspect * 1.07));
    cam.lookAt(center);
    cam.updateProjectionMatrix();
    dirty = true;
  }
  function update(next) {
    const last = s.step;
    s = { ...s, ...next };
    if (last !== s.step && [4, 6, 10].includes(s.step)) twilight(1);
    if (last !== s.step && s.step === 0)
      lights.forEach((l, i) => {
        l.color.copy(original[i][0]);
        l.intensity = original[i][1];
      });
    const bare = [0, 4].includes(s.step);
    building.visible = dome.visible = !bare;
    const clip = s.step === 10;
    if (clip !== clipped) {
      clipped = clip;
      for (const g of [building, dome])
        g.traverse((o) => {
          if (o.isMesh && o.name !== 'CentralPier') {
            o.material.clippingPlanes = clip ? [plane] : [];
            o.material.needsUpdate = true;
          }
        });
    }
    az.rotation.y = dome.rotation.y = (([0, 3].includes(s.step) ? 0 : s.az) * Math.PI) / 180;
    tube.rotation.x = ((90 - ([0, 3].includes(s.step) ? 77 : s.alt)) * Math.PI) / 180;
    if (last !== s.step || open !== s.open) {
      open = s.open;
      doors.setOpenness(open);
    }
    if (last !== s.step) resize();
    dirty = true;
  }
  function tick() {
    if (host.hidden) return;
    if (dirty) {
      accent();
      renderer.render(scene, cam);
      dirty = false;
    }
  }
  // Capture once while the live viewport is hidden. Reuse this transparent
  // render for the animated finale and the full-resolution souvenir.
  function portrait() {
    const image = document.createElement('canvas');
    image.width = image.height = 1080;
    const size = renderer.getSize(new T.Vector2()),
      ratio = renderer.getPixelRatio();
    const view = new T.PerspectiveCamera(31, 1, 0.1, 190);
    const center = new T.Vector3(0, 14.1, 0);
    view.position.copy(center).addScaledVector(new T.Vector3(0.76, 0.33, 1).normalize(), 34);
    view.lookAt(center);
    try {
      renderer.setDrawingBufferSize(1080, 1080, 1);
      accent();
      renderer.render(scene, view);
      image.getContext('2d').drawImage(renderer.domElement, 0, 0);
    } finally {
      renderer.setDrawingBufferSize(size.x, size.y, ratio);
      dirty = true;
    }
    return image;
  }
  return { portrait, resize, update, tick, twilight, getOpen: () => open, reset: resize };
}
