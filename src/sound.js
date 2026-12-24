// Original score. Each bar lasts three seconds, with a lightly swung upbeat.
// Reuse short, locally generated samples throughout the experience.
function makeBank(ac) {
  const rate = 24000,
    tau = 2 * Math.PI;
  function sample(seconds, fn) {
    const clip = ac.createBuffer(1, Math.ceil(rate * seconds), rate),
      data = clip.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = fn(i / rate) * Math.min(1, (data.length - i) / 150);
    return clip;
  }
  function pluck(f, decay, partials) {
    return sample(decay * 6, (t) => {
      const phase = tau * f * t + 0.08 * (1 - Math.exp(-90 * t));
      let y = 0;
      for (const [ratio, gain, life] of partials)
        y += gain * Math.sin(phase * ratio) * Math.exp(-t / (life * decay));
      return y * (1 - Math.exp(-630 * t));
    });
  }
  function impact(gear) {
    let smooth = 0;
    return sample(gear ? 0.105 : 0.056, (t) => {
      const noise = 2 * Math.random() - 1;
      smooth += 0.52 * (noise - smooth);
      const click = (freq, life) => Math.sin(tau * freq * t) * Math.exp(-t / life);
      const attack = 1 - Math.exp(-6000 * t);
      if (gear) {
        const u = t - 0.014;
        const catchTooth =
          u > 0 ? (0.24 * Math.sin(tau * 820 * u) + 0.17 * smooth) * Math.exp(-u / 0.007) : 0;
        return (
          attack *
          (0.5 * click(358, 0.013) +
            0.21 * click(1485, 0.012) +
            0.12 * click(2710, 0.008) +
            0.54 * smooth * Math.exp(-t / 0.009) +
            catchTooth)
        );
      }
      const u = t - 0.019;
      const release =
        u > 0 ? (0.16 * Math.sin(tau * 1300 * u) + 0.13 * smooth) * Math.exp(-u / 0.003) : 0;
      return (
        attack *
        (0.43 * click(565, 0.006) +
          0.18 * click(1075, 0.004) +
          0.13 * click(1980, 0.003) +
          0.57 * smooth * Math.exp(-t / 0.005) +
          release)
      );
    });
  }
  let prev = 0;
  return {
    bass: pluck(110, 0.135, [
      [1, 0.68, 1],
      [2, 0.44, 0.72],
      [3, 0.19, 0.42],
      [4, 0.09, 0.29],
      [6, 0.05, 0.13],
    ]),
    chord: pluck(330, 0.084, [
      [1, 0.7, 1],
      [2, 0.24, 0.65],
      [3, 0.1, 0.25],
      [4, 0.055, 0.22],
    ]),
    wood: pluck(523.25, 0.184, [
      [1, 0.79, 1],
      [2, 0.11, 0.35],
      [3.98, 0.17, 0.18],
      [6.13, 0.045, 0.1],
    ]),
    bell: pluck(784, 0.32, [
      [1, 0.75, 1],
      [2.005, 0.15, 0.6],
      [3.91, 0.09, 0.26],
      [5.23, 0.05, 0.1],
    ]),
    ding: pluck(1046.5, 0.43, [
      [1, 0.72, 1],
      [1.002, 0.14, 0.75],
      [2.006, 0.18, 0.52],
      [2.98, 0.065, 0.29],
      [4.18, 0.035, 0.13],
    ]),
    brush: sample(0.09, (t) => {
      const v = 2 * Math.random() - 1,
        y = v - prev;
      prev = v;
      return y * Math.exp(-t / 0.014) * (1 - Math.exp(-800 * t));
    }),
    wheel: sample(0.036, (t) => {
      const hit = (freq, decay) => Math.sin(tau * freq * t) * Math.exp(-t / decay);
      const spring =
        t > 0.005 ? 0.22 * Math.sin(tau * 1450 * (t - 0.005)) * Math.exp(-(t - 0.005) / 0.003) : 0;
      return (
        (1 - Math.exp(-7500 * t)) *
        (0.52 * hit(790, 0.0048) +
          0.32 * hit(1840, 0.003) +
          0.13 * hit(3150, 0.002) +
          spring +
          0.15 * (2 * Math.random() - 1) * Math.exp(-t / 0.0018))
      );
    }),
    gear: impact(true),
    key: impact(false),
  };
}

function score() {
  // Root, two upper voices, and the sparse mallet answer on an eighth-note grid.
  const bars = [
    [
      38,
      53,
      60,
      [
        [2, 69],
        [3, 72],
        [5, 76],
      ],
    ],
    [
      38,
      53,
      59,
      [
        [1, 74],
        [6, 69],
      ],
    ],
    [
      43,
      53,
      59,
      [
        [3, 67],
        [5, 71],
        [6, 74],
      ],
    ],
    [43, 52, 59, [[2, 69]]],
    [
      36,
      52,
      59,
      [
        [0, 67],
        [1, 72],
        [4, 76],
        [7, 74],
      ],
    ],
    [
      40,
      55,
      60,
      [
        [2, 71],
        [5, 67],
      ],
    ],
    [
      45,
      55,
      61,
      [
        [3, 69],
        [4, 70],
        [6, 76],
      ],
    ],
    [45, 55, 61, [[1, 73]]],
    [
      38,
      53,
      60,
      [
        [1, 65],
        [2, 69],
        [5, 72],
      ],
    ],
    [
      41,
      57,
      60,
      [
        [0, 76],
        [3, 74],
        [6, 72],
      ],
    ],
    [
      43,
      53,
      59,
      [
        [2, 71],
        [5, 74],
      ],
    ],
    [
      43,
      52,
      59,
      [
        [3, 79],
        [5, 76],
      ],
    ],
    [
      36,
      52,
      59,
      [
        [2, 72],
        [3, 71],
        [6, 67],
      ],
    ],
    [
      40,
      55,
      60,
      [
        [1, 64],
        [4, 67],
        [5, 72],
      ],
    ],
    [
      45,
      55,
      62,
      [
        [0, 74],
        [3, 76],
        [5, 69],
      ],
    ],
    [
      45,
      55,
      61,
      [
        [2, 73],
        [7, 64],
      ],
    ],
  ];
  const events = [];
  for (let pass = 0; pass < 2; pass++)
    bars.forEach(([root, lo, hi, answer], bar) => {
      function add(step, name, midi, gain) {
        const time = (pass * bars.length + bar) * 3 + step * 0.375 + (step % 2 ? 0.038 : 0);
        events.push({ time, name, midi, gain });
      }
      add(0, 'bass', root, 0.139);
      if (bar % 4 !== 3 || pass) add(4, 'bass', root + (bar % 3 === 1 ? 12 : 7), 0.092);
      if (bar % 4 === 2) add(7, 'bass', root + 5, 0.064);
      for (const beat of bar % 4 === 3 ? [2] : [2, 6]) {
        add(beat, 'chord', lo, 0.042);
        add(beat, 'chord', hi, 0.036);
        add(beat, 'brush', null, 0.013);
      }
      if (bar % 2 === 0) add(5, 'brush', null, 0.007);
      for (const [step, note] of answer) {
        if (pass && bar % 4 === 2) continue;
        const high = pass && bar % 4 === 1;
        add(step, high ? 'bell' : 'wood', note, high ? 0.039 : step % 2 ? 0.054 : 0.068);
      }
      if (bar % 4 === 3) add(4, 'bell', bar === 7 ? 76 : 81, 0.032);
    });
  return { events: events.sort((a, b) => a.time - b.time), length: bars.length * 6 };
}

export function soundTrack(button) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const musicGain = 7.2,
    dingGain = 0.34,
    keyGain = 0.782,
    gearGain = 1.08;
  const music = score(),
    tuning = { bass: 110, chord: 330, wood: 523.25, bell: 784 };
  let ac,
    bank,
    master,
    bgm,
    timer,
    origin,
    cursor = 0,
    muted = false,
    played = false;
  let held = false,
    pausedBeat = 0;
  const musicVoices = new Set();
  let lastGear = -1,
    lastKey = -1,
    lastWheel = -1;
  function active() {
    return !muted && !document.hidden && ac?.state === 'running';
  }
  function display() {
    button.setAttribute('aria-label', muted ? '开启声音' : '关闭声音');
    button.classList.toggle('playing', !muted);
  }
  function play(name, rate, gain, when, out) {
    const voice = ac.createBufferSource(),
      level = ac.createGain();
    voice.buffer = bank[name];
    voice.playbackRate.value = rate;
    level.gain.value = gain;
    voice.connect(level);
    level.connect(out);
    if (out === bgm) {
      musicVoices.add(voice);
      voice.onended = () => musicVoices.delete(voice);
    }
    voice.start(when);
  }
  function schedule() {
    if (held) return;
    const now = ac.currentTime;
    while (origin + music.events[cursor].time < now + 1.5) {
      const { time, name, midi, gain } = music.events[cursor++];
      const rate = midi ? (440 * 2 ** ((midi - 69) / 12)) / tuning[name] : 1;
      if (origin + time >= now - 0.03) play(name, rate, gain, origin + time, bgm);
      if (cursor === music.events.length) {
        origin += music.length;
        cursor = 0;
      }
    }
  }
  function sync() {
    display();
    if (!active()) {
      clearInterval(timer);
      timer = null;
      return;
    }
    if (timer) return;
    if (!played) {
      origin = ac.currentTime + 0.045;
      played = true;
    }
    master.gain.setTargetAtTime(2, ac.currentTime, 0.035);
    schedule();
    timer = setInterval(schedule, 320);
  }
  function pause() {
    if (!ac) return;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(0, ac.currentTime);
    sync();
    ac.suspend().catch(() => {});
  }
  function start() {
    if (muted || document.hidden || button.hidden) return;
    try {
      if (!ac) {
        ac = new Audio({ latencyHint: 'interactive' });
        master = ac.createGain();
        master.gain.value = 0;
        // Leave quiet sounds linear and reserve headroom for intersample peaks.
        // Half-scale the input so values above full scale reach the curve intact.
        const headroom = ac.createGain(),
          limit = ac.createWaveShaper();
        headroom.gain.value = 0.5;
        limit.curve = Float32Array.from({ length: 4097 }, (_, i) => {
          const x = (i - 2048) / 1024;
          return Math.abs(x) <= 0.68
            ? x
            : Math.sign(x) * (0.68 + 0.17 * Math.tanh((Math.abs(x) - 0.68) / 0.17));
        });
        limit.oversample = '2x';
        master.connect(headroom);
        headroom.connect(limit);
        limit.connect(ac.destination);
        bgm = ac.createGain();
        bgm.gain.value = musicGain;
        bgm.connect(master);
        bank = makeBank(ac);
        ac.onstatechange = sync;
      }
      if (ac.state !== 'running') ac.resume().then(sync).catch(display);
      sync();
    } catch {
      button.hidden = true;
      ac?.close().catch(() => {});
    }
  }
  button.hidden = !Audio;
  display();
  button.onclick = () => {
    muted = !muted;
    if (muted) pause();
    else start();
  };
  for (const event of ['pointerdown', 'touchend', 'click', 'keydown']) {
    document.addEventListener(
      event,
      (e) => {
        if (!active() && !button.contains(e.target)) start();
      },
      { capture: true, passive: true },
    );
  }
  document.addEventListener('WeixinJSBridgeReady', start, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else start();
  });
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', start);
  start();
  function chime() {
    if (active()) play('ding', 1, dingGain, ac.currentTime, master);
  }
  return {
    chime,
    hold(value) {
      if (value === held) return;
      held = value;
      if (!ac || !played) return;
      const now = ac.currentTime;
      bgm.gain.cancelScheduledValues(now);
      bgm.gain.setTargetAtTime(held ? 0 : musicGain, now, held ? 0.01 : 0.04);
      if (held) {
        // Notes are scheduled 1.5 s ahead. Stop even those that haven't started.
        pausedBeat = (((now - origin) % music.length) + music.length) % music.length;
        for (const voice of musicVoices) voice.stop(now + 0.055);
        musicVoices.clear();
        chime();
      } else {
        origin = now - pausedBeat;
        cursor = music.events.findIndex((event) => event.time >= pausedBeat);
        if (cursor < 0) {
          cursor = 0;
          origin += music.length;
        }
        if (active()) schedule();
      }
    },
    wheel(count) {
      if (!active()) return;
      const now = ac.currentTime;
      for (let i = 0; i < count && lastWheel < now + 0.025; i++) {
        lastWheel = Math.max(now, lastWheel + 0.016);
        play('wheel', 0.98 + Math.random() * 0.04, 0.21, lastWheel, master);
      }
    },
    key() {
      if (!active() || ac.currentTime - lastKey < 0.032) return;
      lastKey = ac.currentTime;
      play('key', 0.9 + Math.random() * 0.25, keyGain * (0.96 + Math.random() * 0.08), lastKey, master);
    },
    gear(before, after, large = false) {
      if (!active() || Math.round(before / 11.25) === Math.round(after / 11.25)) return;
      if (ac.currentTime - lastGear < 0.042) return;
      lastGear = ac.currentTime;
      play(
        'gear',
        (large ? 0.79 : 1.03) + Math.random() * 0.07,
        gearGain * (large ? 0.9 : 1) * (0.96 + Math.random() * 0.08),
        lastGear,
        master,
      );
    },
  };
}
