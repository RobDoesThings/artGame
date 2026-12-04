'use strict';
// ---------------------------------------------------------------------------
// Audio: everything is synthesised live with Tone.js (MIT, js/vendor/tone.js).
// No sample files. Ambience "beds" are always running and faded per scene;
// one-shot effects are built on demand and disposed after playing.
// ---------------------------------------------------------------------------
const SND = (() => {
  const A = {
    on: localStorage.getItem('pmle_sound') !== 'off',
    started: false, scene: null, beds: {}, timers: [], master: null,
  };
  const hasTone = typeof Tone !== 'undefined';
  const R = (a, b) => a + Math.random() * (b - a);
  const later = (fn, ms) => setTimeout(fn, ms);
  const disposeLater = (nodes, ms) => later(() => nodes.forEach(n => { try { n.dispose(); } catch (e) { } }), ms);

  // scene -> bed levels (0..1)
  const MIX = {
    home:      { hum: 0.5, fan: 0.12 },
    bus:       { bus: 1, chatter: 0.15 },
    lobby:     { chatter: 0.35, fan: 0.2, hum: 0.15 },
    elevator:  { fan: 0.25, muzak: 0.8 },
    desk:      { chatter: 0.75, fan: 0.9, keys: 0.7, hum: 0.2 },
    big:       { fan: 0.6, chatter: 0.12, hum: 0.25 },
    small:     { fan: 0.55, hum: 0.2 },
    cafeteria: { chatter: 1, fan: 0.3, hum: 0.2 },
    toilets:   { fan: 1, hum: 0.3, farts: 1 },
    dairy:     { hum: 0.45, chatter: 0.2 },
    beach:     { waves: 1, gulls: 1, chatter: 0.12 },
  };
  const BED_GAIN = { hum: 0.1, fan: 0.36, chatter: 0.8, keys: 0.55, bus: 0.55, waves: 0.65, muzak: 0.13 };

  function bedGain(name) {
    const g = new Tone.Gain(0).connect(A.master);
    A.beds[name] = { gain: g };
    return g;
  }

  function build() {
    A.master = new Tone.Gain(A.on ? 1 : 0).toDestination();

    // --- fluorescent / fridge hum
    { const g = bedGain('hum');
      new Tone.Oscillator(50, 'sine').connect(g).start();
      const o2 = new Tone.Oscillator(100, 'sine'); const g2 = new Tone.Gain(0.4).connect(g); o2.connect(g2).start();
      const o3 = new Tone.Oscillator(150, 'square'); const g3 = new Tone.Gain(0.03).connect(g); o3.connect(g3).start(); }

    // --- the droning, loud fan: brown noise + motor whine with a slow beat
    { const g = bedGain('fan');
      const lp = new Tone.Filter(520, 'lowpass').connect(g);
      new Tone.Noise('brown').connect(lp).start();
      new Tone.LFO(0.11, 380, 700).connect(lp.frequency).start();
      const motorLp = new Tone.Filter(320, 'lowpass').connect(g);
      const mg = new Tone.Gain(0.25).connect(motorLp);
      new Tone.Oscillator(118, 'sawtooth').connect(mg).start();
      new Tone.Oscillator(120.7, 'sawtooth').connect(mg).start(); // two motors slightly out of tune -> drone beat
    }

    // --- office chatter ("walla"): formant-filtered noise voices babbling syllables
    { const g = bedGain('chatter');
      const tone = new Tone.Filter(2600, 'lowpass').connect(g);
      const VOWELS = [[730, 1090], [270, 2290], [530, 1840], [570, 840], [300, 870], [660, 1720], [440, 1020]];
      for (let v = 0; v < 6; v++) {
        const vg = new Tone.Gain(0).connect(tone);
        const src = new Tone.Noise(v % 2 ? 'pink' : 'white').start();
        const f1 = new Tone.Filter({ type: 'bandpass', frequency: 500, Q: 6 });
        const f2 = new Tone.Filter({ type: 'bandpass', frequency: 1500, Q: 9 });
        const f2g = new Tone.Gain(0.6);
        src.connect(f1); src.connect(f2); f1.connect(vg); f2.connect(f2g); f2g.connect(vg);
        const pitchShift = R(0.85, 1.25);
        let pause = 0;
        const tick = () => {
          const now = Tone.now();
          if (pause > 0) { pause--; vg.gain.setTargetAtTime(0, now, 0.05); }
          else {
            const [a, b] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
            f1.frequency.setTargetAtTime(a * pitchShift, now, 0.02);
            f2.frequency.setTargetAtTime(b * pitchShift, now, 0.02);
            vg.gain.setTargetAtTime(R(0.15, 0.6), now, 0.02);
            vg.gain.setTargetAtTime(0.02, now + R(0.07, 0.14), 0.03);
            if (Math.random() < 0.06) pause = Math.floor(R(4, 14)); // end of a sentence
          }
        };
        A.timers.push(setInterval(tick, R(140, 210)));
      }
    }

    // --- keyboards clacking
    { const g = bedGain('keys');
      const hp = new Tone.Filter(1800, 'highpass').connect(g);
      const ns = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } }).connect(hp);
      let burst = 0;
      A.timers.push(setInterval(() => {
        if (!A.beds.keys.level) return;
        if (burst <= 0) { if (Math.random() < 0.08) burst = Math.floor(R(4, 20)); return; }
        burst--;
        try { ns.triggerAttackRelease(0.03, Tone.now() + Math.random() * 0.05, R(0.3, 1)); } catch (e) { }
      }, 95));
    }

    // --- bus: diesel rumble, road noise, rattles
    { const g = bedGain('bus');
      const lp = new Tone.Filter(170, 'lowpass').connect(g);
      const eng = new Tone.Oscillator(40, 'sawtooth').connect(lp).start();
      new Tone.LFO(0.045, 32, 58).connect(eng.frequency).start();
      const road = new Tone.Filter(380, 'lowpass').connect(g);
      const rg = new Tone.Gain(0.9).connect(road);
      new Tone.Noise('brown').connect(rg).start();
      const bp = new Tone.Filter({ type: 'bandpass', frequency: 2600, Q: 2 }).connect(g);
      const rattle = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.02, sustain: 0 } }).connect(bp);
      A.timers.push(setInterval(() => {
        if (A.beds.bus.level && Math.random() < 0.35) for (let i = 0; i < 4; i++) try { rattle.triggerAttackRelease(0.02, Tone.now() + i * 0.04, 0.5); } catch (e) { }
      }, 700));
    }

    // --- waves
    { const g = bedGain('waves');
      const lp = new Tone.Filter(800, 'lowpass');
      const swell = new Tone.Gain(0.2).connect(g);
      new Tone.Noise('pink').connect(lp).start(); lp.connect(swell);
      new Tone.LFO(0.085, 0.04, 0.9).connect(swell.gain).start();
      new Tone.LFO(0.085, 500, 1500).connect(lp.frequency).start();
    }

    // --- elevator muzak: slow jazzy chords
    { const g = bedGain('muzak');
      const syn = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.08, decay: 0.4, sustain: 0.4, release: 1.2 } }).connect(g);
      const prog = [['D4', 'F4', 'A4', 'C5'], ['G3', 'B3', 'D4', 'F4'], ['C4', 'E4', 'G4', 'B4'], ['A3', 'C4', 'E4', 'G4']];
      let i = 0;
      A.timers.push(setInterval(() => { if (A.beds.muzak.level) try { syn.triggerAttackRelease(prog[i++ % 4], 1.6); } catch (e) { } }, 2100));
    }

    // gulls + farts are scheduled one-shots gated by the current scene
    A.beds.gulls = { gain: null }; A.beds.farts = { gain: null };
    const loopGull = () => { if (A.beds.gulls.level) gull(); later(loopGull, R(3500, 9000)); };
    const loopFart = () => { if (A.beds.farts.level) fart(); later(loopFart, R(5000, 14000)); };
    later(loopGull, 2000); later(loopFart, 3000);
  }

  // --- one-shots -------------------------------------------------------------------
  function out(level) { return new Tone.Gain(level).connect(A.master); }

  function fart() {
    if (!A.started) return;
    const dur = R(0.35, 1.6), now = Tone.now();
    const g = out(0);
    const lp = new Tone.Filter(R(300, 520), 'lowpass').connect(g);
    const am = new Tone.Gain(0).connect(lp);
    const osc = new Tone.Oscillator(R(85, 130), 'sawtooth').connect(am).start(now);
    const lfo = new Tone.LFO(R(18, 34), 0, 1).connect(am.gain).start(now);
    osc.frequency.exponentialRampToValueAtTime(R(45, 65), now + dur);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(R(0.5, 0.9), now + 0.04);
    g.gain.setValueAtTime(R(0.4, 0.8), now + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, now + dur);
    osc.stop(now + dur + 0.05); lfo.stop(now + dur + 0.05);
    disposeLater([osc, lfo, am, lp, g], dur * 1000 + 400);
    if (typeof onFart === 'function') onFart();
  }
  function gull() {
    const now = Tone.now(), g = out(0.08);
    const s = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.1 } }).connect(g);
    const n = Math.floor(R(2, 5));
    for (let i = 0; i < n; i++) {
      const t = now + i * 0.22;
      s.triggerAttackRelease(R(1900, 2300), 0.17, t);
      s.frequency.exponentialRampToValueAtTime(R(900, 1200), t + 0.18);
    }
    disposeLater([s, g], n * 250 + 600);
  }
  function blip(freq, dur, type = 'sine', level = 0.15, when = 0) {
    const g = out(level);
    const s = new Tone.Synth({ oscillator: { type }, envelope: { attack: 0.003, decay: dur, sustain: 0, release: 0.05 } }).connect(g);
    s.triggerAttackRelease(freq, dur, Tone.now() + when);
    disposeLater([s, g], (when + dur) * 1000 + 400);
  }
  function noiseBurst(dur, filterFreq, type = 'lowpass', level = 0.5, sweepTo = null) {
    const now = Tone.now(), g = out(0);
    const f = new Tone.Filter(filterFreq, type).connect(g);
    const n = new Tone.Noise('white').connect(f).start(now);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, now + dur);
    g.gain.setValueAtTime(level, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.stop(now + dur + 0.05);
    disposeLater([n, f, g], dur * 1000 + 300);
  }
  const SFX = {
    click: () => blip(880, 0.03, 'square', 0.04),
    ping: () => { blip(1318, 0.12, 'sine', 0.14); blip(1976, 0.2, 'sine', 0.12, 0.1); },
    ring: () => { for (let i = 0; i < 3; i++) { blip(784, 0.12, 'triangle', 0.15, i * 0.5); blip(988, 0.12, 'triangle', 0.15, i * 0.5 + 0.14); } },
    ding: () => blip(1568, 1.1, 'sine', 0.18),
    cash: () => { blip(2093, 0.15, 'square', 0.06); blip(2637, 0.3, 'square', 0.06, 0.12); noiseBurst(0.2, 4000, 'highpass', 0.15); },
    flush: () => noiseBurst(2.2, 300, 'bandpass', 0.6, 2400),
    splash: () => noiseBurst(0.9, 3000, 'lowpass', 0.7, 300),
    gun: () => { noiseBurst(0.25, 2500, 'lowpass', 0.9, 200); blip(60, 0.2, 'sine', 0.5); },
    quack: () => {
      const now = Tone.now(), g = out(0);
      const bp = new Tone.Filter({ type: 'bandpass', frequency: 1150, Q: 3 }).connect(g);
      const o = new Tone.Oscillator(560, 'sawtooth').connect(bp).start(now);
      [0, 0.17].forEach(t => {
        o.frequency.setValueAtTime(R(540, 620), now + t);
        o.frequency.exponentialRampToValueAtTime(R(340, 400), now + t + 0.14);
        g.gain.setValueAtTime(0.0001, now + t);
        g.gain.linearRampToValueAtTime(0.5, now + t + 0.02);
        g.gain.linearRampToValueAtTime(0.0001, now + t + 0.14);
      });
      o.stop(now + 0.4);
      disposeLater([o, bp, g], 700);
    },
    fart,
    // a few syllables of muffled, mumbly "voice" at a person's pitch (Sims-ish, but sadder)
    mumble: (pitch = 160) => {
      const now = Tone.now(), g = out(0), n = 3 + Math.floor(Math.random() * 4);
      const bp = new Tone.Filter({ type: 'bandpass', frequency: 900, Q: 2.5 }).connect(g);
      const o = new Tone.Oscillator(pitch, 'sawtooth').connect(bp).start(now);
      for (let i = 0; i < n; i++) {
        const t = now + i * 0.11;
        o.frequency.setValueAtTime(pitch * R(0.85, 1.25), t);
        bp.frequency.setValueAtTime(R(600, 1500), t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.35, t + 0.02);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.09);
      }
      o.stop(now + n * 0.11 + 0.1);
      disposeLater([o, bp, g], n * 110 + 600);
    },
    zoom: () => noiseBurst(0.35, 500, 'bandpass', 0.22, 2400),
    slam: () => { noiseBurst(0.3, 900, 'lowpass', 0.8, 120); blip(70, 0.25, 'sine', 0.5); },
  };

  function applyMix(fade = 1.5) {
    const mix = MIX[A.scene] || {};
    for (const name in A.beds) {
      const lvl = mix[name] || 0;
      A.beds[name].level = lvl;
      if (A.beds[name].gain) A.beds[name].gain.gain.rampTo(lvl * (BED_GAIN[name] || 0.3), fade);
    }
  }

  return {
    get on() { return A.on; },
    get running() { return hasTone && A.started && Tone.getContext().state === 'running'; },
    // Called on every user gesture until audio is actually running. Mobile browsers
    // only unlock audio on touchend/click (not touchstart/pointerdown), and iOS
    // mutes Web Audio on the silent switch unless an <audio> element is playing.
    start() {
      if (!hasTone) return;
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
        if (!A.silent) {
          A.silent = new window.Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA');
          A.silent.loop = true; A.silent.setAttribute('playsinline', '');
        }
        if (A.silent.paused) A.silent.play().catch(() => { });
        const ctx = Tone.getContext();
        if (ctx.state !== 'running') { Tone.start().catch(() => { }); ctx.rawContext.resume && ctx.rawContext.resume().catch(() => { }); }
        if (!A.started) { build(); A.started = true; applyMix(2); }
      } catch (e) { console.warn('audio unavailable', e); }
    },
    setScene(s) { A.scene = s; if (A.started) applyMix(); },
    toggle() {
      A.on = !A.on;
      localStorage.setItem('pmle_sound', A.on ? 'on' : 'off');
      if (A.started) A.master.gain.rampTo(A.on ? 1 : 0, 0.3);
    },
    sfx(name, arg) { if (A.started && A.on && SFX[name]) try { SFX[name](arg); } catch (e) { } },
  };
})();
