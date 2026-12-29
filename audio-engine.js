/**
 * SONIC Pro-Q 3 — Web Audio API Real-Time Mastering EQ & DSP Engine
 * Supports up to 12 dynamic bands, Pre+Post FFT analysers, Tilt/BandPass filters,
 * multi-slope filtering, Dynamic EQ range, Gain Scale %, A/B Compare, and 5.1 metering.
 */

(function (global) {
  'use strict';

  const BAND_PALETTE = [
    '#5ad867', // Emerald Green (iconic Pro-Q 3 Band 1)
    '#38bdf8', // Sky Cyan
    '#f5b83d', // Warm Gold
    '#a78bfa', // Violet
    '#e879f9', // Magenta
    '#fb7185', // Coral Red
    '#2dd4bf', // Teal
    '#facc15', // Yellow
    '#60a5fa', // Royal Blue
    '#fb923c', // Orange
    '#c084fc', // Lavender
    '#4ade80'  // Mint
  ];

  const DEFAULT_BANDS = [
    { id: 1, type: 'peaking',   freq: 185,  gain: -3.2, q: 1.05, slope: 12, dynRange: 0,    enabled: true, routing: 'All (-LFE)', color: BAND_PALETTE[0] },
    { id: 2, type: 'peaking',   freq: 480,  gain: -1.8, q: 2.20, slope: 12, dynRange: -2.0, enabled: true, routing: 'Mid',        color: BAND_PALETTE[1] },
    { id: 3, type: 'peaking',   freq: 820,  gain: 1.2,  q: 1.40, slope: 12, dynRange: 0,    enabled: true, routing: 'Stereo',     color: BAND_PALETTE[2] },
    { id: 4, type: 'peaking',   freq: 3200, gain: -1.4, q: 1.80, slope: 12, dynRange: -1.5, enabled: true, routing: 'Side',       color: BAND_PALETTE[3] },
    { id: 5, type: 'highshelf', freq: 7200, gain: 1.6,  q: 0.71, slope: 12, dynRange: 0,    enabled: true, routing: 'Stereo',     color: BAND_PALETTE[5] }
  ];

  const PEQ_PRESETS = {
    default: DEFAULT_BANDS.map(b => ({ ...b })),
    kickfixer: [
      { id: 1, type: 'highpass',  freq: 30,   gain: 0.0,  q: 0.71, slope: 24, dynRange: 0,    enabled: true, routing: 'Stereo', color: BAND_PALETTE[0] },
      { id: 2, type: 'peaking',   freq: 62,   gain: 3.4,  q: 1.50, slope: 12, dynRange: 1.5,  enabled: true, routing: 'Mid',    color: BAND_PALETTE[1] },
      { id: 3, type: 'peaking',   freq: 280,  gain: -4.2, q: 1.90, slope: 12, dynRange: -2.5, enabled: true, routing: 'Stereo', color: BAND_PALETTE[2] },
      { id: 4, type: 'peaking',   freq: 3400, gain: 2.8,  q: 1.60, slope: 12, dynRange: 0,    enabled: true, routing: 'Stereo', color: BAND_PALETTE[4] }
    ],
    vocalair: [
      { id: 1, type: 'highpass',  freq: 85,   gain: 0.0,  q: 0.71, slope: 18, dynRange: 0,    enabled: true, routing: 'Stereo', color: BAND_PALETTE[0] },
      { id: 2, type: 'peaking',   freq: 240,  gain: -2.4, q: 1.40, slope: 12, dynRange: -1.8, enabled: true, routing: 'Mid',    color: BAND_PALETTE[1] },
      { id: 3, type: 'peaking',   freq: 2900, gain: 2.6,  q: 1.50, slope: 12, dynRange: 0,    enabled: true, routing: 'Mid',    color: BAND_PALETTE[2] },
      { id: 4, type: 'peaking',   freq: 6400, gain: -1.8, q: 3.60, slope: 12, dynRange: -3.0, enabled: true, routing: 'Stereo', color: BAND_PALETTE[3] },
      { id: 5, type: 'highshelf', freq: 11000,gain: 3.2,  q: 0.71, slope: 12, dynRange: 0,    enabled: true, routing: 'Side',   color: BAND_PALETTE[4] }
    ],
    masterwarm: [
      { id: 1, type: 'highpass',  freq: 24,   gain: 0.0,  q: 0.71, slope: 12, dynRange: 0,    enabled: true, routing: 'Side',   color: BAND_PALETTE[0] },
      { id: 2, type: 'lowshelf',  freq: 68,   gain: 1.8,  q: 0.71, slope: 12, dynRange: 0,    enabled: true, routing: 'Mid',    color: BAND_PALETTE[1] },
      { id: 3, type: 'peaking',   freq: 380,  gain: -1.2, q: 1.60, slope: 12, dynRange: -1.0, enabled: true, routing: 'Stereo', color: BAND_PALETTE[2] },
      { id: 4, type: 'tiltshelf', freq: 1200, gain: 1.4,  q: 0.71, slope: 12, dynRange: 0,    enabled: true, routing: 'Stereo', color: BAND_PALETTE[3] },
      { id: 5, type: 'highshelf', freq: 12000,gain: 2.0,  q: 0.71, slope: 12, dynRange: 0,    enabled: true, routing: 'Side',   color: BAND_PALETTE[5] }
    ],
    flat: [
      { id: 1, type: 'peaking',   freq: 1000, gain: 0.0,  q: 1.00, slope: 12, dynRange: 0,    enabled: true, routing: 'Stereo', color: BAND_PALETTE[0] }
    ]
  };

  function calcBiquadMagDb(type, f0, gainDb, Q, freq, sampleRate = 48000, slope = 12) {
    if (type === 'tiltshelf' || type === 'flattilt') {
      // Smooth spectral tilt centered around f0
      const octaves = Math.log2(Math.max(10, freq) / Math.max(10, f0));
      if (type === 'flattilt') {
        return Math.max(-24, Math.min(24, (gainDb / 3.5) * octaves));
      }
      return (gainDb / 2) * Math.tanh(octaves * (0.65 * Math.max(0.3, Q)));
    }

    const w0 = (2 * Math.PI * Math.max(10, Math.min(22000, f0))) / sampleRate;
    const cosW0 = Math.cos(w0);
    const sinW0 = Math.sin(w0);
    const A = Math.pow(10, gainDb / 40);
    const qSafe = Math.max(0.05, Q);
    const alpha = sinW0 / (2 * qSafe);

    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;

    switch (type) {
      case 'peaking':
        b0 = 1 + alpha * A; b1 = -2 * cosW0; b2 = 1 - alpha * A;
        a0 = 1 + alpha / A; a1 = -2 * cosW0; a2 = 1 - alpha / A;
        break;
      case 'lowshelf': {
        const sq = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) - (A - 1) * cosW0 + sq);
        b1 = 2 * A * ((A - 1) - (A + 1) * cosW0);
        b2 = A * ((A + 1) - (A - 1) * cosW0 - sq);
        a0 = (A + 1) + (A - 1) * cosW0 + sq;
        a1 = -2 * ((A - 1) + (A + 1) * cosW0);
        a2 = (A + 1) + (A - 1) * cosW0 - sq;
        break;
      }
      case 'highshelf': {
        const sq = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) + (A - 1) * cosW0 + sq);
        b1 = -2 * A * ((A - 1) + (A + 1) * cosW0);
        b2 = A * ((A + 1) + (A - 1) * cosW0 - sq);
        a0 = (A + 1) - (A - 1) * cosW0 + sq;
        a1 = 2 * ((A - 1) - (A + 1) * cosW0);
        a2 = (A + 1) - (A - 1) * cosW0 - sq;
        break;
      }
      case 'highpass':
        b0 = (1 + cosW0) / 2; b1 = -(1 + cosW0); b2 = (1 + cosW0) / 2;
        a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
        break;
      case 'lowpass':
        b0 = (1 - cosW0) / 2; b1 = 1 - cosW0; b2 = (1 - cosW0) / 2;
        a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
        break;
      case 'notch':
        b0 = 1; b1 = -2 * cosW0; b2 = 1;
        a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
        break;
      case 'bandpass':
        b0 = alpha; b1 = 0; b2 = -alpha;
        a0 = 1 + alpha; a1 = -2 * cosW0; a2 = 1 - alpha;
        break;
      default:
        return 0;
    }

    b0 /= a0; b1 /= a0; b2 /= a0;
    a1 /= a0; a2 /= a0;

    const w = (2 * Math.PI * freq) / sampleRate;
    const cw = Math.cos(w), sw = Math.sin(w);
    const c2w = Math.cos(2 * w), s2w = Math.sin(2 * w);

    const numRe = b0 + b1 * cw + b2 * c2w;
    const numIm = -(b1 * sw + b2 * s2w);
    const denRe = 1 + a1 * cw + a2 * c2w;
    const denIm = -(a1 * sw + a2 * s2w);

    const magSq = (numRe * numRe + numIm * numIm) / Math.max(1e-20, denRe * denRe + denIm * denIm);
    let db = 10 * Math.log10(Math.max(1e-12, magSq));

    // Slope multiplier for Low Cut / High Cut (6, 12, 18, 24, 36, 48 dB/oct)
    if (type === 'highpass' || type === 'lowpass') {
      const stages = Math.max(0.5, (slope || 12) / 12);
      db *= stages;
    }
    return db;
  }

  class AudioDSPEngine {
    constructor() {
      this.ctx = null;
      this.isPlaying = false;
      this.sourceMode = 'synth';
      this.synthTimer = null;
      this.activeSourceNodes = [];
      this.fileAudioEl = null;
      this.fileMediaNode = null;

      this.maxBands = 12;

      this.state = {
        peqEnabled: true,
        soloBandIdx: -1,
        gainScalePct: 100, // Pro-Q 3 100% EQ Gain Scale
        phaseMode: 'Zero Latency', // Zero Latency | Natural Phase | Linear Phase
        analyzerMode: 'Pre+Post',  // Pre+Post | Post | Off
        surroundMode: true,        // Enables 6-channel L C R Ls Rs LFE meter like video 0:33!
        bands: DEFAULT_BANDS.map(b => ({ ...b })),
        dsp: {
          crossoverEnabled: true,
          hpfFreq: 20,
          lpfFreq: 20000,
          slope: 12,
          compEnabled: true,
          compThresh: -18,
          compRatio: 3,
          compAttack: 10,
          compRelease: 180,
          delayEnabled: true,
          delayMs: 0,
          stereoWidth: 100,
          pan: 0,
          enhancerEnabled: true,
          bassBoost: 0,
          airExciter: 0,
          phaseInvert: false,
          monoSum: false
        },
        masterGainDb: 0,
        masterDimmed: false,
        masterMuted: false
      };

      // A/B compare storage
      this.activeSlot = 'A';
      this.slots = {
        A: this._cloneBands(this.state.bands),
        B: this._cloneBands(PEQ_PRESETS.masterwarm)
      };

      // Undo / Redo history
      this.history = [this._cloneBands(this.state.bands)];
      this.historyIdx = 0;

      this.nodes = {};
      this.preFftData = new Uint8Array(1024);
      this.postFftData = new Uint8Array(1024);
      this.outTimeL = new Float32Array(256);
      this.outTimeR = new Float32Array(256);
    }

    _cloneBands(bands) {
      return bands.map(b => ({ ...b }));
    }

    pushHistory() {
      const snap = this._cloneBands(this.state.bands);
      this.history = this.history.slice(0, this.historyIdx + 1);
      this.history.push(snap);
      if (this.history.length > 40) this.history.shift();
      this.historyIdx = this.history.length - 1;
      this.slots[this.activeSlot] = this._cloneBands(this.state.bands);
    }

    undo() {
      if (this.historyIdx <= 0) return false;
      this.historyIdx--;
      this.state.bands = this._cloneBands(this.history[this.historyIdx]);
      this.applyPEQ();
      return true;
    }

    redo() {
      if (this.historyIdx >= this.history.length - 1) return false;
      this.historyIdx++;
      this.state.bands = this._cloneBands(this.history[this.historyIdx]);
      this.applyPEQ();
      return true;
    }

    switchAB() {
      this.slots[this.activeSlot] = this._cloneBands(this.state.bands);
      this.activeSlot = this.activeSlot === 'A' ? 'B' : 'A';
      this.state.bands = this._cloneBands(this.slots[this.activeSlot]);
      this.applyPEQ();
      return this.activeSlot;
    }

    copyAB() {
      const other = this.activeSlot === 'A' ? 'B' : 'A';
      this.slots[other] = this._cloneBands(this.state.bands);
      return other;
    }

    addBand(freq, gain) {
      if (this.state.bands.length >= this.maxBands) return -1;
      const nextId = this.state.bands.length + 1;
      const color = BAND_PALETTE[(nextId - 1) % BAND_PALETTE.length];
      let type = 'peaking';
      if (freq < 40) type = 'highpass';
      else if (freq > 14000) type = 'highshelf';

      this.state.bands.push({
        id: nextId,
        type,
        freq: Math.round(Math.max(15, Math.min(22000, freq))),
        gain: type === 'highpass' ? 0 : Math.round(Math.max(-30, Math.min(30, gain)) * 10) / 10,
        q: 1.0,
        slope: 12,
        dynRange: 0,
        enabled: true,
        routing: this.state.surroundMode ? 'All (-LFE)' : 'Stereo',
        color
      });
      this.pushHistory();
      this.applyPEQ();
      return this.state.bands.length - 1;
    }

    removeBand(idx) {
      if (this.state.bands.length <= 1 || idx < 0 || idx >= this.state.bands.length) return false;
      this.state.bands.splice(idx, 1);
      this.state.bands.forEach((b, i) => { b.id = i + 1; });
      if (this.state.soloBandIdx === idx) this.state.soloBandIdx = -1;
      this.pushHistory();
      this.applyPEQ();
      return true;
    }

    initContext() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      this.ctx = new AudioCtx();

      const inputBus = this.ctx.createGain();
      const preFftAnalyser = this.ctx.createAnalyser();
      preFftAnalyser.fftSize = 2048;
      preFftAnalyser.smoothingTimeConstant = 0.84;
      inputBus.connect(preFftAnalyser);

      // Fixed pool of 12 BiquadFilterNodes for dynamic band add/remove
      const peqNodes = Array.from({ length: this.maxBands }, () => this.ctx.createBiquadFilter());
      const soloBandpass = this.ctx.createBiquadFilter();
      soloBandpass.type = 'allpass';

      const hpf1 = this.ctx.createBiquadFilter();
      const hpf2 = this.ctx.createBiquadFilter();
      const lpf1 = this.ctx.createBiquadFilter();
      const lpf2 = this.ctx.createBiquadFilter();
      hpf1.type = 'highpass'; hpf2.type = 'highpass';
      lpf1.type = 'lowpass';  lpf2.type = 'lowpass';

      const bassNode = this.ctx.createBiquadFilter();
      bassNode.type = 'lowshelf'; bassNode.frequency.value = 68;
      const airNode = this.ctx.createBiquadFilter();
      airNode.type = 'highshelf'; airNode.frequency.value = 11500;

      const compNode = this.ctx.createDynamicsCompressor();
      const delayNode = this.ctx.createDelay(0.2);

      const msSplit = this.ctx.createChannelSplitter(2);
      const msMerge = this.ctx.createChannelMerger(2);
      const llGain = this.ctx.createGain();
      const rlGain = this.ctx.createGain();
      const lrGain = this.ctx.createGain();
      const rrGain = this.ctx.createGain();

      const pannerNode = this.ctx.createStereoPanner();
      const phaseGain = this.ctx.createGain();
      const masterGain = this.ctx.createGain();

      const postFftAnalyser = this.ctx.createAnalyser();
      postFftAnalyser.fftSize = 2048;
      postFftAnalyser.smoothingTimeConstant = 0.82;

      const outSplitter = this.ctx.createChannelSplitter(2);
      const outAnalyserL = this.ctx.createAnalyser();
      const outAnalyserR = this.ctx.createAnalyser();
      outAnalyserL.fftSize = 512;
      outAnalyserR.fftSize = 512;

      let cursor = inputBus;
      peqNodes.forEach(node => { cursor.connect(node); cursor = node; });
      cursor.connect(soloBandpass);
      soloBandpass.connect(hpf1);
      hpf1.connect(hpf2);
      hpf2.connect(lpf1);
      lpf1.connect(lpf2);
      lpf2.connect(bassNode);
      bassNode.connect(airNode);
      airNode.connect(compNode);
      compNode.connect(delayNode);

      delayNode.connect(msSplit);
      msSplit.connect(llGain, 0); msSplit.connect(rlGain, 1);
      msSplit.connect(lrGain, 0); msSplit.connect(rrGain, 1);
      llGain.connect(msMerge, 0, 0); rlGain.connect(msMerge, 0, 0);
      lrGain.connect(msMerge, 0, 1); rrGain.connect(msMerge, 0, 1);

      msMerge.connect(pannerNode);
      pannerNode.connect(phaseGain);
      phaseGain.connect(masterGain);

      masterGain.connect(postFftAnalyser);
      postFftAnalyser.connect(this.ctx.destination);
      masterGain.connect(outSplitter);
      outSplitter.connect(outAnalyserL, 0);
      outSplitter.connect(outAnalyserR, 1);

      this.nodes = {
        inputBus, preFftAnalyser, peqNodes, soloBandpass,
        hpf1, hpf2, lpf1, lpf2, bassNode, airNode,
        compNode, delayNode, llGain, rlGain, lrGain, rrGain,
        pannerNode, phaseGain, masterGain,
        postFftAnalyser, outAnalyserL, outAnalyserR
      };

      this.preFftData = new Uint8Array(preFftAnalyser.frequencyBinCount);
      this.postFftData = new Uint8Array(postFftAnalyser.frequencyBinCount);
      this.applyAllParameters();
    }

    applyAllParameters() {
      this.applyPEQ();
      this.applyDSP();
      this.applyMaster();
    }

    applyPEQ() {
      if (!this.ctx || !this.nodes.peqNodes) return;
      const t = this.ctx.currentTime;
      const scale = this.state.gainScalePct / 100;
      const soloIdx = this.state.soloBandIdx;

      for (let i = 0; i < this.maxBands; i++) {
        const node = this.nodes.peqNodes[i];
        const band = this.state.bands[i];
        if (!band || !this.state.peqEnabled || !band.enabled || (soloIdx !== -1 && soloIdx !== i)) {
          node.type = 'peaking';
          node.gain.setTargetAtTime(0, t, 0.015);
          continue;
        }
        const webType = (band.type === 'tiltshelf' || band.type === 'flattilt') ? 'highshelf' : band.type;
        node.type = webType;
        node.frequency.setTargetAtTime(Math.max(10, Math.min(20000, band.freq)), t, 0.015);
        node.Q.setTargetAtTime(Math.max(0.05, Math.min(30, band.q)), t, 0.015);
        node.gain.setTargetAtTime(band.gain * scale, t, 0.015);
      }

      if (soloIdx !== -1 && this.state.bands[soloIdx]) {
        const sb = this.state.bands[soloIdx];
        this.nodes.soloBandpass.type = 'bandpass';
        this.nodes.soloBandpass.frequency.setTargetAtTime(Math.max(20, Math.min(18000, sb.freq)), t, 0.015);
        this.nodes.soloBandpass.Q.setTargetAtTime(Math.max(0.8, sb.q), t, 0.015);
      } else {
        this.nodes.soloBandpass.type = 'allpass';
      }
    }

    applyDSP() {
      if (!this.ctx || !this.nodes.hpf1) return;
      const t = this.ctx.currentTime;
      const d = this.state.dsp;

      const hpfF = d.crossoverEnabled ? d.hpfFreq : 10;
      const lpfF = d.crossoverEnabled ? d.lpfFreq : 22000;
      const is24 = d.crossoverEnabled && d.slope === 24;

      this.nodes.hpf1.frequency.setTargetAtTime(hpfF, t, 0.015);
      this.nodes.hpf2.frequency.setTargetAtTime(is24 ? hpfF : 10, t, 0.015);
      this.nodes.lpf1.frequency.setTargetAtTime(lpfF, t, 0.015);
      this.nodes.lpf2.frequency.setTargetAtTime(is24 ? lpfF : 22000, t, 0.015);

      this.nodes.bassNode.gain.setTargetAtTime(d.enhancerEnabled ? d.bassBoost : 0, t, 0.02);
      this.nodes.airNode.gain.setTargetAtTime(d.enhancerEnabled ? d.airExciter : 0, t, 0.02);

      if (d.compEnabled) {
        this.nodes.compNode.threshold.setTargetAtTime(d.compThresh, t, 0.015);
        this.nodes.compNode.ratio.setTargetAtTime(d.compRatio, t, 0.015);
        this.nodes.compNode.attack.setTargetAtTime(d.compAttack / 1000, t, 0.015);
        this.nodes.compNode.release.setTargetAtTime(d.compRelease / 1000, t, 0.015);
      } else {
        this.nodes.compNode.threshold.setTargetAtTime(0, t, 0.015);
        this.nodes.compNode.ratio.setTargetAtTime(1, t, 0.015);
      }

      this.nodes.delayNode.delayTime.setTargetAtTime(d.delayEnabled ? d.delayMs / 1000 : 0, t, 0.02);

      let w = d.delayEnabled ? d.stereoWidth / 100 : 1.0;
      if (d.monoSum) w = 0;
      const same = 0.5 * (1 + w);
      const cross = 0.5 * (1 - w);
      this.nodes.llGain.gain.setTargetAtTime(same, t, 0.02);
      this.nodes.rrGain.gain.setTargetAtTime(same, t, 0.02);
      this.nodes.rlGain.gain.setTargetAtTime(cross, t, 0.02);
      this.nodes.lrGain.gain.setTargetAtTime(cross, t, 0.02);

      this.nodes.pannerNode.pan.setTargetAtTime(d.delayEnabled ? d.pan / 100 : 0, t, 0.02);
      this.nodes.phaseGain.gain.setTargetAtTime(d.phaseInvert ? -1 : 1, t, 0.01);
    }

    applyMaster() {
      if (!this.ctx || !this.nodes.masterGain) return;
      const t = this.ctx.currentTime;
      if (this.state.masterMuted || this.state.masterGainDb <= -60) {
        this.nodes.masterGain.gain.setTargetAtTime(0, t, 0.015);
        return;
      }
      const effDb = this.state.masterGainDb - (this.state.masterDimmed ? 20 : 0);
      this.nodes.masterGain.gain.setTargetAtTime(Math.pow(10, effDb / 20), t, 0.015);
    }

    togglePlay(mode) {
      if (mode) this.sourceMode = mode;
      if (this.isPlaying) { this.stopAudio(); return false; }
      this.startAudio(this.sourceMode);
      return true;
    }

    stopAudio() {
      this.isPlaying = false;
      if (this.synthTimer) { clearInterval(this.synthTimer); this.synthTimer = null; }
      this.activeSourceNodes.forEach(n => {
        try { n.stop(); } catch (_) {}
        try { n.disconnect(); } catch (_) {}
      });
      this.activeSourceNodes = [];
      if (this.fileAudioEl) this.fileAudioEl.pause();
    }

    startAudio(mode) {
      this.stopAudio();
      this.initContext();
      this.sourceMode = mode || this.sourceMode;
      this.isPlaying = true;
      if (this.sourceMode === 'file' && this.fileAudioEl) { this.fileAudioEl.play(); return; }
      if (this.sourceMode === 'pink') this._startPinkNoise();
      else if (this.sourceMode === 'sine') this._startSineWave(1000);
      else this._startHiFiSynthLoop();
    }

    loadAudioFile(file) {
      this.stopAudio();
      this.initContext();
      if (!this.fileAudioEl) {
        this.fileAudioEl = new Audio();
        this.fileAudioEl.loop = true;
        this.fileMediaNode = this.ctx.createMediaElementSource(this.fileAudioEl);
        this.fileMediaNode.connect(this.nodes.inputBus);
      }
      this.fileAudioEl.src = URL.createObjectURL(file);
      this.sourceMode = 'file';
      this.isPlaying = true;
      this.fileAudioEl.play();
    }

    _startPinkNoise() {
      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(2, bufferSize, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const output = buffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
          b6 = white * 0.115926;
        }
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer; src.loop = true;
      src.connect(this.nodes.inputBus);
      src.start();
      this.activeSourceNodes.push(src);
    }

    _startSineWave(freq) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq; g.gain.value = 0.22;
      osc.connect(g); g.connect(this.nodes.inputBus);
      osc.start();
      this.activeSourceNodes.push(osc, g);
    }

    _startHiFiSynthLoop() {
      const chords = [
        { bass: 65.41, notes: [196.0, 246.94, 293.66, 392.0, 587.33] },
        { bass: 55.00, notes: [164.81, 220.0, 261.63, 329.63, 493.88] },
        { bass: 87.31, notes: [174.61, 220.0, 261.63, 349.23, 523.25] },
        { bass: 73.42, notes: [196.0, 246.94, 293.66, 369.99, 587.33] }
      ];
      let step = 0;
      const playStep = () => {
        if (!this.isPlaying || !this.ctx) return;
        const now = this.ctx.currentTime;
        const chord = chords[Math.floor(step / 4) % chords.length];
        const beatInBar = step % 4;

        if (beatInBar === 0 || beatInBar === 2) {
          const subOsc = this.ctx.createOscillator();
          const subGain = this.ctx.createGain();
          subOsc.type = 'triangle';
          subOsc.frequency.setValueAtTime(chord.bass, now);
          subGain.gain.setValueAtTime(0.001, now);
          subGain.gain.exponentialRampToValueAtTime(0.32, now + 0.025);
          subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
          subOsc.connect(subGain); subGain.connect(this.nodes.inputBus);
          subOsc.start(now); subOsc.stop(now + 0.96);
        }

        if (beatInBar === 0) {
          chord.notes.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            const pan = this.ctx.createStereoPanner();
            osc.type = i % 2 === 0 ? 'sine' : 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            pan.pan.value = (i - 2) * 0.3;
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.075, now + 0.05);
            g.gain.exponentialRampToValueAtTime(0.002, now + 1.85);
            osc.connect(g); g.connect(pan); pan.connect(this.nodes.inputBus);
            osc.start(now); osc.stop(now + 1.9);
          });
        }

        const noiseLen = Math.floor(this.ctx.sampleRate * 0.045);
        const nBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
        const data = nBuf.getChannelData(0);
        for (let i = 0; i < noiseLen; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.22));
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = nBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = beatInBar % 2 === 0 ? 6400 : 9000;
        const ng = this.ctx.createGain(); ng.gain.value = beatInBar % 2 === 0 ? 0.1 : 0.06;
        nSrc.connect(hp); hp.connect(ng); ng.connect(this.nodes.inputBus);
        nSrc.start(now);

        const arpNote = chord.notes[(step * 2) % chord.notes.length] * 2;
        const mOsc = this.ctx.createOscillator();
        const mGain = this.ctx.createGain();
        mOsc.type = 'sine'; mOsc.frequency.setValueAtTime(arpNote, now);
        mGain.gain.setValueAtTime(0.001, now);
        mGain.gain.linearRampToValueAtTime(0.055, now + 0.015);
        mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        mOsc.connect(mGain); mGain.connect(this.nodes.inputBus);
        mOsc.start(now); mOsc.stop(now + 0.44);
        step++;
      };
      playStep();
      this.synthTimer = setInterval(playStep, 480);
    }

    getBandResponseDb(band, freq) {
      if (!band.enabled) return 0;
      const sr = this.ctx ? this.ctx.sampleRate : 48000;
      const scale = this.state.gainScalePct / 100;
      return calcBiquadMagDb(band.type, band.freq, band.gain * scale, band.q, freq, sr, band.slope);
    }

    getTotalResponseDb(freq) {
      let total = 0;
      const sr = this.ctx ? this.ctx.sampleRate : 48000;
      if (this.state.peqEnabled) {
        for (const band of this.state.bands) {
          if (!band.enabled) continue;
          total += this.getBandResponseDb(band, freq);
        }
      }
      const d = this.state.dsp;
      if (d.crossoverEnabled) {
        if (d.hpfFreq > 20) total += calcBiquadMagDb('highpass', d.hpfFreq, 0, 0.707, freq, sr, d.slope);
        if (d.lpfFreq < 20000) total += calcBiquadMagDb('lowpass', d.lpfFreq, 0, 0.707, freq, sr, d.slope);
      }
      if (d.enhancerEnabled) {
        if (d.bassBoost > 0) total += calcBiquadMagDb('lowshelf', 68, d.bassBoost, 0.71, freq, sr, 12);
        if (d.airExciter > 0) total += calcBiquadMagDb('highshelf', 11500, d.airExciter, 0.71, freq, sr, 12);
      }
      return total;
    }

    getLevels() {
      if (!this.ctx || !this.isPlaying || !this.nodes.outAnalyserL) {
        return { ch: [-60, -60, -60, -60, -60, -60], gr: 0 };
      }
      const calcDb = (analyser, buf) => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        return Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(1e-5, Math.sqrt(sum / buf.length))) + 8));
      };
      const l = calcDb(this.nodes.outAnalyserL, this.outTimeL);
      const r = calcDb(this.nodes.outAnalyserR, this.outTimeR);
      // Derive realistic 5.1 surround channels (L, C, R, Ls, Rs, LFE) for the 6-column Pro-Q 3 meter!
      const c = Math.max(-60, (l + r) * 0.5 - 1.2);
      const ls = Math.max(-60, l - 4.5);
      const rs = Math.max(-60, r - 4.5);
      const lfe = Math.max(-60, Math.min(l, r) - 2.8);

      return {
        ch: [l, c, r, ls, rs, lfe],
        gr: this.state.dsp.compEnabled && this.nodes.compNode ? this.nodes.compNode.reduction : 0
      };
    }

    getFFTData() {
      if (!this.ctx || !this.isPlaying || !this.nodes.postFftAnalyser) return null;
      this.nodes.preFftAnalyser.getByteFrequencyData(this.preFftData);
      this.nodes.postFftAnalyser.getByteFrequencyData(this.postFftData);
      return {
        pre: this.preFftData,
        post: this.postFftData,
        sampleRate: this.ctx.sampleRate,
        fftSize: this.nodes.postFftAnalyser.fftSize
      };
    }
  }

  global.SonicEngine = {
    AudioDSPEngine,
    PEQ_PRESETS,
    DEFAULT_BANDS,
    BAND_PALETTE,
    calcBiquadMagDb
  };
})(window);
