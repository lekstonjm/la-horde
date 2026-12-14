// Petits effets sonores synthétisés (aucun fichier audio à charger).
let ac = null;
let noiseBuf = null;
let muted = false;
const last = {};

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function toggleMute() { muted = !muted; return muted; }

function tone(freq, dur, type = 'square', vol = 0.06, slide = 0) {
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur);
}

function noise(dur, vol = 0.1, freq = 800) {
  const t = ac.currentTime;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(60, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(ac.destination);
  s.start(t);
  s.stop(t + dur);
}

// Limite la fréquence d'un même son pour éviter la bouillie sonore.
const MIN_GAP = { hit: 0.05, kill: 0.06, slash: 0.08, spit: 0.1, minigun: 0.06, doorHit: 0.15, boom: 0.05, select: 0.05 };

export function sfx(name) {
  if (!ac || muted) return;
  const now = ac.currentTime;
  if (MIN_GAP[name] && last[name] && now - last[name] < MIN_GAP[name]) return;
  last[name] = now;
  switch (name) {
    case 'slash': noise(0.07, 0.05, 3000); break;
    case 'hit': tone(140, 0.06, 'square', 0.03, -60); break;
    case 'kill': noise(0.12, 0.06, 1200); break;
    case 'boom': noise(0.5, 0.25, 900); tone(80, 0.4, 'sawtooth', 0.08, -50); break;
    case 'portal': tone(110, 0.35, 'sawtooth', 0.05, 220); break;
    case 'load': tone(330, 0.08, 'square', 0.04, -100); break;
    case 'collapse': tone(220, 0.5, 'sawtooth', 0.05, -180); break;
    case 'break': noise(0.4, 0.18, 2000); tone(60, 0.4, 'square', 0.06, -30); break;
    case 'fire': tone(600, 0.15, 'sawtooth', 0.03, -450); break;
    case 'zap': tone(1200, 0.12, 'square', 0.03, -900); break;
    case 'whirl': noise(0.25, 0.08, 4000); break;
    case 'spit': tone(300, 0.1, 'triangle', 0.04, -200); break;
    case 'heroHurt': tone(90, 0.08, 'square', 0.04); break;
    case 'level': tone(440, 0.1, 'square', 0.05); setTimeout(() => tone(660, 0.15, 'square', 0.05), 90); break;
    case 'heroDie': tone(300, 0.9, 'sawtooth', 0.08, -260); noise(0.8, 0.2, 1500); break;
    case 'unlock': tone(150, 0.2, 'sawtooth', 0.06); setTimeout(() => tone(100, 0.4, 'sawtooth', 0.06), 150); break;
    case 'door': tone(70, 0.5, 'square', 0.07, 40); noise(0.4, 0.08, 500); break;
    case 'deny': tone(120, 0.12, 'square', 0.04); break;
    case 'shotgun': noise(0.18, 0.16, 2500); tone(90, 0.12, 'square', 0.05, -40); break;
    case 'minigun': noise(0.04, 0.06, 4000); break;
    case 'grenade': tone(500, 0.1, 'triangle', 0.03, -200); break;
    case 'rocket': noise(0.3, 0.07, 1500); tone(200, 0.3, 'sawtooth', 0.03, -120); break;
    case 'plasma': tone(150, 0.6, 'sawtooth', 0.08, 900); break;
    case 'doorHit': tone(70, 0.06, 'square', 0.04); noise(0.05, 0.05, 600); break;
    case 'doorBreak': noise(0.6, 0.25, 1200); tone(50, 0.5, 'square', 0.08, -20); break;
    case 'convert': tone(200, 0.5, 'sawtooth', 0.05, -150); tone(203, 0.5, 'square', 0.03, -140); break;
    case 'soul': tone(800, 0.3, 'sine', 0.05, -600); break;
    case 'ritual': tone(55, 1.5, 'sawtooth', 0.1, 30); noise(1.2, 0.15, 400); break;
    case 'roar': tone(80, 0.8, 'sawtooth', 0.1, -40); noise(0.7, 0.15, 700); break;
    case 'select': tone(900, 0.04, 'square', 0.02); break;
    case 'order': tone(600, 0.06, 'square', 0.03, 200); break;
    case 'potion': tone(500, 0.2, 'sine', 0.05, 400); break;
  }
}
