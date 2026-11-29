/**
 * Prozedurale Web-Audio-Engine (ohne externe Audiodateien, ideal für GitHub Pages):
 * - Dezenter Höhenwind & entfernte Schlucht-Atmosphäre
 * - Leises Metallknarzen des Stahlseils bei jedem Schritt
 * - Flügelschlag- & Wind-Vorbeiflug-Sound für den Vogel bei Schritt 5
 * - Ruhiger, warmer Bestätigungsakkord am Ziel (Schritt 10)
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.windGain = null;
    this.windFilterLow = null;
    this.windFilterHigh = null;
    this.noiseBuffer = null;
    this.running = false;
  }

  /**
   * Muss innerhalb einer Nutzer-Interaktion (z. B. Klick auf „In VR starten“) aufgerufen werden.
   */
  init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this._createPinkNoiseBuffer(3.5);
      this._setupAmbientWind();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.running = true;
    this.setWindExposure(0.15);
  }

  muteAmbient() {
    if (!this.ctx || !this.windGain) return;
    const now = this.ctx.currentTime;
    this.windGain.gain.cancelScheduledValues(now);
    this.windGain.gain.setTargetAtTime(0.0, now, 0.25);
    this.running = false;
  }

  /**
   * Passt die Intensität des Höhenwinds sanft an die Position auf dem Seil an (0 = Dach, 1 = Mitte).
   */
  setWindExposure(exposure01) {
    if (!this.ctx || !this.windGain || !this.running) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, exposure01));
    const targetGain = 0.14 + clamped * 0.16;
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.35);

    if (this.windFilterHigh) {
      this.windFilterHigh.frequency.setTargetAtTime(520 + clamped * 440, now, 0.4);
    }
  }

  /**
   * Leises Metallknarzen + dumpfer Seilimpuls beim Schritt vorwärts.
   */
  playCableCreak(stepIndex = 1) {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;

    // 1. Subtiles metallisches Seilknarzen (zwei leicht verstimmte Bandpass-Oszillatoren)
    const baseFreq = 195 + (stepIndex % 3) * 18 + (Math.random() * 14 - 7);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq, now);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.86, now + 0.24);
    osc2.frequency.setValueAtTime(baseFreq * 1.51, now);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 1.32, now + 0.24);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760, now);
    bp.Q.value = 6.5;

    const creakGain = this.ctx.createGain();
    creakGain.gain.setValueAtTime(0.0001, now);
    creakGain.gain.linearRampToValueAtTime(0.055, now + 0.045);
    creakGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(creakGain);
    creakGain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.3);
    osc2.stop(now + 0.3);

    // 2. Sanfter mechanischer Seil-Ton (gedämpfter tiefer Impuls)
    const thudOsc = this.ctx.createOscillator();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(98, now);
    thudOsc.frequency.exponentialRampToValueAtTime(52, now + 0.12);

    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.16);
  }

  /**
   * Realistischer, dezenter Flügelschlag- und Wind-Vorbeiflug-Sound für den Vogel bei Schritt 5.
   */
  playBirdFlyby(durationSec = 4.2) {
    if (!this.ctx || !this.running || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    const outNode = panner || this.masterGain;
    if (panner) {
      panner.pan.setValueAtTime(-0.85, now);
      panner.pan.linearRampToValueAtTime(0.85, now + durationSec);
      panner.connect(this.masterGain);
    }

    // 1. Leises Luft-Vorbeirauschen (Whoosh)
    const whooshSrc = this.ctx.createBufferSource();
    whooshSrc.buffer = this.noiseBuffer;
    whooshSrc.loop = true;

    const whooshFilter = this.ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.setValueAtTime(340, now);
    whooshFilter.frequency.linearRampToValueAtTime(880, now + durationSec * 0.48);
    whooshFilter.frequency.linearRampToValueAtTime(320, now + durationSec);
    whooshFilter.Q.value = 1.6;

    const whooshGain = this.ctx.createGain();
    whooshGain.gain.setValueAtTime(0.0001, now);
    whooshGain.gain.linearRampToValueAtTime(0.11, now + durationSec * 0.45);
    whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    whooshSrc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(outNode);
    whooshSrc.start(now);
    whooshSrc.stop(now + durationSec + 0.05);

    // 2. Rhythmische weiche Flügelschläge (~6.5 Hz, am lautesten in der Mitte des Vorbeiflugs)
    const flapCount = 15;
    for (let i = 0; i < flapCount; i++) {
      const tNorm = i / (flapCount - 1);
      const t = now + 0.25 + tNorm * (durationSec - 0.8);
      const proximity = Math.sin(tNorm * Math.PI); // 0..1..0

      const flapSrc = this.ctx.createBufferSource();
      flapSrc.buffer = this.noiseBuffer;

      const flapFilter = this.ctx.createBiquadFilter();
      flapFilter.type = 'bandpass';
      flapFilter.frequency.setValueAtTime(260 + proximity * 220, t);
      flapFilter.Q.value = 2.2;

      const flapGain = this.ctx.createGain();
      const peak = 0.02 + proximity * 0.14;
      flapGain.gain.setValueAtTime(0.0001, t);
      flapGain.gain.linearRampToValueAtTime(peak, t + 0.045);
      flapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.145);

      flapSrc.connect(flapFilter);
      flapFilter.connect(flapGain);
      flapGain.connect(outNode);
      flapSrc.start(t, Math.random() * 1.5, 0.16);
    }
  }

  /**
   * Ruhiger, entspannender Bestätigungston beim Erreichen der Zielplattform (Schritt 10).
   */
  playGoalChime() {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;

    // Warmer C-Dur-9 Akkord (C5, E5, G5, D6) sanft arpeggiert
    const notes = [523.25, 659.25, 783.99, 1174.66];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.085 / (1 + idx * 0.18), start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.4);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);

      osc.start(start);
      osc.stop(start + 2.5);
    });
  }

  /**
   * Kurzes, sanftes Feedback beim Rezentrieren.
   */
  playRecenterTick() {
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.09);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  _setupAmbientWind() {
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;
    this.windGain.connect(this.masterGain);

    // Schicht 1: Tiefer Häuserschlucht-Wind
    const srcLow = this.ctx.createBufferSource();
    srcLow.buffer = this.noiseBuffer;
    srcLow.loop = true;

    this.windFilterLow = this.ctx.createBiquadFilter();
    this.windFilterLow.type = 'bandpass';
    this.windFilterLow.frequency.value = 175;
    this.windFilterLow.Q.value = 1.8;

    const lfoLow = this.ctx.createOscillator();
    lfoLow.type = 'sine';
    lfoLow.frequency.value = 0.14;
    const lfoLowGain = this.ctx.createGain();
    lfoLowGain.gain.value = 65;
    lfoLow.connect(lfoLowGain);
    lfoLowGain.connect(this.windFilterLow.frequency);

    const layerLowGain = this.ctx.createGain();
    layerLowGain.gain.value = 0.65;

    srcLow.connect(this.windFilterLow);
    this.windFilterLow.connect(layerLowGain);
    layerLowGain.connect(this.windGain);

    // Schicht 2: Luftige Höhenbrise
    const srcHigh = this.ctx.createBufferSource();
    srcHigh.buffer = this.noiseBuffer;
    srcHigh.loop = true;

    this.windFilterHigh = this.ctx.createBiquadFilter();
    this.windFilterHigh.type = 'bandpass';
    this.windFilterHigh.frequency.value = 640;
    this.windFilterHigh.Q.value = 2.6;

    const lfoHigh = this.ctx.createOscillator();
    lfoHigh.type = 'sine';
    lfoHigh.frequency.value = 0.09;
    const lfoHighGain = this.ctx.createGain();
    lfoHighGain.gain.value = 180;
    lfoHigh.connect(lfoHighGain);
    lfoHighGain.connect(this.windFilterHigh.frequency);

    const layerHighGain = this.ctx.createGain();
    layerHighGain.gain.value = 0.28;

    srcHigh.connect(this.windFilterHigh);
    this.windFilterHigh.connect(layerHighGain);
    layerHighGain.connect(this.windGain);

    srcLow.start();
    srcHigh.start();
    lfoLow.start();
    lfoHigh.start();
  }

  _createPinkNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const out = buffer.getChannelData(0);

    // Paul Kellet Pink-Noise-Approximation
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }
    return buffer;
  }
}
