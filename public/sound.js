// Every sound is made here from scratch. The voice is one that already lives on this laptop.

let audio = null, speaker = null, noise = null;
let on = localStorage.getItem("sound") !== "off";

/** Browsers only allow sound after a click, so this is called from one. */
export function wake() {
  if (!audio) {
    audio = new AudioContext();
    speaker = audio.createDynamicsCompressor();
    speaker.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
  }
  audio.resume();
}

export const isOn = () => on;
export function toggle() {
  on = !on;
  localStorage.setItem("sound", on ? "on" : "off");
  if (!on) globalThis.speechSynthesis?.cancel();
}

/** Loud at once, then dying away. */
function fade(source, after, lasts, loud) {
  const at = audio.currentTime + after, volume = audio.createGain();
  volume.gain.setValueAtTime(0, at);
  volume.gain.linearRampToValueAtTime(loud, at + 0.006);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
  source.connect(volume).connect(speaker);
  source.start(at);
  source.stop(at + lasts);
}

function tone(pitch, { after = 0, lasts = 0.2, loud = 0.15, shape = "sine", to = pitch } = {}) {
  if (!on || !audio) return;
  const wave = audio.createOscillator(), at = audio.currentTime + after;
  wave.type = shape;
  wave.frequency.setValueAtTime(pitch, at);
  wave.frequency.exponentialRampToValueAtTime(to, at + lasts);
  fade(wave, after, lasts, loud);
}

function hiss(pitch, { after = 0, lasts = 0.06, loud = 0.2, narrow = 1 } = {}) {
  if (!on || !audio) return;
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
  source.buffer = noise;
  source.loop = true;
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  filter.Q.value = narrow;
  source.connect(filter);
  filter.start = (at) => source.start(at, Math.random());
  filter.stop = (at) => source.stop(at);
  fade(filter, after, lasts, loud);
}

export const sound = {
  tick: (high) => hiss(high ? 3400 : 2500, { lasts: 0.04, loud: 1.6, narrow: 7 }),
  deal: () => { for (let i = 0; i < 7; i++) hiss(1700 + 600 * Math.random(), { after: 0.045 * i, lasts: 0.08, loud: 0.3 }); },
  turn: () => hiss(2600, { lasts: 0.12, loud: 0.5 }),
  star: () => tone(1175, { lasts: 0.6, loud: 0.2 }),
  heart: () => { tone(66, { to: 42, lasts: 0.17, loud: 0.6 }); tone(58, { to: 38, after: 0.24, lasts: 0.2, loud: 0.45 }); },
  lamp: (i) => tone([392, 440, 494, 523][i], { lasts: 0.5, loud: 0.6, shape: "triangle" }),
  lock: () => { hiss(1500, { lasts: 0.06, loud: 1.3, narrow: 3 }); tone(170, { to: 90, lasts: 0.12, loud: 0.8, shape: "triangle" }); },
  drum: (seconds) => { for (let t = 0; t < seconds; t += 0.05) hiss(190, { after: t, lasts: 0.09, loud: 0.3 + (1.2 * t) / seconds, narrow: 1.5 }); },
  reveal: () => {
    [262, 330, 392, 523, 659].forEach((p, i) => tone(p, { after: 0.055 * i, lasts: 1.9, loud: 0.09, shape: "triangle" }));
    hiss(6500, { lasts: 1.4, loud: 0.07 });
  },
  vanish: () => tone(740, { to: 1480, lasts: 0.18, loud: 0.3 }),
  chosen: () => { tone(523, { lasts: 0.3, loud: 0.2, shape: "triangle" }); tone(784, { after: 0.09, lasts: 0.7, loud: 0.2, shape: "triangle" }); },
  curtain: () => { hiss(420, { lasts: 0.9, loud: 1.1, narrow: 0.7 }); hiss(1300, { after: 0.12, lasts: 0.7, loud: 0.25, narrow: 0.6 }); },
  dust: (i) => { hiss(2300 + 160 * i, { lasts: 0.22, loud: 0.75, narrow: 1.4 }); tone(330 * 1.06 ** i, { lasts: 0.16, loud: 0.12, shape: "triangle" }); },
  no: () => tone(196, { to: 104, lasts: 0.6, loud: 0.6, shape: "triangle" }),
};

/** Only voices on this laptop. The others send every word to a server. */
function voice() {
  const mine = speechSynthesis.getVoices().filter((v) => v.localService && /^en/i.test(v.lang));
  return ["Mark", "David", "George", "Ravi"].map((name) => mine.find((v) => v.name.includes(name))).find(Boolean) || mine[0];
}

/** Says something aloud, or falls silent if there is nothing to say. Resolves when it has finished. */
export function speak(text) {
  const engine = globalThis.speechSynthesis;
  engine?.cancel();
  const who = on && text && engine && voice();
  if (!who) return Promise.resolve();
  const line = new SpeechSynthesisUtterance(text);
  Object.assign(line, { voice: who, lang: who.lang, pitch: 0.75, rate: 0.98 });
  return new Promise((done) => {
    line.onend = line.onerror = done;
    setTimeout(done, 1500 + 95 * text.length); // some browsers forget to say they have finished
    engine.speak(line);
  });
}
globalThis.speechSynthesis?.getVoices(); // the list only loads once someone asks for it
