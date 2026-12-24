import { mobileAssembly } from './software-model.js';
async function fetchModel() {
  const response = await fetch('./assets/observatory.glb', {
    signal: globalThis.AbortSignal?.timeout?.(30000),
  });
  if (!response.ok) throw Error('望远镜模型加载失败');
  return response.arrayBuffer();
}

export function createObservatory(host) {
  const cover = document.getElementById('coverArt');
  const pane = document.createElement('canvas');
  pane.className = 'compat-view';
  pane.hidden = true;
  host.append(pane);
  let real = null,
    pose = {},
    night = 0,
    dirty = true,
    draw,
    bytes,
    status = 'loading';
  function notify(next) {
    status = next;
    host.dispatchEvent(new Event('modelstate'));
  }
  function renderFullMesh() {
    if (!dirty || host.hidden || !draw) return;
    pane.hidden = pose.step === 0;
    if (pose.step === 0 || !host.clientWidth || !host.clientHeight) return;
    const factor = Math.min(1.65, 620 / Math.max(host.clientWidth, host.clientHeight));
    const w = Math.round(host.clientWidth * factor),
      h = Math.round(host.clientHeight * factor);
    if (w !== pane.width || h !== pane.height) {
      pane.width = w;
      pane.height = h;
    }
    draw(pane, pose, pose.step === 3 ? night : 1);
    dirty = false;
  }
  function useCPU() {
    real = null;
    dirty = true;
    host.querySelectorAll('canvas:not(.horizon):not(.compat-view)').forEach((el) => el.remove());
    draw = mobileAssembly(bytes);
    renderFullMesh();
  }
  async function load() {
    notify('loading');
    try {
      const renderer = window.WebGL2RenderingContext
        ? import('./observatory.js').catch(() => null)
        : Promise.resolve(null);
      bytes = await fetchModel();
      // As soon as the full assembly arrives it can move. WebGL may still
      // be downloading. It adopts the current pose in the same paint cycle.
      async function activate(lib) {
        if (!lib) return;
        try {
          const model = await lib.createObservatory(host, bytes);
          model.update(pose);
          if (pose.step === 3) model.twilight(night);
          model.resize();
          if (pose.step !== 0 || !cover?.isConnected) model.tick();
          const gl = host.querySelector('canvas:not(.horizon):not(.compat-view)');
          gl.addEventListener('webglcontextlost', useCPU, { once: true });
          real = model;
          draw = null;
          pane.hidden = true;
        } catch {
          useCPU();
        }
      }
      useCPU();
      renderer.then(activate);
      notify('ready');
    } catch {
      notify('error');
    }
  }
  window.mustLaunch.shown.then(load);
  return {
    get status() {
      return status;
    },
    retry() {
      if (status === 'error') load();
    },
    update(next) {
      Object.assign(pose, next);
      dirty = true;
      real?.update(next);
    },
    tick() {
      if (pose.step === 0 && cover?.isConnected) return;
      if (real) {
        try {
          real.tick();
        } catch {
          useCPU();
        }
      } else renderFullMesh();
    },
    resize() {
      real?.resize();
      dirty = true;
    },
    reset() {
      real?.reset();
      dirty = true;
    },
    twilight(t) {
      night = t;
      real?.twilight(t);
      dirty = true;
    },
    portrait() {
      if (real) {
        try {
          return real.portrait();
        } catch {
          useCPU();
        }
      }
      const image = document.createElement('canvas');
      image.width = image.height = 1080;
      draw(image, pose, 1, true);
      return image;
    },
  };
}
