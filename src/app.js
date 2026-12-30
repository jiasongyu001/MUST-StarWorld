import { opticalSection } from './wide-field.js';
import { loadSky, angularCircle, MUST_RADIUS } from './sky.js';
import { createObservatory } from './viewer.js';
import { ZODIACS, FEATURES, seeded, makeSpectrum, subtractSky, smooth, armElbow } from './science.js';
const $ = (id) => document.getElementById(id),
  canvas = $('labCanvas'),
  ctx = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!CSS.supports('height', '100dvh')) {
  const fitWindow = () =>
    document.documentElement.style.setProperty('--phone-height', innerHeight + 'px');
  fitWindow();
  window.addEventListener('resize', fitWindow);
}
import narration from './narration.js';
import { soundTrack } from './sound.js';
import colours from './colours.json';
const sound = soundTrack($('sound'));
const { items: script, footer } = narration;
const recordContacts = [
  '官网　https://must.astro.tsinghua.edu.cn/zh',
  'HR 邮箱　must_hr@mail.tsinghua.edu.cn',
];
const stageKey = (i) => (i === 0 ? '序章' : String(i).padStart(2, '0'));
function titleScale(id) {
  return (script[id].sizes.title || 100) / 100;
}
function bodyPx(id) {
  return script[id].sizes.copyPx ?? (id.startsWith('10-') ? 14 : 15.5);
}
function readingSize(id) {
  const size = bodyPx(id);
  if (id === '06' || id.startsWith('06-')) {
    if (innerHeight < 550 || innerWidth < 346) return Math.min(13, size);
    if (innerHeight < 645) return Math.min(14.5, size);
  }
  return size;
}
function headingSize(id) {
  const title = $('title'),
    scale = titleScale(id);
  title.style.fontSize = '';
  if (scale !== 1) title.style.fontSize = parseFloat(getComputedStyle(title).fontSize) * scale + 'px';
  $('description').style.lineHeight = '';
  $('description').style.fontSize = readingSize(id) + 'px';
}
const trackingSweep = 55;
const aimStart = { az: -4.5, alt: -(1.75 + 2 * MUST_RADIUS) };
// Both axes move the field by 1° per 60° of dial rotation.
const dialDegrees = { az: 60, alt: 60 };
// Independent visual motion for the telescope; never constrain the sky controls.
const pitchMultiplier = 2;
function aimPose() {
  const turn = (state.alt - aimStart.alt) * dialDegrees.alt;
  const elevation = 75 - turn * (4 / 60) * pitchMultiplier;
  return { az: 12 + state.az * 10, alt: Math.max(0, Math.min(90, elevation)) };
}
let observatory;
observatory = createObservatory($('threeHost'));

let sky = null,
  skyError = false;
async function getSky() {
  skyError = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const catalogue = await loadSky();
      sky = catalogue;
      if (state.step === 2) gate();
      if ([4, 5].includes(state.step)) intro.painted = false;
      return;
    } catch {
      if (!attempt) await waitMs(450);
    }
  }
  skyError = !sky;
  if (state.step === 2) gate();
}
const state = {
  step: 0,
  zodiac: 0,
  open: 0,
  ...aimStart,
  aligned: false,
  exposed: false,
  exposing: false,
  exposure: 1200,
  zGuess: 0,
  feature: 0,
  fibers: [],
};
window.mustLaunch.shown.then(getSky);
const target = { az: 0, alt: 0 };
let red = 0.12,
  data = makeSpectrum(red),
  strips = [];
function beginTarget(i) {
  detectorLayer = null;
  Object.assign(state, {
    zodiac: i,
    open: 0,
    ...aimStart,
    aligned: false,
    exposed: false,
    zGuess: 0,
    feature: 0,
    fibers: [],
  });
  selectedFiber = null;
  red = [0.12, 0.075, 0.155, 0.09, 0.185, 0.135, 0.06, 0.145, 0.105, 0.165, 0.085, 0.195][i];
  strips = Array.from({ length: 8 }, (_, j) =>
    makeSpectrum(j === 3 ? red : 0.04 + ((i * 7 + j * 3) % 18) * 0.01),
  );
  data = strips[3];
  cleaned = subtractSky(data);
  processed = smooth(cleaned);
}
let cleaned = subtractSky(data),
  processed = smooth(cleaned),
  W = 380,
  H = 365,
  drag = null,
  selectedFiber = null;
const configs = [
  ['序章', 'A NIGHT AT MUST', null, null, '', '点击进入 →', 'MUST / 望远镜本体'],
  ['选择星座', 'YOUR PATCH OF SKY', null, null, '', '确认，查看星图 →', '十二星座 / 选择方向'],
  ['预约星夜', 'PLAN YOUR NIGHT', null, null, '', '进入夜晚 →', '观测准备 / 等待日落'],
  ['开启圆顶', '01 / OPEN THE ENCLOSURE', null, null, '', '指向目标天区 →', '夜间 / 圆顶开启'],
  ['指向天区', '02 / POINT THE TELESCOPE', null, null, '', '进入光纤焦面 →', '天区定位 / 视场匹配'],
  ['光纤定位', '03 / PLACE THE FIBERS', null, null, '', '开始跟踪观测 →', '焦面局部 / 机械臂示意'],
  ['跟踪曝光', '04 / TRACK & EXPOSE', null, null, '', '开始曝光 →', 'MUST / 模拟跟踪'],
  ['原始信息', '05 / RAW DETECTOR DATA', null, null, '', '扣除天空背景 →', '二维光谱'],
  ['扣除背景', '06 / SKY SUBTRACTION', null, null, '', '平滑光谱 →', '天光背景扣除'],
  ['平滑光谱', '07 / SMOOTHING', null, null, '', '读取谱线信息 →', '三点平滑'],
  ['解读信号', '08 / READ THE SIGNAL', null, null, '', '匹配目标红移 →', '特征谱线'],
  ['匹配红移', '09 / REDSHIFT', null, null, '', '查看观测结果 →', '谱线匹配'],
  ['未来目标', 'BEYOND ONE NIGHT', null, null, '', '保存我的星光记录 ↓', '宇宙大尺度结构'],
].map((row, i) => {
  const entry = script[stageKey(i)];
  row[2] = entry.title;
  row[3] = entry.copy;
  return row;
});
function zodiac() {
  return ZODIACS[state.zodiac];
}
function label(text, x, y, color = '#9eb2c8', size = 10) {
  ctx.fillStyle = color;
  ctx.font = size + 'px "Segoe UI","Microsoft YaHei",sans-serif';
  ctx.fillText(text, x, y);
}
function dot(x, y, r, color) {
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function line(a, b, color = '#85e4dc', width = 1, dash = []) {
  ctx.beginPath();
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.stroke();
  ctx.setLineDash([]);
}
function outline(x, y, r, color) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}
function range(id, name, min, max, value, unit = '', step = 1) {
  return (
    '<label class="control-row" for="' +
    id +
    '">' +
    name +
    '<strong id="' +
    id +
    'Value">' +
    value +
    unit +
    '</strong></label><input type="range" id="' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '">'
  );
}
function stats(items) {
  return (
    '<div class="stat-grid">' +
    items
      .map(([a, b]) => '<div class="stat"><strong>' + a + '</strong><span>' + b + '</span></div>')
      .join('') +
    '</div>'
  );
}
let intro;
function render() {
  delete document.body.dataset.opened;
  $('outro')?.remove();
  stageMain.style.removeProperty('--fade');
  $('bands')?.remove();
  $('emissionLabels')?.remove();
  delete document.body.dataset.relay;
  for (const el of [document.querySelector('.heading'), document.querySelector('.view-meta'), $('next')])
    el.style.opacity = '';
  const entering = intro?.step !== state.step;
  $('controls').inert = false;
  $('controls').classList.remove('waiting');
  $('threeHost')
    .querySelectorAll('.horizon')
    .forEach((layer) => layer.remove());
  const s = state.step,
    c = configs[s];
  document.body.dataset.stage = s;
  $('eyebrow').textContent = c[1];
  $('next').textContent = c[5];
  $('viewLabel').textContent = c[6];
  $('stepCount').textContent = s === 0 ? '序章' : String(s).padStart(2, '0') + ' / 12';
  $('stepRail').innerHTML = Array.from(
    { length: 12 },
    (_, i) => '<i class="' + (i + 1 === s ? 'active' : i + 1 < s ? 'done' : '') + '"></i>',
  ).join('');
  $('back').hidden = s === 0;
  $('back').disabled = state.exposing;
  $('toast').textContent = '';
  $('next').disabled = false;
  const is3D = [0, 3, 6].includes(s),
    inset = s === 4;
  $('viewport').hidden = s === 1;
  $('threeHost').hidden = !is3D && !inset;
  $('threeHost').classList.toggle('inset', inset);
  canvas.hidden = is3D || s === 1;
  $('modeTag').textContent = is3D || inset || s === 5 ? '' : s === 2 ? 'J2000' : '模拟数据';
  $('viewHint').textContent = is3D
    ? s === 0
      ? '6.5 米主镜　·　2.4 米副镜'
      : s === 3
        ? '顺时针转动，打开圆顶'
        : s === 6
          ? '星光经主镜、副镜和改正镜组到达焦面 · 光路示意'
          : '青海冷湖 · 赛什腾山'
    : s === 4
      ? '转动齿轮调整指向'
      : s === 5
        ? '拖动橙色端点，或点端点后点目标'
        : s === 10
          ? '点选标记，了解这条谱线'
          : s === 2
            ? '恒星位置与星等来自实测目录'
            : '波长从左向右增加';
  if ($('threeHost').parentNode !== $('viewport')) $('viewport').prepend($('threeHost'));
  $('controls').innerHTML = '';
  $('threeHost').setAttribute(
    'aria-label',
    s === 0 ? 'MUST 望远镜固定视角结构模型' : 'MUST 观测楼与望远镜结构模型',
  );
  observatory.update({
    step: s === 12 ? 4 : s >= 10 ? 9 : s,
    night: s >= 3,
    open: state.open,
    az: s === 12 ? 5 : 12 + state.az + (state.exposed ? trackingSweep : 0),
    alt: s === 12 ? 62 : 68 - state.alt + (state.exposed ? -20 : 0),
    trackingSweep,
    tracking: state.exposed ? 1 : 0,
    telescopeOnly: s === 0,
    interactive: false,
  });
  if (s === 0) {
    $('controls').innerHTML = stats([
      ['6.5 米', '主镜口径'],
      ['2 万余根', '特种光纤数量'],
      ['冷湖赛什腾山', '顶级光学台址'],
    ]);
  }
  if (s === 1) picker();

  if (entering) {
    intro = { step: s, glyphs: [], start: null, duration: 0 };
    $('title').replaceChildren();
    $('description').replaceChildren();
  }
  let delay = 0;
  function typeLine(element, text) {
    if (!entering) return;
    if (s === 0) {
      element.append(document.createTextNode(text));
      intro.done = true;
      return;
    }
    for (const character of text) {
      const glyph = document.createElement('span');
      glyph.textContent = character;
      glyph.style.opacity = 0;
      intro.glyphs.push({ glyph, delay });
      intro.duration = delay + 80;
      element.append(glyph);
      delay +=
        character === '。'
          ? 270
          : character === '，'
            ? 165
            : s === 7
              ? 104
              : s === 8 || s === 9
                ? 98
                : s === 2 || s === 3
                  ? 82
                  : 62;
    }
  }

  headingSize(stageKey(s));
  if (entering && s !== 2) {
    const lines = c[2].split('<br>');
    lines.forEach((line, i) => {
      if (i) $('title').append(document.createElement('br'));
      typeLine($('title'), line);
    });
    delay += 200;
    typeLine($('description'), c[3].trimEnd());
  }
  if (s === 2) {
    const { name, month, symbol } = zodiac();
    $('viewLabel').textContent = name;
    const fill = (t) => t.replaceAll('［星座名称］', name).replaceAll('［月份］', month);
    typeLine($('title'), fill(c[2]));
    delay += 320;
    typeLine($('description'), fill(c[3]));
    $('controls').innerHTML = stats([
      [symbol, name],
      [month + ' 月', '观测月份'],
      ['22:30', '观测时间'],
    ]);
  }
  if (s === 3) {
    $('viewLabel').textContent = '冷湖 · 赛什腾山';
    $('controls').inert = true;
    $('controls').classList.add('waiting');
    intro.night = horizon(true);
    $('threeHost').prepend(horizon(false), intro.night);
    $('controls').innerHTML =
      '<div class="gear-console"><strong>顺时针转动</strong><div id="gear" class="gear-control" role="slider" tabindex="0" aria-label="顺时针转动，打开圆顶" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      Math.round(state.open * 100) +
      '"><svg viewBox="0 0 200 200" aria-hidden="true"><g id="gearRotor">' +
      gearSvg() +
      '</g></svg><span class="gear-centre" id="openingValue">' +
      Math.round(state.open * 100) +
      '%</span></div><strong>打开圆顶</strong></div><div class="progress"><span id="openingBar" style="width:' +
      state.open * 100 +
      '%"></span></div>';
    $('gearRotor').style.transform = 'rotate(' + state.open * 1440 + 'deg)';
  }
  if (s === 4) aimControls();
  if (s === 5) {
    if (entering) {
      selectedFiber = null;
      state.fibers = focusFibers();
    }
    $('viewLabel').textContent = 'MUST / 光纤焦面';
  }
  if (s === 6) {
    const skyLayer = horizon(true);
    skyLayer.style.opacity = 1;
    skyLayer.style.transform = 'translateX(' + (state.exposed ? 0 : -16.667) + '%)';
    $('threeHost').prepend(skyLayer);
    $('controls').innerHTML =
      '<div class="progress"><span id="exposureBar" style="width:' +
      (state.exposed ? 100 : 0) +
      '%"></span></div>';
    if (state.exposed) {
      intro.relay = newRelay();
      document.body.dataset.relay = 'on';
      $('threeHost').hidden = true;
      canvas.hidden = false;
      $('next').textContent = '跳至光谱仪室 →';
    }
  }
  if (s === 7) {
    intro.scan = 0;
    intro.detector = detectorStrips();
    const words = intro.glyphs.map((g) => g.glyph.textContent).join('');
    const anchors = ['第 4 条', '放大这条', '逐列'].map(
      (term) => intro.glyphs[words.indexOf(term)]?.delay,
    );
    intro.cues = anchors.every((t, i) => Number.isFinite(t) && (!i || t > anchors[i - 1] + 160))
      ? anchors
      : [0.3, 0.5, 0.68].map((t) => intro.duration * t);
    const replay = document.createElement('button');
    replay.className = 'mini-btn';
    replay.id = 'reExtract';
    replay.textContent = '重新提取';
    $('controls').innerHTML = '<span class="drag-tip" id="scanTip">正在放大第 4 条光谱</span>';
    $('controls').append(replay);
    tapAfterDrag(replay);
    replay.onclick = () =>
      dissolve(
        () => {
          intro = null;
          render();
        },
        { out: 180, fadeIn: 280 },
      );
  }
  if (s === 8 || s === 9) {
    const copy = intro.glyphs.map((g) => g.glyph.textContent).join('');
    const cue = copy.indexOf(s === 8 ? '逐个波长' : '通过加权');
    intro.scanStart = cue >= 0 ? intro.glyphs[cue].delay / intro.duration : 0.52;
    intro.samples = { raw: data.map((v) => v.calibrated), sky: data.map((v) => v.sky) };
    $('controls').innerHTML =
      '<button class="mini-btn" id="repeatReduction">' +
      (s === 8 ? '重看背景扣除' : '重看平滑过程') +
      '</button>';
    $('repeatReduction').onclick = () =>
      dissolve(
        () => {
          intro = null;
          render();
        },
        { out: 180, fadeIn: 280 },
      );
  }
  if (s === 10 || s === 11) {
    const labels = document.createElement('div');
    labels.id = 'emissionLabels';
    labels.innerHTML = '<div><b>波长 / nm</b><span>理论波长</span><em>观测波长</em></div>';
    if (s === 10) $('viewLabel').textContent = '特征谱线 · 横轴为观测波长 / nm';
    FEATURES.forEach((f, i) => {
      if (f.amp <= 0) return;
      const field = document.createElement(s === 10 ? 'button' : 'div');
      field.dataset.line = i;
      field.innerHTML =
        '<b>' +
        f.name +
        '</b><span>' +
        f.rest.toFixed(2) +
        '</span><em>' +
        (f.rest * (1 + red)).toFixed(2) +
        '</em>';
      if (s === 10) field.onclick = () => selectFeature(i);
      labels.append(field);
    });
    $('viewport').append(labels);
  }
  if (s === 10) {
    const bands = document.createElement('div');
    bands.id = 'bands';
    bands.style.setProperty('--lines', FEATURES.length);
    bands.innerHTML = FEATURES.map(
      (f, i) =>
        '<button class="mini-btn" data-feature="' +
        i +
        '" aria-label="' +
        f.name +
        '">' +
        f.name.replace('[O III] ', '[O III]<br>') +
        '</button>',
    ).join('');
    $('viewport').append(bands);
    $('controls').innerHTML = '<div id="lineDetail" class="line-detail" aria-live="polite"></div>';
    bands
      .querySelectorAll('button')
      .forEach((b) => (b.onclick = () => selectFeature(+b.dataset.feature)));
    selectFeature(state.feature);
  }
  if (s === 11) {
    $('controls').innerHTML =
      range('redshift', '移动滑块，让虚线与谱线重合', 0, 0.22, state.zGuess, '', 0.005) +
      '<div id="match"><p class="status" id="zStatus"></p><button id="zAssist" class="mini-btn">辅助匹配</button></div><div id="cosmos" aria-live="polite"></div>';
    $('redshift').onpointerdown = (e) => {
      intro.adjusting = true;
      clearAdvance();
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    $('redshift').onlostpointercapture = () => {
      intro.adjusting = false;
    };
    $('redshift').oninput = (e) => {
      state.zGuess = +e.target.value;
      updateZ();
    };
    $('zAssist').onclick = () => {
      state.zGuess = red;
      $('redshift').value = red;
      updateZ();
    };
    updateZ();
  }
  if (s === 12) {
    intro.volume = universe();
    intro.volume.model = observatory.portrait();
    intro.volume.date = new Date();
    $('modeTag').textContent = '';
    $('controls').innerHTML =
      '<div class="mini-actions"><button class="mini-btn" id="replayMap">重看星系地图</button><button class="mini-btn" id="restart">重新探索</button></div>';
    $('restart').onclick = restart;
    const layer = document.createElement('canvas');
    layer.id = 'outro';
    layer.hidden = true;
    layer.setAttribute('role', 'img');
    layer.setAttribute(
      'aria-label',
      [script['12-1'].title, letter(intro.volume), footer, ...recordContacts].join('。'),
    );
    stageMain.append(layer);
    $('replayMap').onclick = () =>
      dissolve(() => {
        layer.hidden = true;
        intro.volume.timeShown = null;
        stageMain.style.removeProperty('--fade');
        intro.start = null;
        intro.done = false;
        intro.glyphs.forEach(({ glyph }) => (glyph.style.opacity = 0));
      });
  }

  reserveTextSpace();
  fitText();
  gate();
  resize();
  observatory.resize();
}
function fitText() {
  const s = state.step,
    desc = $('description');
  if (s === 1 || s === 6 || innerWidth > innerHeight) return;
  const min = s === 11 ? 165 : s === 10 ? 222 : s === 9 ? 267 : s === 4 ? 184 : 180;
  const size = bodyPx(stageKey(s));
  if ($('viewport').clientHeight < min) {
    desc.style.lineHeight = '1.3';
    for (let px = size - 0.5; px >= 12 && $('viewport').clientHeight < min; px -= 0.5)
      desc.style.fontSize = px + 'px';
  }
}
function reserveTextSpace() {
  const step = state.step,
    desc = $('description');
  desc.style.minHeight = '';
  const target = step === 6 ? desc : step === 10 ? $('lineDetail') : null;
  if (!target) return;
  const sample = target.cloneNode(false);
  sample.style.cssText =
    'position:absolute;visibility:hidden;pointer-events:none;height:auto;min-height:0;width:' +
    target.getBoundingClientRect().width +
    'px';
  target.before(sample);
  const options = step === 6 ? [configs[6][3], ...relayScenes.map((row) => row[2])] : FEATURES;
  let height = 0;
  for (const [i, value] of options.entries()) {
    if (step === 6) {
      sample.style.fontSize = readingSize(i ? '06-' + i : '06') + 'px';
      sample.textContent = value;
    } else featureContent(sample, i);
    height = Math.max(height, sample.getBoundingClientRect().height);
  }
  sample.remove();
  target.style.minHeight = Math.ceil(height) + 'px';
}
window.addEventListener('resize', () => {
  headingSize(
    state.step === 6 && intro?.relay?.index >= 0
      ? '06-' + (intro.relay.index + 1)
      : stageKey(state.step),
  );
  reserveTextSpace();
  fitText();
});
function gate() {
  const s = state.step;
  intro.painted = false;
  const preview = s === 5 && !intro.done;
  $('next').style.visibility = preview ? 'hidden' : '';
  let ready = true;
  if (s === 3) ready = state.open === 1;
  if (s === 4) ready = state.aligned;
  if (s === 5) ready = !preview && state.fibers.every((f) => f.aligned);
  if (s >= 7 && s <= 9) ready = !!intro.done;
  if (s === 7) ready = ready && intro.scan === 1;
  if (s === 11) ready = Math.abs(state.zGuess - red) < 0.0026;
  if (s === 2) {
    const model = observatory.status || 'ready';
    ready = sky ? model !== 'loading' : skyError;
    $('next').textContent = !sky
      ? skyError
        ? '重新加载星图'
        : '正在加载星图…'
      : model === 'error'
        ? '重新加载望远镜模型'
        : model === 'loading'
          ? $('threeHost').dataset.loadText || '正在加载望远镜模型…'
          : configs[2][5];
  }
  if (state.exposing) ready = false;
  $('next').disabled = !ready;
  $('next').hidden = s === 3 && !ready;
  if (!ready && !switching) clearAdvance();
}

$('threeHost').addEventListener('modelprogress', () => {
  if (state.step === 2 && sky && observatory.status === 'loading')
    $('next').textContent = $('threeHost').dataset.loadText;
});
$('threeHost').addEventListener('modelstate', () => {
  if (state.step === 2) gate();
});
// Completion is a sound cue only, except for the transition after exposure.
let advance = null;
function clearAdvance() {
  if (!advance) return;
  advance = null;
  delete $('next').dataset.seconds;
  sound.hold(false);
}
function canAdvance() {
  if ($('next').disabled || intro.adjusting) return false;
  switch (state.step) {
    case 2:
      return sky && intro.done && (!observatory.status || observatory.status === 'ready');
    case 3:
      return state.open === 1;
    case 4:
    case 5:
    case 7:
    case 8:
    case 9:
    case 11:
      return true;
    case 6:
      return intro.exposureDone || intro.relay?.settled;
    case 10:
      return intro.done;
    default:
      return false;
  }
}
function updateAdvance() {
  if (switching || $('info').open || document.hidden) return;
  if (!canAdvance()) {
    clearAdvance();
    return;
  }
  const now = performance.now();
  if (!advance) {
    const exposure = state.step === 6 && intro.exposureDone;
    advance = { until: exposure ? now + 1000 : null };
    if (!exposure) sound.hold(true);
  }
  if (advance.until === null) return;
  const left = advance.until - now;
  if (left <= 0) {
    $('next').click();
    return;
  }
  const seconds = String(Math.ceil(left / 1000));
  if ($('next').dataset.seconds !== seconds) $('next').dataset.seconds = seconds;
}
function pauseAdvance() {
  if (advance?.until == null) return;
  if (document.hidden || $('info').open) advance.pausedAt ??= performance.now();
  else if (advance.pausedAt != null) {
    advance.until += performance.now() - advance.pausedAt;
    delete advance.pausedAt;
  }
}
document.addEventListener('visibilitychange', pauseAdvance);
$('info').addEventListener('close', pauseAdvance);

function selectFeature(i) {
  intro.painted = false;
  state.feature = i;
  updateFeature();
  $('emissionLabels')
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.line === i)));
  $('bands')
    .querySelectorAll('button')
    .forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
}
function featureContent(box, i) {
  const id = '10-' + (i + 1),
    f = FEATURES[i],
    entry = script[id];
  const title = document.createElement('strong'),
    copy = document.createElement('span'),
    nm = document.createElement('span');
  title.textContent = entry.title;
  copy.textContent = entry.copy;
  title.style.fontSize = 12 * titleScale(id) + 'px';
  copy.style.fontSize = bodyPx(id) + 'px';
  nm.className = 'small';
  nm.textContent =
    '静止 ' + f.rest.toFixed(2) + ' nm → 模拟观测 ' + (f.rest * (1 + red)).toFixed(2) + ' nm';
  box.replaceChildren(title, copy, document.createElement('br'), nm);
}
function updateFeature() {
  const box = $('lineDetail');
  if (!reduced) box.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 220 });
  featureContent(box, state.feature);
}
// Flat matter + Lambda cosmology. Integrate distance and lookback time at low z.
function cosmology(z) {
  const H0 = 70,
    om = 0.3,
    ol = 1 - om,
    ht = 3.08567758e19 / H0 / 31557600 / 1e8,
    dz = z / 100;
  let distance = 0,
    time = 0;
  for (let i = 0; i < 100; i++) {
    const a = 1 + (i + 0.5) * dz,
      d = dz / Math.sqrt(om * a ** 3 + ol);
    distance += d;
    time += d / a;
  }
  const age = ((2 * ht) / (3 * Math.sqrt(ol))) * Math.asinh(Math.sqrt(ol / om) / (1 + z) ** 1.5);
  return [ht * distance, ht * time, age];
}
function updateZ() {
  const good = Math.abs(state.zGuess - red) < 0.0026;
  $('redshiftValue').textContent = state.zGuess.toFixed(3);
  $('zStatus').textContent = good
    ? '已匹配 · z = ' + red.toFixed(3)
    : state.zGuess === 0
      ? '模板位于静止波长'
      : state.zGuess < red
        ? '向长波方向移动 →'
        : '← 向短波方向移动';
  const values = good ? cosmology(red) : [];
  $('cosmos').innerHTML = stats(
    ['共动距离', '光传播时间', '发光时宇宙年龄'].map((title, i) => [
      good ? values[i].toFixed(1) + (i ? ' 亿年' : ' 亿光年') : '—',
      title,
    ]),
  );
  gate();
}

const stageMain = document.querySelector('main');
let switching = false;
const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function dissolve(change, { hold = 0, out = 260, fadeIn = 370 } = {}) {
  if (switching) return;
  switching = true;
  stageMain.inert = true;
  $('back').inert = true;
  drag = null;
  guideDrag = null;
  let dim, reveal;
  const opacity = (a, b, duration) =>
    stageMain.animate([{ opacity: a }, { opacity: b }], {
      duration,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
  try {
    if (hold) await waitMs(hold);
    dim = opacity(1, 0, reduced ? 95 : out);
    await dim.finished;
    clearAdvance();
    change();
    // Give the new view a paint cycle before bringing it into view.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    reveal = opacity(0, 1, reduced ? 110 : fadeIn);
    dim.cancel();
    await reveal.finished;
  } finally {
    dim?.cancel();
    reveal?.cancel();
    stageMain.inert = false;
    $('back').inert = false;
    switching = false;
  }
}
function showStage(step) {
  state.step = step;
  drag = null;
  render();
}
function go(step) {
  if (state.exposing || switching) return;
  const resume = state.step === 7 && step === 6;
  return dissolve(
    () => {
      if (state.step === 1 && step === 2) beginTarget(state.zodiac);
      if (state.step === 4 && step === 3) Object.assign(state, { open: 0, aligned: false, ...aimStart });
      showStage(step);
      if (resume) intro.relay.skip = true;
    },
    state.step === 0 && step === 1 ? { out: 120, fadeIn: 200 } : {},
  );
}
$('back').onclick = () => {
  if (state.step === 6 && state.exposed) {
    dissolve(() => {
      state.exposed = false;
      intro = null;
      render();
    });
    return;
  }
  go(state.step - 1);
};
// Some touch browsers suppress the next synthesized click after a drag.
// Accept a short tap directly and suppress only its duplicate click.
function tapAfterDrag(button) {
  let touch = null,
    lastTap = -Infinity;
  button.addEventListener('pointerdown', (e) => {
    if (
      e.pointerType === 'touch' &&
      e.isPrimary &&
      !switching &&
      [1, 3, 4, 5, 6, 7, 11].includes(state.step) &&
      !button.disabled
    )
      touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  button.addEventListener('pointercancel', () => {
    touch = null;
  });
  button.addEventListener('pointerup', (e) => {
    const tap = touch;
    touch = null;
    if (
      !tap ||
      tap.id !== e.pointerId ||
      Math.hypot(tap.x - e.clientX, tap.y - e.clientY) > 12 ||
      switching ||
      button.disabled
    )
      return;
    lastTap = performance.now();
    button.click();
  });
  button.addEventListener(
    'click',
    (e) => {
      if (e.detail && performance.now() - lastTap < 360) e.stopImmediatePropagation();
    },
    true,
  );
}
tapAfterDrag($('next'));
tapAfterDrag($('back'));
$('next').onclick = () => {
  if (switching || state.exposing) return;
  if (state.step === 6 && intro.exposureDone) {
    dissolve(
      () => {
        state.exposed = true;
        intro = null;
        render();
      },
      { out: 900, fadeIn: 650 },
    );
    return;
  }
  if (state.step === 2 && !sky) {
    if (skyError) {
      getSky();
      gate();
    }
    return;
  }
  if (state.step === 2 && observatory.status && observatory.status !== 'ready') {
    observatory.retry();
    return;
  }
  if (state.step === 6 && intro.relay && intro.relay.index !== relayScenes.length - 1) {
    const story = intro.relay;
    const inRoom = story.index === ROOM;
    if (inRoom && story.light < 1) return;
    dissolve(() => {
      if (inRoom) {
        story.passed = true;
        story.offset = relayScenes[ROOM + 1][0];
      } else if (story.passed) story.skip = true;
      else story.offset = relayScenes[ROOM][0];
      story.start = null;
      story.index = -1;
      story.still = false;
      story.settled = false;
    });
    return;
  }
  if (state.step === 6 && !state.exposed) {
    state.exposing = true;
    gate();
    $('back').disabled = true;
    $('next').textContent = '正在跟踪曝光…';
    const start = performance.now(),
      skyLayer = $('threeHost').querySelector('.horizon');
    const animate = (now) => {
      const p = Math.max(0, Math.min(1, (now - start) / 6000));
      observatory.update({
        az: 12 + state.az + p * trackingSweep,
        alt: 68 - state.alt - 20 * p,
        tracking: p,
      });
      skyLayer.style.transform = 'translateX(' + ((p - 1) * 100) / 6 + '%)';
      $('exposureBar').style.width = p * 100 + '%';
      $('next').textContent = '跟踪曝光中 · ' + Math.round(p * 100) + '%';
      if (p < 1) requestAnimationFrame(animate);
      else {
        state.exposing = false;
        intro.exposureDone = true;
        $('back').disabled = false;
        $('next').textContent = '查看星光路径 →';
        gate();
      }
    };
    requestAnimationFrame(animate);
    return;
  }
  if (state.step === 12) {
    saveCard();
    return;
  }
  go(state.step + 1);
};
function restart() {
  dissolve(() => {
    Object.assign(state, {
      step: 0,
      zodiac: 0,
      open: 0,
      ...aimStart,
      aligned: false,
      exposed: false,
      exposing: false,
      zGuess: 0,
      feature: 0,
      fibers: [],
    });
    observatory.reset();
    render();
  });
}
const info = $('info'),
  pages = [...info.querySelectorAll(':scope > p:not(.kicker):not(.small)')];
const sections = [
  ['模型', ...pages.slice(0, 2), info.querySelector('.credit')],
  ['星图', pages[2]],
  ['观测', pages[3]],
  ['光谱', pages[4]],
];
const tabs = document.createElement('div');
tabs.className = 'mini-actions';
info.querySelector('h2').after(tabs);
function page(n) {
  sections.forEach(([name, ...items], j) => {
    for (const item of items) item.hidden = n !== j;
    tabs.children[j].classList.toggle('active', j === n);
  });
}
sections.forEach(([name], j) => {
  const b = document.createElement('button');
  b.className = 'mini-btn';
  b.textContent = name;
  b.onclick = () => page(j);
  tabs.append(b);
});
for (const id of ['about', 'sources'])
  $(id).onclick = () => {
    page(id === 'about' ? 0 : 3);
    info.showModal();
    pauseAdvance();
  };
$('closeInfo').onclick = () => $('info').close();
function resize() {
  if (canvas.hidden) return;
  const r = $('viewport').getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return;
  W = r.width - 2;
  H = r.height - 2;
  const d = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
    canvas.width = Math.round(W * d);
    canvas.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  if (intro) intro.painted = false;
}
if (window.ResizeObserver)
  new ResizeObserver(() => {
    resize();
    observatory.resize();
  }).observe($('viewport'));
else
  window.addEventListener('resize', () => {
    resize();
    observatory.resize();
  });
function background() {
  ctx.fillStyle = '#081322';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, W * 0.7);
  g.addColorStop(0, '#162b42');
  g.addColorStop(1, '#081322');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function drawCatalogue(mode = 'wide') {
  if (!sky) {
    label(skyError ? '星图加载中断，请重试。' : '正在载入星图…', 22, H / 2, '#9eb2c8', 12);
    return null;
  }
  return sky.draw(ctx, state.zodiac, W, H, mode);
}
// Walk actual catalogue edges, picking up branches at already visited stars.
function planTrace(layout) {
  const stars = new Map(),
    remaining = [],
    edges = [];
  for (const path of layout.lines) {
    let prev;
    for (const coord of path) {
      const key = coord.join(',');
      if (!stars.has(key)) stars.set(key, layout.xy(coord));
      const point = stars.get(key);
      if (prev && point) remaining.push([prev, point]);
      prev = point;
    }
  }
  let current = remaining[0]?.[0],
    length = 0;
  const reached = new Set([current]);
  while (remaining.length) {
    let i = remaining.findIndex((pair) => pair.includes(current));
    if (i < 0) i = remaining.findIndex((pair) => pair.some((v) => reached.has(v)));
    let [a, b] = remaining.splice(Math.max(i, 0), 1)[0];
    if (b === current || (!reached.has(a) && reached.has(b))) [a, b] = [b, a];
    const weight = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
    if (weight > 0) {
      edges.push({ a, b, start: length, weight });
      length += weight;
    }
    reached.add(a);
    reached.add(b);
    current = b;
  }
  return { layout, edges, length, stars };
}
// Two cached sky layers under the transparent WebGL model.
function horizon(night) {
  const layer = document.createElement('canvas');
  layer.className = 'horizon';
  layer.setAttribute('aria-hidden', 'true');
  layer.width = 960;
  layer.height = 960;
  const c = layer.getContext('2d'),
    g = c.createLinearGradient(0, 0, 0, 860);
  const palette = night
    ? ['#030919', '#0a1c38', '#1c395d', '#344969']
    : ['#2e416a', '#966886', '#ff9d70', '#ffdf9a'];
  [0, 0.38, 0.65, 1].forEach((stop, i) => g.addColorStop(stop, palette[i]));
  c.fillStyle = g;
  c.fillRect(0, 0, 960, 960);
  if (night) {
    const random = seeded(312);
    for (let i = 0; i < 440; i++) {
      const x = random() * 960,
        y = random() * 675,
        r = 0.45 + random() ** 5 * 2;
      c.globalAlpha = (0.4 + random() * 0.6) * (1 - y / 900);
      c.fillStyle = '#deefff';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  } else {
    const glow = c.createRadialGradient(112, 620, 0, 112, 620, 460);
    glow.addColorStop(0, '#fff6cb');
    glow.addColorStop(0.23, '#ffcc7b9a');
    glow.addColorStop(1, '#ff976000');
    c.fillStyle = glow;
    c.fillRect(0, 0, 960, 960);
  }
  const rand = seeded(786);
  const shades = night ? ['#192c47', '#102139', '#091728'] : ['#935d66', '#533e58', '#27263e'];
  shades.forEach((color, i) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 960);
    let drift = 0;
    for (let x = 0; x <= 964; x += 4) {
      drift = drift * 0.96 + (rand() - 0.5) * 12;
      c.lineTo(x, 637 + i * 68 + drift + Math.sin(x * 0.013 + i * 5) * 31 + Math.cos(x * 0.038 + i) * 9);
    }
    c.lineTo(960, 960);
    c.fill();
  });
  layer.style.opacity = night ? 0 : 1;
  return layer;
}
function nightfall(now) {
  const t = typeFrame(now) / intro.duration;
  const amount = t * t * (3 - 2 * t);
  intro.night.style.opacity = amount;
  observatory.twilight(amount);
  if (t === 1) {
    intro.done = true;
    bindGear();
    $('controls').inert = false;
    $('controls').classList.remove('waiting');
    if (!reduced)
      $('controls').animate(
        [
          { opacity: 0, transform: 'translateY(9px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 380 },
      );
  }
}
function typeFrame(now) {
  if (intro.start === null) {
    intro.start = now;
    intro.lastTyped = -1;
  }
  const elapsed = reduced ? intro.duration : Math.min(now - intro.start, intro.duration);
  let typed = false;
  for (const { glyph, delay } of intro.glyphs) {
    if (delay > elapsed) break;
    if (delay > intro.lastTyped && elapsed - delay < 115 && /\S/.test(glyph.textContent)) typed = true;
    if (glyph.style.opacity !== '1') glyph.style.opacity = Math.min(1, (elapsed - delay) / 80);
  }
  intro.lastTyped = elapsed;
  if (typed && !reduced) sound.key();
  return elapsed;
}
function drawConstellation(now) {
  const layout = drawCatalogue('stars');
  if (!layout) return;
  const elapsed = typeFrame(now);
  intro.done = elapsed >= intro.duration;
  if (intro.trace?.layout !== layout) intro.trace = planTrace(layout);
  const { edges, length, stars } = intro.trace;
  const distance = length * (elapsed / intro.duration);
  let tip;
  for (const { a, b, start, weight } of edges) {
    if (distance < start) break;
    const t = Math.min(1, (distance - start) / weight);
    tip = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    line(a, tip, '#83e6dcaf', 1.35);
    if (t < 1) break;
  }
  for (const q of stars.values())
    if (q) {
      dot(...q, 4, '#82eaff21');
      dot(...q, 1.45, '#ddfaff');
    }
  if (tip && elapsed < intro.duration) {
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#78ffeb';
    dot(...tip, 4.5, '#8fffea40');
    dot(...tip, 2, '#f3fffe');
    ctx.restore();
  }
  label(zodiac().name + ' / ' + zodiac().latin, 18, H - 24, '#83e6dc', 11);
}
function picker() {
  $('controls').innerHTML =
    '<div id="picker" tabindex="0" role="spinbutton" aria-label="星座" aria-valuemin="1" aria-valuemax="' +
    ZODIACS.length +
    '"></div>';
  const wheel = $('picker'),
    count = ZODIACS.length;
  const rows = Array.from({ length: 9 }, () => {
    const row = document.createElement('span');
    row.setAttribute('aria-hidden', 'true');
    wheel.append(row);
    return row;
  });
  let position = state.zodiac,
    frameId = 0,
    pointer = null,
    velocity = 0,
    start,
    last,
    time,
    goal = position,
    selected = position;
  const wrap = (i) => ((i % count) + count) % count;
  const pitch = () => wheel.clientHeight / 6;
  function settled() {
    if (state.zodiac === selected) return;
    selected = state.zodiac;
    sound.chime();
  }
  function paint(value) {
    if (!wheel.isConnected) return;
    const center = Math.round(value);
    const crossed = Math.abs(center - Math.round(position));
    if (crossed) sound.wheel(crossed);
    position = value;
    state.zodiac = wrap(center);
    wheel.setAttribute('aria-valuenow', state.zodiac + 1);
    wheel.setAttribute('aria-valuetext', zodiac().name);
    rows.forEach((row, i) => {
      const index = center + i - 4,
        d = index - value,
        angle = d * 0.43;
      const item = ZODIACS[wrap(index)];
      const name = item.name + ' ' + item.symbol + '\uFE0E';
      if (row.textContent !== name) row.textContent = name;
      row.style.transform =
        'translateY(' +
        ((Math.sin(angle) / 0.43) * 100 - 50) +
        '%) rotateX(' +
        -angle +
        'rad) scale(' +
        (1 - 0.054 * Math.abs(d)) +
        ')';
      row.style.opacity = Math.max(0, 1 - Math.abs(d) * 0.29);
      row.classList.toggle('selected', index === center);
    });
  }
  function settle(target) {
    clearAdvance();
    cancelAnimationFrame(frameId);
    goal = Math.round(target);
    const from = position,
      delta = goal - from,
      begin = performance.now(),
      duration = 160 + Math.min(490, Math.abs(delta) * 85);
    if (reduced || !delta) {
      paint(goal);
      settled();
      return;
    }
    function tick(now) {
      if (!wheel.isConnected || switching) return;
      const t = Math.min(1, Math.max(0, (now - begin) / duration));
      paint(from + delta * (1 - (1 - t) ** 3));
      if (t < 1) frameId = requestAnimationFrame(tick);
      else settled();
    }
    frameId = requestAnimationFrame(tick);
  }
  wheel.onpointerdown = (e) => {
    if (pointer !== null) return;
    clearAdvance();
    cancelAnimationFrame(frameId);
    pointer = e.pointerId;
    wheel.setPointerCapture(pointer);
    start = last = e.clientY;
    time = e.timeStamp;
    velocity = 0;
  };
  wheel.onpointermove = (e) => {
    if (e.pointerId !== pointer) return;
    const delta = (last - e.clientY) / pitch(),
      dt = Math.max(5, e.timeStamp - time);
    velocity = velocity * 0.32 + (0.68 * delta) / dt;
    last = e.clientY;
    time = e.timeStamp;
    paint(position + delta);
  };
  wheel.onpointerup = (e) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    if (Math.abs(e.clientY - start) < 5) {
      const y = (e.clientY - wheel.getBoundingClientRect().top) / pitch() - 3;
      settle(position + Math.asin(Math.max(-1, Math.min(1, y * 0.43))) / 0.43);
    } else
      settle(
        position + (e.timeStamp - time > 90 || reduced ? 0 : Math.max(-8, Math.min(8, velocity * 155))),
      );
  };
  wheel.onlostpointercapture = (e) => {
    if (pointer === e.pointerId) {
      pointer = null;
      settle(position);
    }
  };
  wheel.onkeydown = (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      settle(goal + (e.key === 'ArrowDown' ? 1 : -1));
    }
  };
  let pending = 0;
  wheel.onwheel = (e) => {
    e.preventDefault();
    pending += e.deltaY * (e.deltaMode ? 32 : 1);
    if (Math.abs(pending) >= 30) {
      settle(goal + Math.sign(pending));
      pending = 0;
    }
  };
  paint(position);
}
function aimControls() {
  const wheel = (axis, name) =>
    '<div class="dial"><div id="' +
    axis +
    '" role="slider" tabindex="0" aria-label="' +
    name +
    '偏移" aria-valuemin="-5" aria-valuemax="5"><svg viewBox="0 0 200 200">' +
    gearSvg() +
    '</svg></div><span>' +
    name +
    ' <b></b></span></div>';
  $('controls').innerHTML = wheel('az', '左右') + '<div id="mount"></div>' + wheel('alt', '上下');
  $('mount').append($('threeHost'));
  for (const axis of ['az', 'alt']) {
    const el = $(axis);
    let angle = null;
    const read = (e) => {
      const r = el.getBoundingClientRect();
      return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
    };
    function adjust(d, finish = false) {
      const val = Math.max(-5, Math.min(5, state[axis] + d));
      const next = finish && Math.abs(val) < 0.23 ? 0 : val;
      sound.gear(state[axis] * dialDegrees[axis], next * dialDegrees[axis]);
      state[axis] = next;
      updateAim();
    }
    el.onpointerdown = (e) => {
      intro.adjusting = true;
      clearAdvance();
      el.setPointerCapture(e.pointerId);
      angle = read(e);
    };
    el.onpointermove = (e) => {
      if (angle === null) return;
      const a = read(e),
        d = a - angle;
      angle = a;
      adjust((Math.atan2(Math.sin(d), Math.cos(d)) * 180) / (Math.PI * dialDegrees[axis]));
    };
    el.onlostpointercapture = () => {
      angle = null;
      intro.adjusting = false;
      adjust(0, true);
    };
    el.onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        adjust(['ArrowLeft', 'ArrowUp'].includes(e.key) ? -0.25 : 0.25, true);
      }
    };
  }
  updateAim();
}
function updateAim() {
  state.aligned = state.az === 0 && state.alt === 0;
  for (const id of ['az', 'alt']) {
    const el = $(id),
      value = state[id];
    el.firstChild.style.transform = 'rotate(' + value * dialDegrees[id] + 'deg)';
    el.setAttribute('aria-valuenow', value.toFixed(2));
    el.nextSibling.firstElementChild.textContent = value === 0 ? '✓' : value.toFixed(1) + '°';
  }
  observatory.update(aimPose());
  gate();
}
// Trace the edges of the 336 triangular modules.
const rows = [
  [2, 2.5],
  [2.5, 3],
  [5, 5.5],
  [5.5, 6],
  [6, 6.5],
  [6.5, 7],
  [7, 6.5],
  [6.5, 6],
];
const edge = [],
  tiles = [],
  hTri = Math.sqrt(0.75);
[
  ...rows,
  ...rows
    .slice()
    .reverse()
    .map(([a, b]) => [b, a]),
].forEach(([a, b], i) => {
  const y = (i - 8) * hTri,
    z = y + hTri;
  edge.push([a, y], [b, z]);
  for (const [w, u, v] of [
    [a, y, z],
    [b, z, y],
  ])
    for (let x = -w; x < w; x++)
      tiles.push([
        [x, u],
        [x + 1, u],
        [x + 0.5, v],
      ]);
});
const contour = edge.concat(
  edge
    .slice()
    .reverse()
    .map(([x, y]) => [-x, y]),
);
function polygon(c, ps, fill, stroke, width = 1) {
  c.beginPath();
  ps.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function drawField(l, x, y, color) {
  const r = MUST_RADIUS / Math.sqrt(48),
    xy = ([u, v]) => l.xy([x + u * r, y + v * r]);
  polygon(ctx, angularCircle(x, y).map(l.xy), null, color + '65', 1);
  polygon(ctx, contour.map(xy), color + '26', color, (2 / ctx.getTransform().a) * (canvas.width / W));
  const p = xy([0, 0]);
  for (let j of [-1, 1]) {
    line([p[0] + 3 * j, p[1]], [p[0] + 7 * j, p[1]], color);
    line([p[0], p[1] + 3 * j], [p[0], p[1] + 7 * j], color);
  }
}
function drawAim() {
  if (!sky) {
    drawCatalogue('aim');
    return;
  }
  const w = W + 80,
    h = H + 140;
  const z = (Math.min((W - 28) / 13.5, (H - 76) / 13.5) * 18) / Math.min(w - 48, h - 110);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 29, W, H - 58);
  ctx.clip();
  ctx.translate(W / 2, H / 2);
  ctx.scale(z, z);
  ctx.translate(-w / 2, -h / 2 - 5);
  const l = sky.draw(ctx, state.zodiac, w, h, 'aim');
  drawField(l, 0, 0, '#ffb574');
  drawField(l, state.az, state.alt, '#6bffec');
  ctx.restore();
  label(state.aligned ? '✓ 已重合' : '光纤覆盖区', 14, H - 14, '#83e6dc', 12);
  label(zodiac().name + ' · 目标天区', W - 115, H - 14, '#ffb574', 11);
}
// Angles in degrees for the seven positioners. Both endpoints stay 0.097
// from the pivot and clear the other six target and starting positions.
const fiberLayouts = [
  [104, 352, 141, 246, 84, 133, 174],
  [51, 131, 16, 341, 56, 127, 231],
  [109, 285, 204, 24, 258, 113, 16],
  [173, 270, 257, 147, 175, 245, 106],
  [16, 325, 40, 129, 209, 160, 58],
  [221, 164, 49, 128, 203, 311, 37],
  [28, 200, 270, 105, 192, 13, 267],
  [212, 338, 53, 306, 50, 311, 51],
  [299, 89, 196, 188, 275, 106, 43],
  [288, 289, 13, 199, 279, 278, 12],
];
const fiberTriples = [];
for (let a = 1; a <= 5; a++)
  for (let b = a + 1; b <= 6; b++) for (let c = b + 1; c <= 7; c++) fiberTriples.push([a, b, c]);
const fiberDecks = {};
function drawChoice(key, count) {
  const storageKey = 'must.fibers.v1.' + key;
  let deck = fiberDecks[key];
  if (!deck) {
    try {
      deck = JSON.parse(sessionStorage.getItem(storageKey));
    } catch {}
    if (
      !Array.isArray(deck) ||
      !deck.length ||
      new Set(deck).size !== deck.length ||
      !deck.every((i) => Number.isInteger(i) && i >= 0 && i < count)
    )
      deck = [];
  }
  // Retain the last draw at the end of each cycle to avoid a boundary repeat.
  const last = deck[0];
  if (deck.length <= 1) {
    deck = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    if (deck[0] === last) [deck[0], deck[1]] = [deck[1], deck[0]];
  } else deck.shift();
  fiberDecks[key] = deck;
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(deck));
  } catch {}
  return deck[0];
}
function focusFibers() {
  const layout = drawChoice('layout', fiberLayouts.length);
  const pending = fiberTriples[drawChoice('pending', fiberTriples.length)];
  const random = seeded(1729 + layout * 5381);
  const fieldAngle = (layout * Math.PI) / 5;
  state.fieldOffset = [Math.cos(fieldAngle) * 26, Math.sin(fieldAngle) * 26];
  return fiberLayouts[layout].map((degrees, i) => {
    const id = i + 1,
      theta = ((i - 1 - (i > 3 ? 1 : 0)) * Math.PI) / 3,
      dist = i === 3 ? 0 : 0.286;
    const bx = 0.5 + dist * Math.cos(theta),
      by = 0.5 + dist * Math.sin(theta);
    const angle = (degrees * Math.PI) / 180,
      dx = 0.097 * Math.cos(angle),
      dy = 0.097 * Math.sin(angle);
    const aligned = !pending.includes(id);
    return {
      id,
      bx,
      by,
      tx: bx + dx,
      ty: by + dy,
      x: bx + (aligned ? dx : -dx),
      y: by + (aligned ? dy : -dy),
      aligned,
      galaxy: galaxySprite(random),
    };
  });
}
function lens() {
  const r = Math.min(0.46 * W, (H - 34) * 0.34);
  return { x: W / 2, y: 30 + r, r };
}
function fiberXY(f, k = '') {
  const { x, y, r } = lens();
  return [x + (f[k + 'x'] - 0.5) * 2 * r, y + (f[k + 'y'] - 0.5) * 2 * r];
}
let plateCache;
function plate(x, y, r, progress) {
  const width = Math.min(W * 0.86, (H - y - r) * 2.9),
    cy = y + r + (H - y - r) * 0.48;
  const pr = ([u, v], depth = 0) => {
    const s = width / 16 / (1 - 0.021 * v);
    return [x + u * s, cy + (0.3 * v + depth) * s];
  };
  const key = [W, H, canvas.width].join();
  if (plateCache?.key !== key) {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(W * 2);
    layer.height = Math.ceil(H * 2);
    // Rasterize the dense static plate once without queuing thousands of GPU draws.
    const c = layer.getContext('2d', { willReadFrequently: true });
    c.scale(layer.width / W, layer.height / H);
    const ring = Array.from({ length: 160 }, (_, i) => [
      7.55 * Math.cos((i * Math.PI) / 80),
      7.55 * Math.sin((i * Math.PI) / 80),
    ]);
    const metal = c.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
    ['#203346', '#84a0b2', '#2f475d', '#14283f', '#62829b', '#132333'].forEach((v, i) =>
      metal.addColorStop(i / 5, v),
    );
    for (let i = 10; i >= 0; i--)
      polygon(
        c,
        ring.map((p) => pr(p, i * 0.05)),
        metal,
        i === 0 || i === 10 ? '#bad3df' : null,
        0.8,
      );
    polygon(
      c,
      ring.map(([u, v]) => pr([u * 0.965, v * 0.965])),
      '#101d30',
      '#afc3cb',
      0.7,
    );
    for (const tri of tiles) {
      polygon(
        c,
        tri.map((p) => pr(p)),
        tri[0][1] < tri[2][1] ? '#32556f' : '#527389',
        '#081929',
        0.65,
      );
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 10 - i; j++) {
          const a = (i + 0.33) / 10,
            b = (j + 0.33) / 10;
          const u = tri[0][0] + a * (tri[1][0] - tri[0][0]) + b * (tri[2][0] - tri[0][0]);
          const v = tri[0][1] + a * (tri[1][1] - tri[0][1]) + b * (tri[2][1] - tri[0][1]);
          const scale = width / 16 / (1 - 0.021 * v),
            px = x + u * scale,
            py = cy + 0.3 * v * scale;
          c.fillStyle = (i + j) % 3 ? '#c1e7ff99' : '#76fde1';
          c.fillRect(px, py, width / 340, 0.65);
        }
    }
    plateCache = { key, layer };
  }
  // Follow the narration from the whole focal plane to its central positioners.
  const ease = (start, end) => {
    const a = Math.max(0, Math.min(1, (progress - start) / (end - start)));
    return a * a * (3 - 2 * a);
  };
  const ring = ease(0.21, 0.38),
    move = ease(0.39, 0.88),
    lift = ease(0.38, 0.81),
    zoom = ease(0.5, 0.96);
  const sy = 1 + (1 - move) * (Math.min(2.15, (H - 48) / (0.46 * width)) - 1);
  const sx = 1 + (1 - move) * (Math.min((W * 0.94) / width, 1.45) - 1);
  const center = H * 0.5 + 5 + (cy - H * 0.5 - 5) * move;
  const rx = width * 0.075 * sx,
    ry = width * 0.033 * sy;
  ctx.save();
  ctx.translate(x, center);
  ctx.scale(sx, sy);
  ctx.translate(-x, -cy);
  ctx.drawImage(plateCache.layer, 0, 0, W, H);
  for (let i = 0; i < 7; i++) {
    const u = x + (i === 0 ? 0 : Math.cos((i * Math.PI) / 3) * width * 0.046),
      v = cy + (i === 0 ? 0 : Math.sin((i * Math.PI) / 3) * width * 0.016);
    line([u, v + 2], [u, v - 3], '#102b40', 4);
    line([u - 1, v + 1], [u - 1, v - 3], '#afcede', 1.6);
    dot(u, v - 3, 1.5, '#fff');
  }
  ctx.restore();
  if (ring > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, center, rx, ry, 0, -Math.PI / 2, Math.PI * (2 * ring - 0.5));
    ctx.strokeStyle = '#a7fff5';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#43fff3';
    ctx.stroke();
    ctx.restore();
  }
  if (lift <= 0) return false;
  const top = center + (y - center) * lift;
  const radius = rx + (r - rx) * zoom;
  const height = ry + (r - ry) * zoom;
  for (const j of [-1, 1])
    line([x + j * rx, center], [x + j * radius * 0.8, top + height * 0.6], '#91f6ec', 1);
  ctx.save();
  ctx.globalAlpha = ease(0.42, 0.49);
  ctx.translate(x, top);
  ctx.scale(radius / r, height / r);
  ctx.translate(-x, -y);
  return true;
}
// Render each simulated galaxy once. Its light profile stays fixed during dragging.
function galaxySprite(random) {
  const layer = document.createElement('canvas');
  layer.width = layer.height = 96;
  const c = layer.getContext('2d', { willReadFrequently: true });
  c.translate(48, 48);
  c.scale(2, 2);
  c.rotate(random() * Math.PI);
  const tilt = 0.38 + random() * 0.5,
    turn = random() < 0.5 ? -1 : 1;
  const disc = random() < 0.55 ? '#88c5ff' : '#ffd6a5';
  function haze(radius, tint, alpha) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, radius);
    g.addColorStop(0, tint);
    g.addColorStop(0.38, tint + '87');
    g.addColorStop(1, tint + '00');
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.fillRect(-radius, -radius, radius * 2, radius * 2);
  }
  c.save();
  c.scale(1, tilt);
  haze(21, disc, 0.93);
  const winding = 3.6 + random() * 2.5;
  for (let i = 0; i < 380; i++) {
    const t = random(),
      a = turn * winding * t + (i % 2) * Math.PI + (random() - 0.5) * 0.56;
    const rad = 2 + 14 * t + random() * 2;
    c.fillStyle = i % 5 ? '#c3deff' : '#fff3cf';
    c.globalAlpha = 0.06 + 0.29 * (1 - t);
    c.beginPath();
    c.arc(rad * Math.cos(a), rad * Math.sin(a), 0.25 + random() * 0.9, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  c.scale(1, 0.72);
  haze(8, '#ffd19a', 0.98);
  haze(4, '#ffffff', 1);
  return layer;
}
function drawFibers() {
  const { x, y, r } = lens();
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.rect(0, 30, W, H - 30);
  ctx.clip();
  const [ox, oy] = state.fieldOffset;
  ctx.translate(-65 + ox, -92 + oy);
  if (sky) sky.draw(ctx, state.zodiac, W + 130, H + 190, 'aim', true);
  ctx.restore();
  const progress = intro.done ? 1 : intro.progress;
  if (!plate(x, y, r, progress)) return;
  ctx.save();
  dot(x, y, r, '#081427');
  ctx.clip();
  ctx.translate(-65 + ox, y - H / 2 - 95 + oy);
  if (sky) sky.draw(ctx, state.zodiac, W + 130, H + 190, 'aim', true);
  ctx.restore();
  outline(x, y, r, '#88dfde');
  outline(x, y, r - 4, '#38738a');
  for (const f of state.fibers) {
    const p = fiberXY(f),
      b = fiberXY(f, 'b'),
      t = fiberXY(f, 't'),
      e = fiberXY(armElbow(f));
    const col = f.aligned ? '#83e6dc' : '#ffac59';
    if (!f.aligned) line(p, t, '#ffe3b883', 1, [2, 4]);
    const size = Math.min(47, r * 0.41) * (f.aligned ? 0.86 : 1);
    ctx.drawImage(f.galaxy, t[0] - size / 2, t[1] - size / 2, size, size);
    if (!f.aligned) outline(...t, 10, '#ffffffde');
    for (const [a, z] of [
      [b, e],
      [e, p],
    ]) {
      line(a, z, '#051022', 6);
      line(a, z, f.aligned ? '#517288' : col, 3);
      line(a, z, '#ffffff70', 1);
    }
    dot(...b, 5, '#233e58');
    outline(...b, 5, '#86a4b8');
    dot(...e, 3, '#d0e5f3');
    dot(...p, f.aligned ? 3 : 6, col);
    if (!f.aligned) outline(...p, 10, f.id === selectedFiber ? '#fff' : '#ffae5a80');
  }
  ctx.restore();
}

// Model a rectified, bias-subtracted detector strip. Sum the same pixels
// used for display, before applying the display stretch or subtracting sky.
function detectorStrips() {
  const rows = 19,
    random = seeded(4113);
  return strips.map((samples, fiber) => {
    const width = samples.length,
      layer = document.createElement('canvas');
    layer.width = width;
    layer.height = rows;
    const c = layer.getContext('2d'),
      image = c.createImageData(width, rows);
    const pixels = new Float64Array(rows * width);
    const profile = Array.from({ length: rows }, (_, i) => Math.exp(-0.5 * ((i - 9) / 3.5) ** 2));
    const sum = profile.reduce((a, b) => a + b);
    const spectrum = samples.map(({ counts }, x) => {
      const signal = counts - 80;
      let total = 0;
      // Redistribute the simulated counts across the spatial profile.
      const weights = profile.map((w) => w * (0.92 + 0.16 * random()));
      const normalization = weights.reduce((a, b) => a + b);
      for (let y = 0; y < rows; y++) {
        const i = y * width + x;
        pixels[i] = (signal * weights[y]) / normalization;
        total += pixels[i];
        const brightness = Math.pow(Math.min(1, (pixels[i] * sum) / 1550), 0.83);
        image.data.set([8 + 237 * brightness, 17 + 231 * brightness, 29 + 225 * brightness, 255], 4 * i);
      }
      return total / 1000;
    });
    c.putImageData(image, 0, 0);
    return { layer, spectrum };
  });
}
function drawRaw() {
  const layers = intro.detector,
    selected = layers[3],
    elapsed = intro.progress * intro.duration;
  const ease = (a, b) => {
    const t = progressAt(elapsed, a, b);
    return t * t * (3 - 2 * t);
  };
  const [markAt, zoomAt, scanAt] = intro.cues;
  const mark = ease(markAt, zoomAt - 150),
    zoom = ease(zoomAt, scanAt - 120);
  const scan = intro.scan;
  const x0 = 32,
    w0 = W - 64,
    top = 53,
    row = (H - 96) / layers.length;
  const x = x0 - 14 * zoom,
    w = W - 2 * x,
    y0 = top + 3.5 * row;
  const height0 = row * 0.66,
    height1 = Math.min(114, (H - 80) * 0.29);
  const center = y0 + (top + height1 / 2 - y0) * zoom;
  const bandH = height0 + (height1 - height0) * zoom,
    base = center + bandH / 2;
  const axisY = H - 36,
    plotTop = top + height1 + Math.min(74, H * 0.14);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (zoom < 1) {
    ctx.save();
    ctx.globalAlpha = (1 - zoom) * (1 - 0.68 * mark);
    layers.forEach(({ layer }, i) => {
      if (i === 3) return;
      const cy = top + (i + 0.5) * row;
      ctx.drawImage(layer, x0, cy - height0 / 2, w0, height0);
    });
    textAt('波长增加方向 →', W / 2, H - 18, '#adc4d7', 11);
    ctx.restore();
  }
  ctx.drawImage(selected.layer, x, center - bandH / 2, w, bandH);
  if (mark > 0) {
    ctx.save();
    const pad = 4,
      bw = w + 2 * pad,
      bh = bandH + 2 * pad;
    ctx.beginPath();
    ctx.roundRect(x - pad, center - bh / 2, bw, bh, 6);
    ctx.strokeStyle = teal;
    ctx.lineWidth = 1.65;
    ctx.shadowColor = '#5afdeb';
    ctx.shadowBlur = 5;
    ctx.setLineDash([mark * 2 * (bw + bh), 2 * (bw + bh)]);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = mark;
    label('第 4 根光纤', x, center - bandH / 2 - 10, teal, 11);
    ctx.globalAlpha = 1;
  }
  if (zoom > 0) {
    ctx.save();
    ctx.globalAlpha = zoom;
    label('一维光谱', x, plotTop - 15, teal, 13);
    label('相对信号 ↑', W - x - 64, plotTop - 15, '#b6cadc', 10);
    for (let i = 0; i <= 4; i++) {
      const yy = plotTop + (i * (axisY - plotTop)) / 4;
      line([x, yy], [x + w, yy], '#a4c8df26');
      line([x + (i * w) / 4, plotTop], [x + (i * w) / 4, axisY], '#a4c8df16');
    }
    line([x, plotTop], [x, axisY], '#68839b');
    line([x, axisY], [x + w, axisY], '#68839b');
    textAt('波长增加方向 →', W / 2, H - 14, '#adc4d7', 11);
    ctx.restore();
  }
  if (zoom === 1) {
    if (!intro.scanReady) {
      intro.scanReady = true;
      $('scanTip').textContent = '拖动橙色竖线，向右扫过光谱';
    }
    intro.band = { x, w, top, base };
    const values = selected.spectrum,
      k = Math.floor(scan * (values.length - 1));
    const point = (i) => [
      x + (i * w) / (values.length - 1),
      axisY - (values[i] / 1.7) * (axisY - plotTop),
    ];
    ctx.beginPath();
    ctx.moveTo(...point(0));
    for (let i = 1; i <= k; i++) ctx.lineTo(...point(i));
    ctx.strokeStyle = teal;
    ctx.lineWidth = 1.55;
    ctx.lineJoin = 'round';
    ctx.stroke();
    if (scan < 1) {
      const [cx, cy] = point(k),
        orange = '#ff9d35';
      ctx.fillStyle = '#ff992c40';
      ctx.fillRect(cx - 4, top, 8, bandH);
      line([cx, top - 4], [cx, base + 4], orange, 3);
      if (k > 0) {
        line([cx, base + 4], [cx, cy], amber, 1, [3, 4]);
        dot(cx, cy, 7, '#ffcc8240');
        dot(cx, cy, 3.3, amber);
      }
      dot(cx, center, 14, '#142238');
      outline(cx, center, 14, orange);
      for (const dx of [-4, 1]) {
        line([cx + dx, center - 5], [cx + dx + 4, center], orange, 2);
        line([cx + dx + 4, center], [cx + dx, center + 5], orange, 2);
      }
    }
  }
  ctx.restore();
}

// The displayed and processed samples share one wavelength grid.
function drawReduction() {
  const skyPage = state.step === 8,
    p = intro.progress || 0;
  const { raw, sky } = intro.samples,
    before = skyPage ? raw : cleaned,
    after = skyPage ? cleaned : processed;
  const left = 20,
    right = W - 20,
    w = right - left,
    top = 76;
  const bottom = skyPage ? H - 44 : Math.round(H * 0.53);
  const scan = progressAt(p, intro.scanStart, 0.985);
  const x = (i) => left + (w * i) / (before.length - 1),
    y = (v) => bottom - ((bottom - top) * v) / 1.78;
  const at = Math.floor(scan * (before.length - 1));
  function curve(values, color, weight, a = 0, b = values.length - 1) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.lineJoin = 'round';
    for (let i = a; i <= b; i++) {
      if (i === a) ctx.moveTo(x(i), y(values[i]));
      else ctx.lineTo(x(i), y(values[i]));
    }
    ctx.stroke();
  }
  function key(x0, text, color) {
    line([x0, 46], [x0 + 12, 46], color, 2.5);
    label(text, x0 + 16, 50, color, 11);
  }
  key(left, skyPage ? '观测信号' : '平滑前', '#bdcde3');
  if (skyPage) key(W * 0.38, '天光背景', amber);
  key(right - (skyPage ? 66 : 54), skyPage ? '扣除后' : '平滑后', teal);
  label('相对信号 ↑', left, top - 7, '#9db2c5', 10);
  for (let i = 0; i <= 4; i++) {
    const xx = left + (w * i) / 4,
      yy = top + ((bottom - top) * i) / 4;
    line([xx, top], [xx, bottom], '#b5d2e513');
    line([left, yy], [right, yy], '#b5d2e513');
  }
  line([left, top], [left, bottom], '#7b94ab');
  line([left, bottom], [right, bottom], '#7b94ab');
  textAt('波长增加方向 →', W / 2, bottom + 20, '#b4cada', 11);
  if (skyPage) {
    const oxygen = Math.round(((557.9 - 390) / 230) * 599);
    const appear = progressAt(p, 0.28, 0.46);
    ctx.save();
    ctx.globalAlpha = appear;
    const xx = x(oxygen),
      yy = y(sky[oxygen]);
    ctx.fillStyle = '#ffb56512';
    ctx.fillRect(xx - 5, top, 10, bottom - top);
    curve(sky, amber, 1.7);
    dot(xx, yy, 3, amber);
    line([xx, yy - 4], [xx - 13, yy - 21], amber);
    label('氧原子气辉线', xx - 82, yy - 24, amber, 11);
    ctx.restore();
  }
  curve(before, '#93a7c263', 1.15);
  if (at < before.length - 1) curve(before, '#c6d4e7', 1.25, at);
  if (at > 0) curve(after, teal, 1.75, 0, at);
  if (scan > 0 && scan < 1) {
    const xx = x(at),
      from = y(before[at]),
      to = y(after[at]);
    line([xx, top], [xx, bottom], '#a5e8e666', 1, [3, 4]);
    dot(xx, from, 3, '#dceaff');
    if (skyPage) {
      line([xx, from + 4], [xx, to - 3], amber, 1.7);
      polygon(
        ctx,
        [
          [xx - 4, to - 8],
          [xx + 4, to - 8],
          [xx, to - 2],
        ],
        amber,
      );
      dot(xx, y(sky[at]), 3.5, amber);
    }
    dot(xx, to, 3, teal);
  }
  if (!skyPage) drawWindow(bottom + 34, H - 12, p);
}
function drawWindow(top, bottom, p) {
  const height = bottom - top,
    lo = 18,
    hi = W - 18;
  housing(lo, top, hi - lo, height, '#0b1a2b', '#29465d', 10);
  const midY = top + height * 0.53;
  textAt('局部放大  ·  三点加权平均', W / 2, top + 17, pale, 11);
  const first = 248,
    last = first + 18;
  const step = (hi - lo - 30) / (last - first);
  const x = (i) => lo + 15 + step * (i - first);
  const samples = cleaned.slice(first, last + 1);
  const min = Math.min(...samples),
    max = Math.max(...samples);
  const y = (v) => midY - (Math.max(14, height - 54) * (v - (max + min) / 2)) / (max - min);
  const progress = progressAt(p, 0.18, 0.94);
  const end = first + 1 + Math.floor(progress * (last - first - 2));
  const cx = x(end);
  ctx.fillStyle = '#ffcb841a';
  ctx.fillRect(cx - step * 1.5, top + 23, step * 3, height - 48);
  for (let i = first; i <= last; i++) {
    if (i > first) line([x(i - 1), y(cleaned[i - 1])], [x(i), y(cleaned[i])], '#879fb7', 1.2);
    dot(
      x(i),
      y(cleaned[i]),
      Math.abs(i - end) <= 1 ? 3 : 1.9,
      Math.abs(i - end) <= 1 ? amber : '#aec5d9',
    );
  }
  for (let i = first + 1; i <= end; i++) {
    line([x(i - 1), y(processed[i - 1])], [x(i), y(processed[i])], teal, 2);
  }
  dot(cx, y(processed[end]), 4, teal);
  for (let i = -1; i <= 1; i++) textAt(i ? '¼' : '½', x(end + i), bottom - 9, amber, 12);
}

function plotDimensions() {
  const read = state.step === 10;
  if (read && H < 220) return { left: 16, right: W - 16, top: 73, bottom: H - 68 };
  if (!read && H < 155) return { left: 16, right: W - 16, top: 60, bottom: H - 17 };
  return {
    left: 16,
    right: W - 16,
    top: read ? 100 : H < 205 ? 73 : 90,
    bottom: H - (read ? Math.min(103, 52 + H * 0.13) : H < 205 ? 21 : 35),
  };
}
function plotX(nm) {
  const p = plotDimensions();
  return p.left + ((nm - 390) / 230) * (p.right - p.left);
}
function plotY(v) {
  const p = plotDimensions();
  return p.bottom - ((v - 0.25) / 1.25) * (p.bottom - p.top);
}
function trace(values, color, width = 1) {
  ctx.beginPath();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  values.forEach((v, i) => {
    const x = plotX(data[i].wavelength),
      y = plotY(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}
function drawSpectrum() {
  const read = state.step === 10,
    p = plotDimensions();
  for (const tick of [400, 450, 500, 550, 600]) {
    const x = plotX(tick);
    line([x, p.top], [x, p.bottom], '#ffffff10');
  }
  for (const v of [0.4, 0.7, 1, 1.3]) line([p.left, plotY(v)], [p.right, plotY(v)], '#ffffff0d');
  if (read) {
    if (H >= 220) label('相对强度', 15, p.top - 6, '#abc4d8', 10);
  } else {
    textAt('实线 · 模拟观测', W * 0.27, H < 205 ? 13 : 17, pale, 11);
    textAt('虚线 · 谱线模板', W * 0.73, H < 205 ? 13 : 17, teal, 11);
    if (H >= 205) textAt('观测波长 / nm', W / 2, H - 10, '#abc4d8', 11);
  }
  trace(processed, '#d2e4e8', 1.45);
  FEATURES.forEach((f, i) => {
    const nm = f.rest * (1 + red),
      x = plotX(nm),
      y = plotY(processed[Math.round(((nm - 390) / 230) * (processed.length - 1))]);
    if (f.amp > 0) {
      const column = FEATURES.slice(0, i).filter((v) => v.amp > 0).length + 1;
      const from = 8 + ((W - 16) * (column + 0.5)) / 4;
      const start = read ? (H < 220 ? 55 : 76) : H < 155 ? 53 : H < 205 ? 64 : 76;
      ctx.beginPath();
      ctx.moveTo(from, start);
      ctx.bezierCurveTo(from, start + 6, x, start + 6, x, Math.min(y - 2, p.top + 1));
      ctx.lineTo(x, y - 2);
      ctx.strokeStyle = read && state.feature === i ? amber : '#ffcf8a99';
      ctx.lineWidth = read && state.feature === i ? 1.6 : 1;
      ctx.stroke();
    }
    if (read) {
      const active = i === state.feature,
        color = active ? amber : teal;
      const end = 4 + ((W - 8) * (i + 0.5)) / FEATURES.length;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, p.bottom);
      ctx.moveTo(x, p.bottom + 17);
      ctx.bezierCurveTo(x, p.bottom + 22, end, H - 52, end, H - 46);
      ctx.strokeStyle = active ? color : '#83e6dc99';
      ctx.lineWidth = active ? 1.7 : 1;
      ctx.stroke();
      dot(x, y, active ? 3 : 2, color);
    } else {
      const template = plotX(f.rest * (1 + state.zGuess));
      line([template, p.top + 3], [template, p.bottom], teal, 1.4, [4, 4]);
      dot(x, y, 2.5, amber);
    }
  });
  for (const tick of [400, 450, 500, 550, 600])
    textAt(String(tick), plotX(tick), p.bottom + 12, '#aac0d4', 10);
}
function gearSvg() {
  const points = [];
  for (let i = 0; i < 128; i++) {
    const a = (i / 128) * Math.PI * 2,
      r = i % 4 === 0 || i % 4 === 3 ? 91 : 83;
    points.push((100 + Math.cos(a) * r).toFixed(2) + ',' + (100 + Math.sin(a) * r).toFixed(2));
  }
  return (
    '<polygon points="' +
    points.join(' ') +
    '" fill="#254557" stroke="#83e6dc" stroke-width="1.5"/><circle cx="100" cy="100" r="67" fill="#0c1928" stroke="#68899b" stroke-width="3"/>' +
    Array.from(
      { length: 6 },
      (_, i) =>
        '<path d="M 100 100 L ' +
        (100 + Math.cos((i * Math.PI) / 3) * 65) +
        ' ' +
        (100 + Math.sin((i * Math.PI) / 3) * 65) +
        '" stroke="#7a98a4" stroke-width="7"/>',
    ).join('') +
    '<circle cx="100" cy="100" r="33" fill="#101e2f" stroke="#83e6dc" stroke-width="2"/><circle cx="100" cy="31" r="7" fill="#f0b98b"/>'
  );
}
function changeGear(delta) {
  if (state.open === 1 || switching) return;
  const previous = state.open;
  state.open = Math.max(0, Math.min(1, state.open + delta / (Math.PI * 8)));
  sound.gear(previous * 1440, state.open * 1440, true);
  $('modeTag').textContent = state.open > 0 ? '展示灯光 · 非观测状态' : '';
  $('gearRotor').style.transform = 'rotate(' + state.open * 1440 + 'deg)';
  $('openingValue').textContent = Math.round(state.open * 100) + '%';
  $('openingBar').style.width = state.open * 100 + '%';
  $('gear').setAttribute('aria-valuenow', Math.round(state.open * 100));
  observatory.update({ open: state.open });
  if (state.open === 1) {
    document.body.dataset.opened = '';
    $('controls').inert = true;
    $('modeTag').textContent = '展示灯光 · 观测时关闭';
    gate();
  }
}
function bindGear() {
  const gear = $('gear');
  let angle = null;
  const getAngle = (e) => {
    const r = gear.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };
  gear.onpointerdown = (e) => {
    angle = getAngle(e);
    gear.setPointerCapture(e.pointerId);
  };
  gear.onpointermove = (e) => {
    if (angle === null) return;
    const a = getAngle(e);
    let d = a - angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    changeGear(d);
    angle = a;
  };
  const end = () => (angle = null);
  gear.onpointerup = end;
  gear.onpointercancel = end;
  gear.onlostpointercapture = end;
  gear.onkeydown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      changeGear(Math.PI / 2);
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      changeGear(-Math.PI / 2);
    }
  };
}
function normPointer(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) / r.width,
    y: (e.clientY - r.top) / r.height,
    px: ((e.clientX - r.left) / r.width) * W,
    py: ((e.clientY - r.top) / r.height) * H,
  };
}
canvas.addEventListener('pointerdown', (e) => {
  const p = normPointer(e);
  if (state.step === 5 && intro.done) {
    const available = state.fibers.filter((f) => !f.aligned);
    if (selectedFiber !== null) {
      const f = available.find((v) => v.id === selectedFiber);
      if (f && Math.hypot(p.px - fiberXY(f, 't')[0], p.py - fiberXY(f, 't')[1]) < 24) {
        f.x = f.tx;
        f.y = f.ty;
        f.aligned = true;
        selectedFiber = null;
        gate();
        return;
      }
    }
    const f = available.reduce((best, v) => {
      const q = fiberXY(v);
      const d = Math.hypot(q[0] - p.px, q[1] - p.py);
      return d < 24 && (!best || d < best.d) ? { f: v, d } : best;
    }, null);
    if (f) {
      selectedFiber = f.f.id;
      drag = f.f;
      canvas.setPointerCapture(e.pointerId);
    }
  }
  if (state.step === 10) {
    let nearest = 0,
      d = Infinity;
    FEATURES.forEach((f, i) => {
      const delta = Math.abs(plotX(f.rest * (1 + red)) - p.px);
      if (delta < d) {
        d = delta;
        nearest = i;
      }
    });
    if (d < 30) selectFeature(nearest);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const p = normPointer(e);
  const f = drag;
  const l = lens();
  let x = 0.5 + (p.px - l.x) / (2 * l.r),
    y = 0.5 + (p.py - l.y) / (2 * l.r),
    dx = x - f.bx,
    dy = y - f.by,
    d = Math.hypot(dx, dy);
  if (d > 0.114) {
    x = f.bx + (dx / d) * 0.114;
    y = f.by + (dy / d) * 0.114;
  }
  f.x = x;
  f.y = y;
});
function release() {
  if (drag) {
    const f = drag;
    if (Math.hypot(f.x - f.tx, f.y - f.ty) * 2 * lens().r < Math.min(15, lens().r * 0.2)) {
      f.x = f.tx;
      f.y = f.ty;
      f.aligned = true;
      selectedFiber = null;
    }
    gate();
  }
  drag = null;
}
canvas.addEventListener('pointerup', (e) => {
  release();
});
for (const name of ['pointercancel', 'lostpointercapture']) canvas.addEventListener(name, release);
let guideDrag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (switching || guideDrag || !e.isPrimary || e.button !== 0) return;
  const { px, py } = normPointer(e);
  const story = intro.relay;
  if (state.step === 6 && story?.index === ROOM && story.light < 1) {
    const { ox, oy, scale } = benchLayout(),
      p = cablePoint(story.light);
    if (Math.hypot(px - ox - scale * p.x, py - oy - scale * p.y) > 34) return;
    guideDrag = { room: true, offset: py - oy - scale * p.y, id: e.pointerId };
  } else if (state.step === 7 && intro.band && intro.scan < 1) {
    const { x, w, top, base } = intro.band,
      cx = x + w * intro.scan;
    if (py < top - 22 || py > base + 22 || Math.abs(px - cx) > 32) return;
    guideDrag = { room: false, offset: px - cx, id: e.pointerId };
  } else return;
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();
});
function moveGuide(e) {
  if (guideDrag?.id !== e.pointerId || switching) return;
  const { px, py } = normPointer(e),
    { room, offset } = guideDrag;
  intro.painted = false;
  if (room) {
    const story = intro.relay,
      { oy, scale } = benchLayout();
    const y = py - offset,
      finish = oy + cableEnd * scale;
    story.light =
      Math.max(y, py) >= finish - 8 ? 1 : progressAt(y, oy + cableStart * scale, finish);
    if (story.light === 1) {
      guideDrag = null;
      $('roomTip').textContent = '光已到达光谱仪室';
      $('next').disabled = false;
    }
  } else {
    const { x, w } = intro.band;
    intro.scan = Math.max(px, px - offset) >= x + w - 7 ? 1 : progressAt(px - offset, x, x + w);
    if (intro.scan === 1) {
      guideDrag = null;
      data = data.map((sample, i) => ({ ...sample, calibrated: intro.detector[3].spectrum[i] }));
      cleaned = subtractSky(data);
      processed = smooth(cleaned);
      $('scanTip').textContent = '已提取一维光谱';
      gate();
    }
  }
}
canvas.addEventListener('pointermove', moveGuide);
canvas.addEventListener('pointerup', moveGuide);
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(event, (e) => {
    if (guideDrag?.id === e.pointerId) guideDrag = null;
  });
}
let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || now - lastFrame < (state.step === 12 ? 40 : 32)) return;
  lastFrame = now;
  if (state.step === 3 && !intro.done) nightfall(now);
  if (!intro.relay && state.step !== 2 && state.step !== 3 && !intro.done) {
    intro.progress = typeFrame(now) / intro.duration;
    intro.done = intro.progress >= 1;
    if ((state.step === 8 || state.step === 9) && intro.done) gate();
    if (state.step === 7 && intro.done) gate();
    if (state.step === 5 && intro.done) {
      $('viewLabel').textContent = '焦面局部 / 机械臂示意';
      gate();
      if (!reduced)
        for (const el of [$('next')]) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
    }
  }
  observatory.tick();
  updateAdvance();
  if (canvas.hidden) return;
  const s = state.step;
  if (s === 12) {
    if (!reduced || !intro.painted || !intro.volume.timeShown) {
      drawUniverse(now);
      intro.painted = true;
    }
    return;
  }
  // Once an illustration settles, redraw only on input or resize.
  if (intro.done && intro.painted && ![5, 6].includes(s)) return;
  if (s === 5 && intro.done && intro.painted && !drag) return;
  if (s === 6 && intro.painted && intro.relay?.still) return;
  background();
  if (s === 2) drawConstellation(now);
  if (s === 4) drawAim();
  if (s === 5) drawFibers();
  if (s === 6) lightStory(now);
  if (s === 7) drawRaw();
  if (s === 8 || s === 9) drawReduction();
  if (s === 10 || s === 11) drawSpectrum();
  intro.painted = intro.done || !!intro.relay?.still;
}
// A simulated volume in units of 100 million light years, centred on the target.
// Local axes are transverse east, north, and distance along the sightline.
function universe() {
  const random = seeded(694 + state.zodiac),
    tau = 2 * Math.PI;
  const noise = () => random() + random() + random() - 1.5;
  const [distance, time] = cosmology(red);
  const nodes = [[0, 0, 0]],
    points = [];
  for (let i = 0; i < 98; i++)
    nodes.push([(random() - 0.5) * 69, (random() - 0.5) * 65, (random() - 0.5) * 29]);
  for (const a of nodes) {
    const near = nodes
      .map((b, j) => [j, Math.hypot(...b.map((n, k) => n - a[k]))])
      .sort((u, v) => u[1] - v[1]);
    for (const [j, len] of near.slice(1, 5)) {
      const b = nodes[j];
      if (b[0] < a[0] || len > 21) continue;
      const bend = a.map(() => noise() * len * 0.24);
      for (let n = 0; n < 93; n++) {
        const t = random(),
          r = 0.46 + random() ** 4 * 2;
        points.push([
          ...a.map((x, k) => x + (b[k] - x) * t + bend[k] * Math.sin(Math.PI * t) + noise() * r),
          random(),
        ]);
      }
    }
    for (let i = 0; i < 52; i++) {
      const r = 0.28 + random() ** 2 * 3;
      points.push([...a.map((x) => x + noise() * r), random()]);
    }
  }
  const galaxy = document.createElement('canvas');
  galaxy.width = galaxy.height = 768;
  const c = galaxy.getContext('2d');
  c.scale(0.64, 0.64);
  c.translate(600, 600);
  c.rotate(-0.48);
  c.scale(1, 0.55);
  c.globalCompositeOperation = 'lighter';
  const cloud = (x, y, r, col) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  cloud(0, 0, 550, '#5248ad95');
  for (let i = 0; i < 34000; i++) {
    const r = 15 + random() ** 1.35 * 475,
      a = 3.7 * Math.log(1 + r / 105) + ((i % 3) * tau) / 3 + noise() * (0.28 + random() ** 4 * 2);
    const x = r * Math.cos(a),
      y = r * Math.sin(a),
      k = 1 - r / 545;
    c.globalAlpha = k;
    if (i % 16 === 0) cloud(x, y, 23 + random() * 54, i % 7 === 0 ? '#e84f961e' : '#388cff0e');
    const size = random() ** 6 * 3 + 0.7;
    c.fillStyle = r < 120 ? '#ffb16e88' : i % 5 === 0 ? '#ffc7e4ac' : '#83ceffcf';
    c.fillRect(x, y, size, size);
  }
  c.globalAlpha = 1;
  cloud(0, 0, 230, '#ff8336ec');
  cloud(0, 0, 108, '#ffdc91');
  cloud(0, 0, 55, '#fffbe4');
  const glow = document.createElement('canvas');
  glow.width = glow.height = 32;
  halo(glow.getContext('2d'), 16, 16, 16, '#50baff94');
  return {
    points,
    glow,
    galaxy,
    distance,
    time,
    stars: Array.from({ length: 650 }, () => [random(), random(), random()]),
  };
}
function halo(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
const modelVisibleAt = 14.5;
function drawUniverse(now) {
  const t = reduced ? 20 : (now - intro.start) / 1000;
  const u = intro.volume,
    layer = $('outro');
  if (t < modelVisibleAt) {
    paintScene(ctx, W, H, u, t);
    return;
  }
  const smoothAt = (a, b) => {
    const v = progressAt(t, a, b);
    return v * v * (3 - 2 * v);
  };
  const move = smoothAt(modelVisibleAt, modelVisibleAt + 2.7),
    fade = smoothAt(modelVisibleAt, modelVisibleAt + 1);
  const area = stageMain.getBoundingClientRect(),
    view = $('viewport').getBoundingClientRect();
  const controls = $('controls').getBoundingClientRect();
  const wide = controls.left > view.right - 2;
  const bottom =
    (wide ? document.querySelector('.actions').getBoundingClientRect().top : controls.top) -
    area.top -
    6;
  const scale = Math.min(area.width / 1080, bottom / 1920);
  const textScale = wide ? Math.min(controls.width / 1080, (controls.top - area.top - 4) / 920) : scale;
  if (textScale > 0 && u.textScale !== textScale) {
    u.textScale = textScale;
    u.overlay = recordImage(u, true);
  }
  const w = 1080 * scale,
    h = 1920 * scale,
    top = (bottom - h) / 2;
  const leftW = Math.min(view.width, (bottom * 1080) / 1130);
  const lerp = (a, b) => a + (b - a) * move;
  const x = lerp(view.left - area.left + 1, wide ? (view.width - leftW) / 2 : (area.width - w) / 2);
  const y = lerp(view.top - area.top + 1, wide ? (bottom - (leftW * 1130) / 1080) / 2 : top);
  const width = lerp(W, wide ? leftW : w),
    height = lerp(H, wide ? (leftW * 1130) / 1080 : 1130 * scale);
  const d = Math.min(devicePixelRatio, 2);
  if (layer.width !== Math.round(area.width * d) || layer.height !== Math.round(bottom * d)) {
    layer.width = Math.round(area.width * d);
    layer.height = Math.round(bottom * d);
    layer.style.height = bottom + 'px';
  }
  layer.hidden = false;
  stageMain.style.setProperty('--fade', 1 - fade);
  const c = layer.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, area.width, bottom);
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.roundRect(0, 0, width, height, 16 * (1 - move));
  c.clip();
  paintScene(c, width, height, u, t);
  c.restore();
  const copy = smoothAt(modelVisibleAt + 1.85, modelVisibleAt + 3.95);
  if (copy > 0) {
    c.globalAlpha = copy;
    if (wide) {
      const space = controls.top - area.top - 4,
        ratio = Math.min(controls.width / 1080, space / 920);
      c.drawImage(u.overlay, 0, 0, 1080, 190, x, y, width, (width * 190) / 1080);
      c.drawImage(
        u.overlay,
        0,
        1000,
        1080,
        920,
        controls.left - area.left + (controls.width - 1080 * ratio) / 2,
        (space - 920 * ratio) / 2,
        1080 * ratio,
        920 * ratio,
      );
    } else c.drawImage(u.overlay, (area.width - w) / 2, top, w, h);
    c.globalAlpha = 1;
  }
  u.timeShown = t;
}
function paintScene(ctx, W, H, u, t) {
  const ease = (a, b) => {
    const f = progressAt(t, a, b);
    return f * f * (3 - 2 * f);
  };
  const pull = ease(2.6, 10),
    cx = W * 0.5,
    cy = H * 0.49,
    m = Math.min(W, H);
  const reveal = ease(11, modelVisibleAt);
  // Continue rotating at twice the former peak angular speed.
  const angle = pull * 1.03 + 0.0684 * Math.max(t - 10, 0),
    co = Math.cos(angle),
    si = Math.sin(angle);
  const camera = 0.42 * Math.pow(235, pull),
    focal = m * (1.31 + reveal * 0.39);
  const project = (x, y, z) => {
    const depth = camera + z * co - x * si;
    if (depth <= camera * 0.48) return null;
    const scale = focal / depth;
    return [cx + (x * co + z * si) * scale, cy + (y + 0.22 * (x * si - z * co)) * scale, scale];
  };
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#040918';
  ctx.fillRect(0, 0, W, H);
  halo(ctx, cx, cy, m * 0.8, '#163767a3');
  for (const [x, y, v] of u.stars) {
    ctx.globalAlpha = (1 - pull + 0.42 * reveal) * v;
    ctx.fillStyle = '#b4dfff';
    ctx.fillRect(x * W, y * H, (v * m) / 210, (v * m) / 210);
  }
  ctx.globalCompositeOperation = 'lighter';
  if (pull > 0) {
    const alpha = ease(2.6, 5),
      stride = W >= 1000 ? 1 : 3;
    for (let i = 0; i < u.points.length; i += stride) {
      const point = u.points[i],
        x = point[0],
        y = point[1],
        z = point[2],
        k = point[3];
      const offset = z * co - x * si,
        depth = camera + offset;
      if (depth <= camera * 0.48) continue;
      const scale = focal / depth,
        sx = cx + (x * co + z * si) * scale,
        sy = cy + (y - 0.22 * offset) * scale;
      if (sx < 0 || sx > W || sy < 0 || sy > H) continue;
      ctx.globalAlpha = alpha * (0.28 + k * 0.67) * Math.min(1, (scale * 52) / m);
      const r =
        (Math.min(2.2, Math.max(0.7, ((0.38 + k ** 5) * scale * 75) / m)) * m) /
        (stride === 1 ? 340 : 264);
      ctx.fillStyle = z > 4 ? '#828cff' : z < -4 ? '#64dbff' : '#a4caff';
      if (r > 1.6) {
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.56, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(sx, sy, r, r);
      if (k > 0.986) ctx.drawImage(u.glow, sx - r * 5, sy - r * 5, r * 10, r * 10);
    }
  }
  ctx.globalAlpha = 1 - reveal;
  const size = m * 1.05 * Math.pow(0.04, ease(2.6, 8));
  ctx.drawImage(u.galaxy, cx - size / 2, cy - size / 2, size, size);
  ctx.globalCompositeOperation = 'source-over';
  if (reveal < 1) {
    const obs = project(0, 0, -u.distance);
    if (obs && pull > 0.7) {
      ctx.globalAlpha = ease(8.2, 10) * (1 - reveal);
      line(obs.slice(0, 2), [cx, cy], '#ffcf8a', 1.5, [3, 4]);
      halo(ctx, obs[0], obs[1], 21, '#041022');
      dot(obs[0], obs[1], 3, teal);
      textAt('我们', obs[0], obs[1] + 17, teal, 11);
    }
    ctx.globalAlpha = ease(0.45, 1.8) * (1 - reveal);
    outline(cx, cy, Math.min(size * 0.39, 55, H * 0.18) + 8, '#ffcd81b8');
    if (pull > 0.64) dot(cx, cy, 3, amber);
    ctx.globalAlpha = ease(1, 2.5) * (1 - reveal);
    housing(cx - 120, H - 37, 240, 27, '#050c1fdf', '#688bac5a', 13);
    textAt(
      'z = ' + red.toFixed(3) + '　·　共动距离约 ' + u.distance.toFixed(1) + ' 亿光年',
      cx,
      H - 19,
      pale,
      12,
    );
  }
  if (reveal > 0) {
    ctx.globalAlpha = reveal;
    halo(ctx, cx, cy, m * 0.52, '#030819f7');
    halo(ctx, cx, cy, m * 0.38, '#ffc65a57');
    const side = m * (0.81 + 0.08 * reveal);
    ctx.drawImage(u.model, cx - side / 2, cy - side / 2, side, side);
  }
  ctx.restore();
}
function letter(u) {
  return script['12-1'].copy.replaceAll('［光传播时间］', u.time.toFixed(1));
}
// Display colours precomputed for the 600 observed wavelength bins.
function recordImage(u, overlay = false) {
  const card = document.createElement('canvas');
  card.width = 1080;
  card.height = 1920;
  const c = card.getContext('2d');
  const text = (s, x, y, size, color = '#f2f7ff', weight = 400, align = 'left') => {
    c.textAlign = align;
    c.font = weight + ' ' + size + 'px "Microsoft YaHei",sans-serif';
    c.fillStyle = color;
    c.fillText(s, x, y);
  };
  const center = (s, y, size, color, weight) => text(s, 540, y, size, color, weight, 'center');
  if (!overlay) {
    paintScene(c, 1080, 1130, u, u.timeShown || 34);
    c.drawImage(u.overlay || recordImage(u, true), 0, 0);
    return card;
  }
  c.fillStyle = '#070e24';
  c.fillRect(0, 1130, 1080, 790);
  const fade = c.createLinearGradient(0, 910, 0, 1130);
  fade.addColorStop(0, 'transparent');
  fade.addColorStop(1, '#070e24');
  c.fillStyle = fade;
  c.fillRect(0, 910, 1080, 220);
  const top = c.createLinearGradient(0, 0, 0, 240);
  top.addColorStop(0, '#030918');
  top.addColorStop(1, 'transparent');
  c.fillStyle = top;
  c.fillRect(0, 0, 1080, 240);
  text('M U S T    /    ' + script['12-1'].title, 72, 104, 32 * titleScale('12-1'), teal, 600);
  text(
    (u.date || new Date()).toLocaleDateString('zh-CN').replaceAll('/', '.'),
    1008,
    104,
    30,
    pale,
    400,
    'right',
  );
  const lines = letter(u).split('\n');
  const gap = Math.min(83, 295 / lines.length);
  lines.forEach((line, i) => {
    const size = Math.min(gap * 0.98, bodyPx('12-1') / (u.textScale || 355 / 1080));
    const weight = i ? 400 : 600;
    c.font = weight + ' ' + size + 'px "Microsoft YaHei",sans-serif';
    const fit = Math.min(1, 988 / Math.max(1, c.measureText(line).width));
    center(line, 1180 + (i - (lines.length - 1) / 2) * gap, size * fit, i ? '#f2f7ff' : amber, weight);
  });
  c.strokeStyle = '#b5d9ff55';
  c.strokeRect(68, 1328, 944, 360);
  text('星系光谱', 110, 1398, 34, pale, 600);
  text('红移  z = ' + red.toFixed(3), 970, 1398, 34, amber, 500, 'right');
  const spectrum = c.createLinearGradient(106, 0, 974, 0);
  const start = data[0].wavelength,
    span = data[data.length - 1].wavelength - start;
  c.save();
  c.beginPath();
  processed.forEach((v, i) => {
    const position = (data[i].wavelength - start) / span;
    spectrum.addColorStop(position, colours[i]);
    const x = 106 + 868 * position,
      y = 1630 - (v - 0.2) * 145;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  });
  c.strokeStyle = spectrum;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const [width, alpha] of [
    [19, 0.06],
    [11, 0.14],
    [5, 1],
  ]) {
    c.lineWidth = width;
    c.globalAlpha = alpha;
    c.stroke();
  }
  c.restore();
  center('Ca II K、H 吸收线     ·     Hβ 发射线与 [O III] 双线', 1644, 29, pale);
  const closing = footer.split('\n');
  const lineHeight = 58 / closing.length;
  closing.forEach((v, i) =>
    center(
      v,
      1741 + (i - (closing.length - 1) / 2) * lineHeight,
      Math.min(34, lineHeight * 0.85, 960 / Math.max(v.length, 1)),
      teal,
    ),
  );
  recordContacts.forEach((line, i) => center(line, 1791 + i * 45, 34, '#d6e6f6'));
  center('青海冷湖   ✦   MUST 模拟观测   /   宇宙大尺度结构示意', 1890, 26, '#9bacc8');
  return card;
}

function wechatCard() {
  return /MicroMessenger/i.test(navigator.userAgent) && location.protocol === 'https:';
}
function showWechatCard(d, hint, u) {
  const img = new Image();
  img.alt = 'MUST 模拟观测星光记录';
  img.hidden = true;
  d.append(img);
  hint.textContent = '正在生成星光记录…';
  function failed() {
    if (!d.open) return;
    img.hidden = true;
    hint.textContent = '图片生成失败，请关闭后重试。';
  }
  img.onerror = failed;
  img.onload = () => {
    if (!d.open) return;
    if (img.naturalWidth !== 1080 || img.naturalHeight !== 1920) {
      failed();
      return;
    }
    img.hidden = false;
    hint.textContent = '长按图片，选择“保存图片”。';
  };
  d.addEventListener(
    'close',
    () => {
      img.onload = img.onerror = null;
    },
    { once: true },
  );
  try {
    const card = recordImage(u);
    if (!card.toBlob || !window.FileReader) {
      img.src = card.toDataURL('image/jpeg', 0.94);
      return;
    }
    card.toBlob(
      (blob) => {
        if (!d.open) return;
        if (!blob) {
          failed();
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (d.open) img.src = reader.result;
        };
        reader.onerror = failed;
        reader.readAsDataURL(blob);
      },
      'image/jpeg',
      0.94,
    );
  } catch {
    failed();
  }
}
function saveCard() {
  if (document.querySelector('dialog.souvenir[open]')) return;
  const d = document.createElement('dialog');
  d.className = 'souvenir';
  d.innerHTML =
    '<button class="round close" aria-label="关闭卡片">×</button><h2>我的星光记录</h2><p role="status"></p>';
  const hint = d.querySelector('p');
  d.querySelector('button').onclick = () => d.close();
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
  if (wechatCard()) {
    showWechatCard(d, hint, intro.volume);
    return;
  }
  const card = recordImage(intro.volume);
  const img = new Image();
  img.alt = 'MUST 模拟观测星光记录';
  d.append(img);
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const hold = () => {
    hint.textContent = '长按图片，选择保存到相册。';
  };
  card.toBlob(async (blob) => {
    if (!d.open) return;
    if (!blob) {
      img.src = card.toDataURL('image/png');
      hold();
      return;
    }
    const url = URL.createObjectURL(blob),
      name = 'MUST-我的星光记录.png';
    img.src = url;
    d.addEventListener('close', () => setTimeout(() => URL.revokeObjectURL(url), 30000), { once: true });
    if (/MicroMessenger/i.test(ua)) {
      hold();
      return;
    }
    if (apple) {
      try {
        const files = [new File([blob], name, { type: 'image/png' })];
        if (navigator.share && navigator.canShare?.({ files })) {
          hint.textContent = '在系统菜单中选择“存储图像”。';
          await navigator.share({ files });
          hint.textContent = '';
          return;
        }
      } catch {
        hold();
        return;
      }
      hold();
      return;
    }
    const link = document.createElement('a');
    if (!('download' in link)) {
      hold();
      return;
    }
    link.href = url;
    link.download = name;
    link.hidden = true;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
    if (/Android/i.test(ua)) hint.textContent = '相册中找不到时，可长按图片保存。';
  }, 'image/png');
}
// Replay of simultaneous processes during the exposure, not a delay in transmission.
const relaySpeed = 0.5;
const ROOM = 3;
function newRelay() {
  return { start: null, index: -1, skip: false, offset: 0, light: 0, passed: false };
}
const relayScenes = [
  [0, null, null, '望远镜光路', '光学剖面'],
  [3.75, null, null, '望远镜光路', '光学剖面'],
  [8, null, null, '焦面与光缆', '光纤传输'],
  [12, null, null, '观测楼剖面', '光谱仪室'],
  [16, null, null, '分色光路', '三通道'],
  [20, null, null, '光栅与相机', '波长范围 · 纳米'],
  [25, null, null, '模拟光谱', '探测器'],
].map((row, i) => {
  const entry = script['06-' + (i + 1)];
  row[1] = entry.title;
  row[2] = entry.copy;
  return row;
});
// Reuse the same eight spectra and spatial profiles as the extraction stage.
let detectorLayer;
function detector() {
  if (detectorLayer) return detectorLayer;
  const bands = detectorStrips(),
    image = document.createElement('canvas');
  image.width = bands[0].layer.width;
  image.height = 480;
  const c = image.getContext('2d');
  c.fillStyle = '#06111e';
  c.fillRect(0, 0, image.width, image.height);
  bands.forEach(({ layer }, i) => c.drawImage(layer, 0, 60 * i + 9, image.width, 42));
  detectorLayer = image;
  return image;
}
function relayHeading(index) {
  const [, title, copy, tag, note] = relayScenes[index];
  headingSize('06-' + (index + 1));
  $('viewLabel').textContent = tag;
  $('modeTag').textContent = note;
  $('title').textContent = '';
  $('description').textContent = '';
  intro.glyphs = [];
  intro.duration = 0;
  intro.start = null;
  for (const [element, text] of [
    [$('title'), title],
    [$('description'), copy],
  ]) {
    for (const ch of text) {
      const glyph = document.createElement('span');
      glyph.textContent = ch;
      glyph.style.opacity = 0;
      element.append(glyph);
      intro.glyphs.push({ glyph, delay: intro.duration });
      intro.duration += index === relayScenes.length - 1 ? 48 : 42;
    }
    intro.duration += 130;
  }
  $('next').textContent =
    index < ROOM
      ? '跳至光谱仪室 →'
      : index === ROOM
        ? '继续播放 →'
        : index === relayScenes.length - 1
          ? '进入光谱数据处理'
          : '跳至模拟光谱 →';
  $('next').disabled = index === ROOM;
  $('back').disabled = false;
}
function lightStory(now) {
  if (!intro.relay) return;
  const story = intro.relay;
  if (story.start === null) story.start = now;
  const end = relayScenes[relayScenes.length - 1][0];
  const elapsed = (now - story.start) * relaySpeed;
  // Hold the cutaway after its fade-in, keeping the narration clock independent.
  const limit = story.passed ? end + 1 : relayScenes[ROOM][0] + 0.5;
  const sec = story.skip ? end + 1 : Math.min(limit, story.offset + elapsed / 1000);
  const index = relayScenes.reduce((n, row, i) => (sec >= row[0] ? i : n), 0);
  if (index !== story.index) {
    story.index = index;
    story.settled = false;
    story.still = false;
    relayHeading(index);
    if (!reduced && index > 0)
      for (const el of [
        document.querySelector('.heading'),
        document.querySelector('.view-meta'),
        $('next'),
      ]) {
        el.animate([{ opacity: 0 }, { opacity: el.disabled ? 0.4 : 1 }], {
          duration: 360 / relaySpeed,
        });
      }
    const track =
      index === ROOM
        ? '<span class="drag-tip" id="roomTip">沿光纤向下拖动光点</span>'
        : '<div class="progress"><span id="relayBar"></span></div>';
    $('controls').innerHTML = track + '<button id="replay" class="mini-btn">重看光路</button>';
    tapAfterDrag($('replay'));
    $('replay').onclick = () =>
      dissolve(() => {
        intro.relay = newRelay();
      });
    background();
  }
  const typed = typeFrame(elapsed);
  story.settled =
    index === ROOM
      ? story.light === 1
      : index === relayScenes.length - 1 && typed >= intro.duration && !!detectorLayer;
  story.still =
    index === ROOM ? typed >= intro.duration && (reduced || sec >= limit) : story.settled;
  const remaining = (relayScenes[index + 1]?.[0] ?? Infinity) - sec;
  const fade = reduced ? 1 : progressAt(remaining, 0, 0.38);
  for (const el of [
    document.querySelector('.heading'),
    document.querySelector('.view-meta'),
    $('next'),
  ])
    el.style.opacity = fade === 1 ? '' : fade;
  if (index !== ROOM) $('relayBar').style.width = Math.min(100, (sec / end) * 100) + '%';
  const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  const t = sec - relayScenes[index][0];
  ctx.save();
  if (!reduced && [1, 2, 3].includes(index))
    ctx.globalAlpha = Math.min(1, (relayScenes[index + 1][0] - sec) * 3);
  if (!reduced && [2, 3, 4].includes(index)) ctx.globalAlpha *= ramp(t, 0, 0.32);
  if (index === relayScenes.length - 1) {
    const side = Math.min(W - 16, H - 58),
      top = (H - side + 22) / 2;
    const k = reduced ? 1 : progressAt(t, 0, 0.85),
      u = k * k * (3 - 2 * k);
    const scale = Math.min((W - 6) / 340, (H - 42) / 408);
    if (u < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - u;
      ctx.translate(W / 2 - 170 * scale, H / 2 + 12 - 204 * scale);
      ctx.scale(scale, scale);
      spectralBench(8.99);
      ctx.restore();
    }
    const originX = W / 2 + (170 - nirChipX) * scale,
      originY = H / 2 + 12 + 146 * scale;
    const w = 68 * scale * (1 - u) + u * side,
      h = 20 * scale * (1 - u) + u * side;
    ctx.globalAlpha = 1;
    const image = detector();
    ctx.drawImage(
      image,
      originX * (1 - u) + (W / 2) * u - w / 2,
      originY * (1 - u) + (top + side / 2) * u - h / 2,
      w,
      h,
    );
    ctx.globalAlpha = u;
    ctx.textAlign = 'center';
    label('模拟二维光谱   ·   波长向右增加', W / 2, top + side + 16, '#a3cddd', 10);
  } else {
    const { ox, oy, scale } = benchLayout();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    if (index < 2) mirrorPath(reduced ? (index === 0 ? 3.75 : 8) : sec);
    else if (index < 4) fiberRoute(index - 2, index === ROOM ? story.light : reduced ? 4 : t);
    else spectralBench(reduced ? 8 : sec - 16);
  }
  ctx.restore();
}
const teal = '#8ef0df',
  amber = '#ffcf8a',
  pale = '#d5e5f6';
function textAt(str, x, y, color = pale, size = 12) {
  ctx.save();
  ctx.textAlign = 'center';
  label(str, x, y, color, size);
  ctx.restore();
}
function housing(x, y, w, h, fill = '#162d45', stroke = '#47657c', radius = 6) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  ctx.stroke();
}
function oval(x, y, w, h, fill, stroke) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
function progressAt(t, a, b) {
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}
function trail(points, f, color, width = 2, base = '#324e65') {
  let lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  let left = f * lengths.reduce((a, b) => a + b, 0);
  if (base) for (let i = 0; i < lengths.length; i++) line(points[i], points[i + 1], base, width + 1);
  if (f <= 0) return;
  ctx.save();
  ctx.shadowBlur = 7;
  ctx.shadowColor = color;
  for (let i = 0; i < lengths.length; i++) {
    let a = points[i],
      b = points[i + 1],
      v = Math.min(1, left / lengths[i]);
    let end = [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v];
    line(a, end, color, width);
    left -= lengths[i];
    if (left <= 0.001) {
      if (f < 1) dot(...end, width + 1, 'white');
      break;
    }
  }
  ctx.restore();
}
// Reference meridian in the ADC wedge plane; mechanics remain schematic.
const section = opticalSection(170, 288, 0.034);
function mirrorPath(t) {
  const cx = 170,
    draw = progressAt;
  const lit = (time) => (t >= time ? teal : '#90a9bd');
  const body = ctx.createLinearGradient(0, 0, 0, 400);
  body.addColorStop(0, '#506983');
  body.addColorStop(0.6, '#283e58');
  body.addColorStop(1, '#142237');
  // Open panels and the cut edges of the observatory walls.
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(sign, 1);
    polygon(
      ctx,
      [
        [131, 26],
        [154, 26],
        [167, 48],
        [167, 311],
        [155, 311],
        [155, 50],
        [131, 42],
      ],
      body,
      '#698aa4',
    );
    housing(121, 17, 39, 10, '#47637b', '#7593ad', 2);
    for (let j = 0; j < 6; j++) line([157, 125 + 4 * j], [165, 125 + 4 * j], '#08172b', 2);
    polygon(
      ctx,
      [
        [115, 285],
        [115, 303],
        [37, 303],
        [37, 269],
        [108, 259],
      ],
      '#243950',
      '#526a84',
    );
    line([113, 258], [124, 97], '#516982', 3);
    line([124, 97], [101, 258], '#374e64', 2);
    line([126, 97], [39, 97], '#6d849c', 2);
    housing(109, 248, 13, 49, '#48627e', '#7e97b4', 3);
    for (let j = 0; j < 4; j++) line([110, 261 + j * 6], [120, 261 + j * 6], '#192e45', 2);
    ctx.restore();
  }
  textAt('圆顶开口', 170, 29, lit(0.2), 12);
  const { mirrors, lenses, rays, focus } = section;
  const plateMetal = ctx.createLinearGradient(61, 0, 280, 0);
  ['#718fb0', '#e3edf5', '#708ba6', '#f4f8ff', '#879db3'].forEach((color, i) =>
    plateMetal.addColorStop(i / 4, color),
  );
  function strokeCurve(points, color, width) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  housing(133, 78, 74, 14, '#374d69', '#849fb4', 4);
  mirrors.forEach((rim, i) => {
    const back = rim
      .slice()
      .reverse()
      .map(([x, y]) => [x, y + (i < 2 ? 10 : -8)]);
    polygon(ctx, [...rim, ...back], plateMetal, '#8eb5c8');
    strokeCurve(rim, t >= (i < 2 ? 2 : 3.7) ? '#fff1bf' : '#b7ebff', 2.4);
  });
  for (const side of [-1, 1]) housing(cx + side * 29 - 1.4, 255, 2.8, 84, '#435c77', '#7896b0', 1);
  const times = [0.25, 2.05, 3.75, 5.06, 5.2, 5.42, 5.52, 5.98, 6.06, 6.11, 6.23, 6.4, 6.55, 7.13];
  lenses.forEach(({ front, rear, tilt }, i) => {
    const lit = t >= times[3 + 2 * i];
    polygon(
      ctx,
      [...front, ...rear.slice().reverse()],
      lit ? '#65d4ecaa' : '#496f93aa',
      '#b2e6fc',
      0.8,
    );
    if (tilt && lit) strokeCurve(tilt > 0 ? rear : front, tilt > 0 ? amber : teal, 0.82);
  });
  polygon(
    ctx,
    [
      ...focus,
      ...focus
        .slice()
        .reverse()
        .map(([x, y]) => [x, y + 7]),
    ],
    '#264d65',
    '#8bd8dd',
  );
  const [fx, fy] = focus[24];
  for (let j = -3; j <= 3; j++)
    line([fx + j * 5.5, fy + 7], [fx + j * 7, 404], t >= 7.13 ? teal : '#3b617b', 1.5);
  ctx.save();
  ctx.shadowBlur = 4;
  for (const path of rays) {
    for (let i = 1; i < path.length; i++) {
      const amount = draw(t, times[i - 1], times[i]);
      if (!amount) break;
      const a = path[i - 1],
        b = path[i],
        tip = a.map((v, j) => v + (b[j] - v) * amount);
      ctx.shadowColor = i === 1 ? '#9bdffd' : i === 2 ? '#ffba61' : teal;
      line(
        a,
        tip,
        i === 1 ? '#cef1ffbb' : i === 2 ? '#ffc476db' : '#8affeaaf',
        i <= 2 ? 1.4 : 1.05,
      );
      if (amount < 1) {
        dot(...tip, 1.95, '#fffde6');
        break;
      }
    }
  }
  ctx.restore();
  if (t >= 7.13) {
    dot(fx, fy, 7, '#8fffee40');
    dot(fx, fy, 2.8, 'white');
  }
  const tag = (word, x, y, at) => {
    ctx.save();
    ctx.globalAlpha *= draw(t, at, at + 0.32);
    housing(
      x - word.length * 6.5 - 5,
      y - 14,
      word.length * 13 + 10,
      21,
      '#081626ed',
      '#36516a',
      5,
    );
    textAt(word, x, y, pale, 12);
    ctx.restore();
  };
  tag('主镜', 77, 308, 1.47);
  tag('副镜', 170, 70, 3.18);
  tag('宽场改正镜组', 77, 339, 4.76);
  tag('焦面', 230, 365, 6.55);
  if (t > 4.76) line([123, 334], [139, 327], '#99c7db');
  if (t > 6.55) line([191, 361], [211, 361], '#99c7db');
  // A phone pixel is wider than the height difference across either wedge.
  // Label each face at its true inclination without rotating the whole lens.
  if (t > 5.36) {
    ctx.save();
    ctx.globalAlpha *= draw(t, 5.36, 5.78);
    housing(213, 310, 119, 44, '#081626ed', '#36516a', 6);
    for (const [i, edge, y, hue] of [
      [2, 'rear', 323, amber],
      [3, 'front', 342, teal],
    ]) {
      const lens = lenses[i],
        p = lens[edge][48],
        dy = i === 2 ? -3 : 5;
      const degrees = (lens.tilt > 0 ? '+' : '−') + Math.abs(lens.tilt).toFixed(2) + '°';
      line(p, [204, p[1] + dy], hue, 0.9);
      line([204, p[1] + dy], [213, y - 4], hue, 0.9);
      label(i === 2 ? 'L3 后表面' : 'L4 前表面', 220, y + 1, pale, 11);
      label(degrees, 279, y + 1, hue, 12);
    }
    ctx.restore();
  }
}

function benchLayout() {
  const scale = Math.min((W - 6) / 340, (H - 42) / 408);
  return { ox: W / 2 - 170 * scale, oy: H / 2 + 12 - 204 * scale, scale };
}
const cable = [
  [170, 119],
  [170, 138],
  [198, 158],
  [198, 224],
  [176, 260],
  [176, 302],
];
const cableStart = cable[0][1],
  cableEnd = cable[cable.length - 1][1];
// Monotone height lets a single downward swipe follow even the bent sections.
function cablePoint(f) {
  const y = cableStart + (cableEnd - cableStart) * f;
  const i = cable.findIndex((p, i) => i > 0 && p[1] >= y);
  const [x0, y0] = cable[i - 1],
    [x1, y1] = cable[i];
  return { x: x0 + ((x1 - x0) * (y - y0)) / (y1 - y0), y, i };
}
function drawCable(f) {
  const { x, y, i } = cablePoint(f);
  const lit = cable.slice(0, i).concat([[x, y]]);
  for (const lane of [-2, 2, -1, 1, 0]) {
    ctx.save();
    ctx.translate(lane * 3, 0);
    trail(cable, 0, teal, 1.7, '#597888');
    if (f > 0) trail(lit, 1, lane ? teal : amber, lane ? 1.5 : 2.5, null);
    ctx.restore();
  }
  if (f < 1) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    outline(176, cableEnd, 17, amber);
    ctx.restore();
    if (f < 0.76) {
      const a = cablePoint(f + 0.16);
      for (const dx of [-8, 8]) line([a.x + dx, a.y - 6], [a.x, a.y + 1], amber, 2.5);
    }
    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#ffae36';
    dot(x, y, 16, '#ffb43c40');
    outline(x, y, 15, amber);
    dot(x, y, 9, '#ffaf35');
    dot(x, y, 5, '#fffbe5');
    ctx.restore();
  } else {
    outline(x, y, 19, amber);
    line([195, 295], [238, 270], amber);
    textAt('单台光谱仪', 268, 266, amber);
  }
}
function fiberRoute(index, t) {
  if (index === 0) {
    // Separate curved illuminated cores inside a common cable jacket.
    for (let i = -4; i <= 4; i++) {
      const x = 170 + i * 23;
      const path = new Path2D();
      path.moveTo(x, 95);
      path.bezierCurveTo(x, 183, 170 + i * 4, 152, 170 + i * 4, 225);
      path.bezierCurveTo(170 + i * 4, 295, 243 + i * 4, 270, 243 + i * 4, 365);
      ctx.strokeStyle = '#34536b';
      ctx.lineWidth = 3.8;
      ctx.stroke(path);
      ctx.save();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = i === 0 ? amber : teal;
      ctx.shadowBlur = 5;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.setLineDash([380, 410]);
      ctx.lineDashOffset = 380 * (1 - progressAt(t, 0.65 + i * 0.028, 3.65));
      ctx.stroke(path);
      ctx.restore();
    }
    const px = ([a, b]) => [170 + a * 18, 82 + b * 6];
    oval(170, 93, 140, 49, '#355572', '#82b2c9');
    oval(170, 82, 140, 49, '#15283c', '#a3d0e7');
    for (const tri of tiles) polygon(ctx, tri.map(px), '#456980', '#162e45', 0.7);
    for (let i = -4; i <= 4; i++) {
      const x = 170 + i * 23;
      trail(
        [
          [x - 6, 4],
          [x, 78],
        ],
        progressAt(t, 0, 0.72),
        i === 0 ? amber : '#cff9ff',
        1.2,
        null,
      );
      dot(x, 78, 3.6, '#0a1e34');
      dot(x, 78, 2.1, t > 0.65 ? teal : '#87a1b8');
    }
    for (const y of [207, 220, 233]) housing(148, y, 44, 6, '#4b687e', '#a6c2d4', 2);
    textAt('焦面模块', 59, 161);
    textAt('独立光纤', 264, 177, teal);
    textAt('光纤束', 95, 261, pale, 15);
    textAt('约 45 米', 95, 282, amber, 14);
    line([130, 259], [153, 245], '#9fb6c6');
    textAt('通往光谱仪室 ↓', 241, 391, teal);
  } else {
    housing(47, 12, 246, 145, '#102539', '#46667d', 19);
    for (const x of [60, 276]) housing(x, 24, 5, 132, '#426684');
    housing(121, 109, 98, 38);
    housing(89, 141, 162, 14, '#375773');
    for (const x of [107, 233]) housing(x - 7, 67, 14, 75, '#3c526e');
    for (const j of [-1, 1]) line([170 + 56 * j, 42], [170 + 43 * j, 95], amber, 3);
    oval(170, 42, 56, 11, '#12263d', '#ffc772');
    oval(170, 95, 46, 13, '#65cddd', '#a5ffff');
    housing(151, 114, 38, 9, '#55cbbf');
    textAt('焦面', 221, 126);
    line([18, 158], [322, 158], '#608298', 3);
    textAt('望远镜层', 68, 181);
    line([44, 197], [44, 284], '#b0cce4', 1, [4, 4]);
    textAt('约 20 米', 82, 243, amber);
    housing(48, 288, 260, 108, '#0c1c2b', '#4b6f85', 12);
    oval(178, 344, 104, 34, '#1a3247', '#68899b');
    const rackPositions = 21;
    for (let i = 0; i < rackPositions; i++) {
      const a = (i * 2 * Math.PI) / rackPositions,
        x = 178 + 90 * Math.cos(a),
        y = 341 + 29 * Math.sin(a);
      for (let j = 0; j < 2; j++) {
        housing(x - 10, y - 8 - j * 9, 20, 9, '#31526e', '#9cb2c6', 2);
        dot(x - 7, y - 4 - j * 9, 1.4, t === 1 ? teal : '#758ca0');
      }
    }
    drawCable(t);
    textAt('光缆', 242, 214, teal);
    textAt('环形机架', 178, 345, pale, 12);
    textAt('超过40台光谱仪', 178, 389, teal, 12);
  }
}
const nirChipX = 64;
function spectralBench(t) {
  // Reflect the optics in the 340-unit drawing, then undo the reflection
  // at each label's anchor so glyphs and wavelength ranges stay readable.
  ctx.save();
  ctx.translate(340, 0);
  ctx.scale(-1, 1);
  drawChannels(t, (str, x, y, ...style) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    textAt(str, 0, 0, ...style);
    ctx.restore();
  });
  ctx.restore();
}
function drawChannels(t, textAt) {
  // Unfolded channel diagram: the near-IR arm is rotated on the page for clarity.
  const arms = [
    [268, '蓝通道', '360–590', ['#8852ff', '#486dff', '#36cafa', '#42eea8', '#bbf040', '#ffe052']],
    [166, '红通道', '565–775', ['#d4ec32', '#ffdb48', '#ffa543', '#ff6827', '#ff442f', '#bf3632']],
    [nirChipX, '近红外', '750–960', ['#fc8dbd', '#f477b3', '#d863ab', '#b75bb3', '#9e54ba', '#864ab7']],
  ];
  textAt('准直镜', 308, 17, pale);
  textAt('光纤狭缝', 223, 17, amber);
  for (let i = -2; i <= 2; i++) {
    line([268 + i * 2, 1], [268 + i * 2, 45], '#6892a8', 1);
    line([268 + i * 2, 45], [268 + i * 2, 64], teal, 1);
  }
  housing(262, 58, 12, 13, '#7bb7cd', '#bbebff', 2);
  ctx.beginPath();
  ctx.arc(246, 65, 75, -0.43, 0.43);
  ctx.strokeStyle = '#bfdded';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.save();
  ctx.globalAlpha *= progressAt(t, 0, 0.7) * 0.25;
  polygon(
    ctx,
    [
      [273, 65],
      [315, 38],
      [315, 92],
    ],
    '#fff3ca',
  );
  ctx.restore();
  // For a 45-degree splitter, the ray at height y meets x + y = centreX + 65.
  const offsets = [-15, -7.5, 7.5, 15];
  const hit = (x, dy) => [x - dy, 65 + dy];
  for (const dy of offsets) {
    const y = 65 + dy;
    trail(
      [
        [273, 65],
        [246 + Math.sqrt(75 ** 2 - dy ** 2), y],
      ],
      progressAt(t, 0, 0.65),
      '#fff6db',
      1,
      null,
    );
    trail(
      [[246 + Math.sqrt(75 ** 2 - dy ** 2), y], hit(268, dy)],
      progressAt(t, 0.65, 1.2),
      '#fff6db',
      1,
      null,
    );
    trail([hit(268, dy), hit(166, dy)], progressAt(t, 1.2, 2.05), '#ffac66', 1.3, null);
    trail([hit(166, dy), hit(64, dy)], progressAt(t, 2.05, 2.55), '#ed87bd', 1.3, null);
  }
  for (const [k, [x, name, range, hues]] of arms.entries()) {
    const col = hues[2];
    if (k < 2) {
      line([x - 21, 86], [x + 21, 44], '#82bedc', 5);
      line([x - 21, 86], [x + 21, 44], '#d2f8ff', 1);
      textAt('分色镜 ' + (k + 1), x - 29, 37, teal, 10);
    } else {
      // The folded NIR arm is schematic. Each ray reflects at x+y=129.
      line([43, 86], [85, 44], '#8799b6', 5);
      line([43, 86], [85, 44], '#ffcef1', 1.5);
      textAt('折转示意', 53, 35, pale, 10);
    }
    const f = progressAt(t, [1.2, 2.05, 2.55][k], 3.65);
    for (const dy of offsets) {
      const start = hit(x, dy);
      trail([start, [x - dy, 163]], f, k === 1 ? '#ff603e' : col, 1.2, null);
    }
    housing(x - 33, 102, 66, 39, '#081728cc', '#223c53', 5);
    textAt(name, x, 119, col, 13);
    textAt(range, x, 135, pale, 11);
    housing(x - 25, 163, 50, 10, '#496a80', '#b5cce1', 2);
    for (let j = -22; j <= 22; j += 4) line([x + j, 165], [x + j - 2, 171], '#a9cde2', 1);
    const camera = 243,
      chip = 339;
    const y = 173 + (chip - 173) * progressAt(t, 4.05, 7.9);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 47, 173, 94, y - 173);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (let n = 0; n < 18; n++) {
      const v = n / 17 - 0.5,
        mid = x + v * 43,
        end = x + v * 64;
      const hue = hues[Math.floor(n / 3)];
      polygon(
        ctx,
        [
          [x - 14, 173],
          [x + 14, 173],
          [mid + 14, camera],
          [mid - 14, camera],
        ],
        hue + '15',
      );
      polygon(
        ctx,
        [
          [mid - 14, camera],
          [mid + 14, camera],
          [end + 2, chip],
          [end - 2, chip],
        ],
        hue + '29',
      );
      line([x, 173], [mid, camera], hue + '55', 0.9);
      line([mid, camera], [end, chip], hue + '99', 1);
    }
    ctx.restore();
    for (let i = -1; i <= 1; i++) oval(x, camera + i * 10, 37, 5, '#6ac3df39', '#a2cce8');
    housing(x - 42, 338, 84, 32, '#243954', '#8197ad', 4);
    housing(x - 35, 340, 70, 21, '#0a1124', '#657e90', 1);
    for (let j = 0; j < 23; j++) {
      const u = x - 33 + j * 3;
      line([u, 341], [u, 360], '#394557', 0.6);
      if (t > 7.85)
        for (let n = 0; n < 3; n++)
          dot(
            u,
            343 + n * 7,
            1.35,
            'rgba(234,251,255,' +
              (0.35 + 0.5 * Math.sin(j * 0.61 + n) ** 2) * progressAt(t, 7.85, 8.5) +
              ')',
          );
    }
    textAt('CCD', x, 386, pale, 12);
  }
  textAt('光栅', 115, 172, pale, 11);
  textAt('镜组', 115, 247, pale, 11);
  textAt('近红外为示意色', 67, 404, '#b48cbd', 10);
}

canvas.addEventListener('pointerdown', () => {
  intro.painted = false;
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    resize();
    observatory.resize();
  }
});
render();
window.mustLaunch.prepared();
requestAnimationFrame(frame);
