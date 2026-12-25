// All sound is synthesised: a cathedral reverb, a generative score that thickens with tension, and glassy effects tuned to the current chord.
const SND = (() => {
  let ac, master, wet, mus, sfxG, filt, noiseBuf, timer, step = 0, next = 0;
  const S = { on: true, music: true, act: 0, tension: 0, boss: false, zone: false, menu: true, beat: 0, beats: [] };
  const KEYS = [
    { bpm: 92, root: 38, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]] },
    { bpm: 100, root: 40, prog: [[0, 3, 7], [5, 8, 12], [-4, 0, 3], [-2, 2, 5]] },
    { bpm: 108, root: 36, prog: [[0, 3, 7], [1, 5, 8], [-4, 0, 3], [-5, -1, 2]] },
    { bpm: 118, root: 37, prog: [[0, 3, 7], [-1, 3, 6], [-4, 0, 3], [1, 5, 8]] }];
  const f = m => 440 * 2 ** ((m - 69) / 12);
  const key = () => KEYS[S.act % 4];
  const chord = () => key().prog[Math.floor(step / 32) % 4];
  function start() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ac.destination);
    master = ac.createGain(); master.gain.value = S.on ? .8 : 0; master.connect(comp);
    const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.8; }
    const cv = ac.createConvolver(); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = .34; wet.connect(cv); cv.connect(master);
    filt = ac.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 9000; filt.connect(master); filt.connect(wet);
    mus = ac.createGain(); mus.gain.value = S.music ? .5 : 0; mus.connect(filt);
    sfxG = ac.createGain(); sfxG.gain.value = .75; sfxG.connect(master); sfxG.connect(wet);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    next = ac.currentTime + .1; timer = setInterval(sched, 60);
  }
  function tone(type, fr, t, d, g, out = sfxG, o = {}) {
    if (!ac) return; const x = ac.createOscillator(), a = ac.createGain(); x.type = type; x.frequency.setValueAtTime(fr, t); if (o.to) x.frequency.exponentialRampToValueAtTime(o.to, t + d); if (o.det) x.detune.value = o.det;
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + (o.at || .004)); a.gain.exponentialRampToValueAtTime(.0001, t + d);
    let n = x; if (o.lp) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(o.lp, t); if (o.lpTo) l.frequency.exponentialRampToValueAtTime(o.lpTo, t + d); l.Q.value = o.q || 1; x.connect(l); n = l; }
    n.connect(a); a.connect(out); x.start(t); x.stop(t + d + .05);
  }
  function noise(t, d, g, type, fr, out = sfxG, to) {
    if (!ac) return; const s = ac.createBufferSource(), l = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noiseBuf; l.type = type; l.frequency.setValueAtTime(fr, t); if (to) l.frequency.exponentialRampToValueAtTime(to, t + d); l.Q.value = .8;
    a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(l); l.connect(a); a.connect(out); s.start(t, Math.random() * .5, d + .05);
  }
  const bell = (m, t, g, d = 1.6, out) => { tone('sine', f(m), t, d, g, out); tone('sine', f(m) * 2.76, t, d * .5, g * .35, out); tone('sine', f(m) * 5.4, t, d * .22, g * .18, out); };
  function sched() {
    if (!ac || ac.state !== 'running') return; if (next < ac.currentTime - .3) next = ac.currentTime + .05;
    while (next < ac.currentTime + .18) {
      const k = key(), sp = 60 / k.bpm / 4 * (S.zone ? 1.5 : 1), c = chord(), s16 = step % 16, r = k.root, x = S.menu ? 0 : S.boss ? Math.max(.75, S.tension) : S.tension;
      if (S.music) {
        if (step % 32 === 0) for (const n of c) { tone('sawtooth', f(r + 12 + n), next, sp * 34, .05, mus, { at: .5, lp: 500 + x * 900, det: 6 }); tone('sawtooth', f(r + 24 + n), next, sp * 34, .03, mus, { at: .7, lp: 700 + x * 1200, det: -7 }); }
        const pat = [0, 1, 2, 1, 3, 2, 1, 2]; if (s16 % 2 === 0 || x > .5) { const i = pat[(step >> (x > .5 ? 0 : 1)) % 8], m = r + 36 + (i === 3 ? c[0] + 12 : c[i]); if (Math.random() < .55 + x * .4) bell(m + (S.zone ? 12 : 0), next, .035 + .02 * Math.random(), 1.1, mus); }
        if (!S.menu && !S.zone) {
          if (s16 % 4 === 0 && (x > .15 || s16 % 8 === 0)) { tone('sine', 120, next, .22, .55, mus, { to: 38 }); }
          if (x > .3 && s16 % 8 === 4) noise(next, .14, .22, 'bandpass', 1800, mus);
          if (x > .22 && s16 % 2 === (x > .7 ? 0 : 0)) noise(next, .035, s16 % 4 === 2 ? .12 : .05, 'highpass', 8000, mus);
          if (x > .1 && [0, 3, 6, 8, 11, 14].includes(s16)) tone('sawtooth', f(r - (s16 === 14 ? 0 : 0) + c[0]), next, sp * 2.2, .16, mus, { lp: 300 + x * 900, lpTo: 90, q: 6 });
        } else if (s16 === 0) tone('sine', f(r), next, sp * 14, .14, mus, { at: .2 });
        if (S.boss && step % 64 === 0) bell(r + 12, next, .16, 4, mus);
      }
      if (s16 % 4 === 0) S.beats.push(next);
      next += sp; step++;
    }
  }
  const now = () => ac ? ac.currentTime : 0;
  const scale = i => { const c = chord(), n = ((i % 3) + 3) % 3; return key().root + 36 + c[n] + 12 * Math.floor(i / 3); };
  const glass = (g = 1) => { const t = now(); noise(t, .3 * g, .22 * g, 'highpass', 3800); for (let i = 0; i < 5 * g; i++) tone('sine', 2200 + Math.random() * 4800, t + Math.random() * .18, .12 + Math.random() * .25, .035); };
  const fx = {
    move() { tone('triangle', f(scale(3)), now(), .05, .05); }, rot() { bell(scale(3 + (Math.random() * 4 | 0)), now(), .055, .5); }, hold() { bell(scale(1), now(), .08, .4); bell(scale(4), now() + .05, .06, .4); },
    lock() { tone('sine', 150, now(), .12, .3, sfxG, { to: 55 }); noise(now(), .05, .1, 'bandpass', 900); }, hard() { tone('sine', 210, now(), .2, .5, sfxG, { to: 40 }); noise(now(), .12, .2, 'lowpass', 1400); },
    clear(n, combo) { const t = now(); glass(.6 + n * .35); for (let i = 0; i < 2 + n; i++) bell(scale(i + 2 + Math.min(9, combo)), t + i * .055, .12, 1.6); if (n > 3) { tone('sawtooth', f(key().root), t, 1.2, .28, sfxG, { lp: 2400, lpTo: 100 }); noise(t, .8, .25, 'lowpass', 3000, sfxG, 100); } },
    tick(i) { bell(scale(4 + i), now(), .07, .35); }, hit(b) { tone('square', 170, now(), .16, .12, sfxG, { to: 50, lp: 900 }); noise(now(), b ? .3 : .12, .2, 'lowpass', 1800, sfxG, 200); },
    attack() { const t = now(); tone('sawtooth', 90, t, .5, .3, sfxG, { to: 45, lp: 700 }); tone('sawtooth', 95, t, .5, .22, sfxG, { to: 41, lp: 600 }); noise(t, .35, .2, 'lowpass', 700); },
    warn() { bell(key().root + 13, now(), .12, .7); }, coin() { const t = now(); tone('square', 1318, t, .06, .04); tone('square', 1760, t + .06, .16, .04); }, ui() { bell(scale(5), now(), .06, .3); }, no() { tone('square', 130, now(), .14, .07, sfxG, { lp: 600 }); },
    die() { const t = now(); glass(3); for (let i = 0; i < 6; i++) bell(scale(8 - i), t + i * .1, .12, 2.4); tone('sine', 90, t, 1.2, .5, sfxG, { to: 28 }); }, over() { const t = now(); glass(2); [0, -1, -3, -7].forEach((n, i) => bell(key().root + 24 + n, t + i * .35, .2, 3)); },
    relic() { const t = now(); [0, 2, 4, 6, 8].forEach((n, i) => bell(scale(n + 2), t + i * .07, .11, 1.8)); }, zone() { const t = now(); noise(t, 1.1, .3, 'bandpass', 300, sfxG, 6000); bell(scale(9), t + .2, .2, 4); }, zoneTick(n) { bell(scale(2 + n), now(), .16, 1.5); },
    blast() { const t = now(); glass(3.5); tone('sine', 160, t, 1.6, .7, sfxG, { to: 24 }); for (let i = 0; i < 9; i++) bell(scale(i + 2), t + i * .04, .13, 3); }, hurt() { const t = now(); glass(2); tone('sawtooth', 220, t, .7, .3, sfxG, { to: 40, lp: 1200 }); }, zap() { noise(now(), .2, .25, 'bandpass', 3200, sfxG, 700); tone('sawtooth', 900, now(), .16, .1, sfxG, { to: 90 }); }
  };
  const api = { S, start, set() { if (!ac) return; const t = ac.currentTime; master.gain.setTargetAtTime(S.on ? .8 : 0, t, .05); mus.gain.setTargetAtTime(S.music ? .5 : 0, t, .1); filt.frequency.setTargetAtTime(S.zone ? 900 : 9000, t, .25); }, poll() { if (!ac) return false; let b = false; while (S.beats.length && S.beats[0] <= ac.currentTime) { S.beats.shift(); b = true; } return b; }, get live() { return !!ac && ac.state === 'running'; }, suspend() { ac && ac.suspend().catch(() => {}); }, resume() { ac && ac.resume().catch(() => {}); } };
  for (const k in fx) api[k] = (...a) => { if (ac && S.on) try { fx[k](...a); } catch {} };
  return api;
})();
