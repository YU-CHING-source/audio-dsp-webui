/**
 * SonicFilter Pro-Q 3 — Interactive Mastering EQ Canvas, Floating 3-Knob Metallic HUD,
 * Dynamic EQ Range, Pre+Post Dual FFT Spectrum, and 5.1 Surround / M-S Routing Popover.
 */

(function (global) {
  'use strict';

  const MIN_FREQ = 10;
  const MAX_FREQ = 30000;
  const LOG_MIN = Math.log10(MIN_FREQ);
  const LOG_MAX = Math.log10(MAX_FREQ);

  const SHAPE_LABELS = {
    peaking: '∧ Bell',
    lowshelf: '⟋ Low Shelf',
    highshelf: '⟍ High Shelf',
    highpass: '⌈ Low Cut',
    lowpass: '⌉ High Cut',
    notch: '∨ Notch',
    bandpass: '∩ Band Pass',
    tiltshelf: '∿ Tilt Shelf',
    flattilt: '╱ Flat Tilt'
  };

  const SLOPES = [6, 12, 18, 24, 36, 48];
  const DB_RANGES = [6, 12, 30];
  const DYN_PRESETS = [0, -2.5, -5.0, 2.5, 5.0];

  function formatFreq(hz) {
    if (hz >= 1000) return (hz / 1000).toFixed(hz >= 10000 ? 1 : 2) + ' kHz';
    return Math.round(hz) + ' Hz';
  }

  function styleRangeFill(el, color) {
    if (!el) return;
    const min = parseFloat(el.min);
    const max = parseFloat(el.max);
    const val = parseFloat(el.value);
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    el.style.background = `linear-gradient(90deg, ${color} 0%, ${color} ${pct}%, #272834 ${pct}%, #272834 100%)`;
  }

  class PEQController {
    constructor(engine, onStateChange, onNotify) {
      this.engine = engine;
      this.onStateChange = onStateChange || (() => {});
      this.onNotify = onNotify || (() => {});

      this.stage = document.getElementById('peq-graph-stage');
      this.canvas = document.getElementById('peq-canvas');
      this.ctx = this.canvas.getContext('2d');

      // HUD DOM
      this.hudGlowRim = document.getElementById('hud-glow-rim');
      this.hudPower = document.getElementById('hud-power');
      this.hudSolo = document.getElementById('hud-solo');
      this.hudShapeBtn = document.getElementById('hud-shape-btn');
      this.shapeMenu = document.getElementById('shape-menu');
      this.hudSlopeBtn = document.getElementById('hud-slope-btn');

      this.hudFreqVal = document.getElementById('hud-freq-val');
      this.hudGainVal = document.getElementById('hud-gain-val');
      this.hudQVal = document.getElementById('hud-q-val');
      this.hudDynBtn = document.getElementById('hud-dyn-btn');
      this.hudDynVal = document.getElementById('hud-dyn-val');

      this.arcFreq = document.getElementById('arc-freq');
      this.ptrFreq = document.getElementById('ptr-freq');
      this.arcGain = document.getElementById('arc-gain');
      this.ptrGain = document.getElementById('ptr-gain');
      this.arcDyn = document.getElementById('arc-dyn');
      this.arcQ = document.getElementById('arc-q');
      this.ptrQ = document.getElementById('ptr-q');

      this.hudBandIdx = document.getElementById('hud-band-idx');
      this.hudRoutingBtn = document.getElementById('hud-routing-btn');
      this.routingPopover = document.getElementById('routing-popover');
      this.btnDbRange = document.getElementById('btn-db-range');

      this.selectedBandIdx = 0;
      this.draggingIdx = -1;
      this.hoveredIdx = -1;
      this.dbRangeIdx = 1; // 12 dB default (Pro-Q 3 signature)
      this.showPiano = false;

      this.pad = { left: 12, right: 66, top: 24, bottom: 26 };
      this.width = 1280;
      this.height = 760;

      this._injectMetalGradient();
      this._bindCanvasEvents();
      this._bindHudEvents();
      this._bindKnobInteractions();

      this.resize();
      global.addEventListener('resize', () => this.resize());
      this.syncHUD();
    }

    get dbRange() {
      return DB_RANGES[this.dbRangeIdx];
    }

    _injectMetalGradient() {
      // Inject crisp metallic silver-gray radial gradient into all 3 knob SVGs
      document.querySelectorAll('.metal-knob svg').forEach((svg, idx) => {
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        defs.innerHTML = `
          <radialGradient id="proqMetal${idx}" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#8b8e9b"/>
            <stop offset="52%" stop-color="#555865"/>
            <stop offset="100%" stop-color="#2c2e38"/>
          </radialGradient>
        `;
        svg.prepend(defs);
        const cap = svg.querySelector('.k-cap');
        if (cap) cap.style.fill = `url(#proqMetal${idx})`;
      });
    }

    resize() {
      if (!this.stage) return;
      const rect = this.stage.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      const dpr = global.devicePixelRatio || 1;
      this.width = rect.width;
      this.height = rect.height;
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    freqToX(freq) {
      const plotW = this.width - this.pad.left - this.pad.right;
      const clamped = Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq));
      const norm = (Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN);
      return this.pad.left + norm * plotW;
    }

    xToFreq(x) {
      const plotW = this.width - this.pad.left - this.pad.right;
      const norm = Math.max(0, Math.min(1, (x - this.pad.left) / plotW));
      return Math.pow(10, LOG_MIN + norm * (LOG_MAX - LOG_MIN));
    }

    dbToY(db) {
      const plotH = this.height - this.pad.top - this.pad.bottom;
      const r = this.dbRange;
      const clamped = Math.max(-r, Math.min(r, db));
      const norm = (r - clamped) / (2 * r);
      return this.pad.top + norm * plotH;
    }

    yToDb(y) {
      const plotH = this.height - this.pad.top - this.pad.bottom;
      const r = this.dbRange;
      const norm = Math.max(0, Math.min(1, (y - this.pad.top) / plotH));
      return r - norm * (2 * r);
    }

    _getNodeCoords(band) {
      const x = this.freqToX(band.freq);
      const isPass = band.type === 'highpass' || band.type === 'lowpass' || band.type === 'notch' || band.type === 'bandpass';
      const y = this.dbToY(isPass ? 0 : band.gain * (this.engine.state.gainScalePct / 100));
      return { x, y };
    }

    _hitTestBand(x, y) {
      let closest = -1;
      let bestDist = 18;
      this.engine.state.bands.forEach((b, idx) => {
        const pt = this._getNodeCoords(b);
        const d = Math.hypot(x - pt.x, y - pt.y);
        if (d < bestDist) { bestDist = d; closest = idx; }
      });
      return closest;
    }

    selectBand(idx) {
      if (this.engine.state.bands.length === 0) return;
      this.selectedBandIdx = Math.max(0, Math.min(this.engine.state.bands.length - 1, idx));
      this.syncHUD();
    }

    _bindCanvasEvents() {
      this.canvas.addEventListener('pointerdown', (e) => {
        this._closePopovers();
        const rect = this.canvas.getBoundingClientRect();
        const pos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        const hit = this._hitTestBand(pos.x, pos.y);
        if (hit !== -1) {
          this.draggingIdx = hit;
          this.selectBand(hit);
          this.canvas.setPointerCapture(e.pointerId);
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const pos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        if (this.draggingIdx !== -1) {
          const band = this.engine.state.bands[this.draggingIdx];
          if (!band) return;
          band.freq = Math.round(Math.max(12, Math.min(24000, this.xToFreq(pos.x))));
          const isPass = band.type === 'highpass' || band.type === 'lowpass' || band.type === 'notch' || band.type === 'bandpass';
          if (!isPass) {
            band.gain = Math.round(Math.max(-30, Math.min(30, this.yToDb(pos.y))) * 10) / 10;
          }
          this.engine.applyPEQ();
          this.syncHUD();
          this.onStateChange();
        } else {
          this.hoveredIdx = this._hitTestBand(pos.x, pos.y);
          this.canvas.style.cursor = this.hoveredIdx !== -1 ? 'grab' : 'crosshair';
        }
      });

      this.canvas.addEventListener('pointerup', (e) => {
        if (this.draggingIdx !== -1) {
          this.draggingIdx = -1;
          this.engine.pushHistory();
          try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        }
      });

      // Double-click empty graph to ADD a new Pro-Q 3 band; double-click existing node to zero gain!
      this.canvas.addEventListener('dblclick', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const pos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        const hit = this._hitTestBand(pos.x, pos.y);
        if (hit !== -1) {
          const band = this.engine.state.bands[hit];
          band.gain = 0;
          this.engine.pushHistory();
          this.engine.applyPEQ();
          this.syncHUD();
          this.onStateChange();
        } else {
          const newFreq = this.xToFreq(pos.x);
          const newGain = this.yToDb(pos.y);
          const newIdx = this.engine.addBand(newFreq, newGain);
          if (newIdx !== -1) {
            this.selectBand(newIdx);
            this.onStateChange();
            this.onNotify(`已新增 Band ${newIdx + 1} (${formatFreq(newFreq)})`);
          }
        }
      });

      this.canvas.addEventListener('wheel', (e) => {
        if (this.hoveredIdx === -1) return;
        e.preventDefault();
        const band = this.engine.state.bands[this.hoveredIdx];
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        band.q = Math.round(Math.max(0.05, Math.min(40, band.q * factor)) * 100) / 100;
        this.engine.applyPEQ();
        this.syncHUD();
        this.onStateChange();
      }, { passive: false });
    }

    _closePopovers() {
      if (this.shapeMenu) this.shapeMenu.classList.add('hidden');
      if (this.routingPopover) this.routingPopover.classList.add('hidden');
    }

    _bindHudEvents() {
      this.btnDbRange.addEventListener('click', () => {
        this.dbRangeIdx = (this.dbRangeIdx + 1) % DB_RANGES.length;
        this.btnDbRange.textContent = `${this.dbRange} dB`;
      });

      this.hudPower.addEventListener('click', () => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (!band) return;
        band.enabled = !band.enabled;
        this.engine.pushHistory();
        this.engine.applyPEQ();
        this.syncHUD();
        this.onStateChange();
      });

      this.hudSolo.addEventListener('click', () => {
        this.engine.state.soloBandIdx =
          this.engine.state.soloBandIdx === this.selectedBandIdx ? -1 : this.selectedBandIdx;
        this.engine.applyPEQ();
        this.syncHUD();
      });

      this.hudShapeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.routingPopover.classList.add('hidden');
        this.shapeMenu.classList.toggle('hidden');
      });

      this.shapeMenu.querySelectorAll('button[data-shape]').forEach(btn => {
        btn.addEventListener('click', () => {
          const band = this.engine.state.bands[this.selectedBandIdx];
          if (!band) return;
          band.type = btn.dataset.shape;
          this.shapeMenu.classList.add('hidden');
          this.engine.pushHistory();
          this.engine.applyPEQ();
          this.syncHUD();
          this.onStateChange();
        });
      });

      this.hudSlopeBtn.addEventListener('click', () => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (!band) return;
        const next = SLOPES[(SLOPES.indexOf(band.slope || 12) + 1) % SLOPES.length];
        band.slope = next;
        this.engine.pushHistory();
        this.engine.applyPEQ();
        this.syncHUD();
      });

      this.hudDynBtn.addEventListener('click', () => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (!band) return;
        const curIdx = DYN_PRESETS.indexOf(band.dynRange || 0);
        band.dynRange = DYN_PRESETS[(curIdx + 1) % DYN_PRESETS.length];
        this.syncHUD();
        this.onNotify(`Dynamic EQ 動態範圍：${band.dynRange > 0 ? '+' : ''}${band.dynRange} dB`);
      });

      document.getElementById('hud-prev-band').addEventListener('click', () => {
        const n = this.engine.state.bands.length;
        this.selectBand((this.selectedBandIdx - 1 + n) % n);
      });

      document.getElementById('hud-next-band').addEventListener('click', () => {
        const n = this.engine.state.bands.length;
        this.selectBand((this.selectedBandIdx + 1) % n);
      });

      document.getElementById('hud-add-band').addEventListener('click', () => {
        const idx = this.engine.addBand(600 + Math.random() * 2400, 0);
        if (idx !== -1) {
          this.selectBand(idx);
          this.onStateChange();
          this.onNotify(`已新增 Band ${idx + 1}`);
        }
      });

      document.getElementById('hud-del-band').addEventListener('click', () => {
        if (this.engine.removeBand(this.selectedBandIdx)) {
          this.selectBand(Math.max(0, this.selectedBandIdx - 1));
          this.onStateChange();
          this.onNotify('已刪除該頻段');
        }
      });

      // Channel / 5.1 Surround Matrix Popover
      this.hudRoutingBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.shapeMenu.classList.add('hidden');
        this.routingPopover.classList.toggle('hidden');
      });

      this.routingPopover.querySelectorAll('button[data-route]').forEach(btn => {
        btn.addEventListener('click', () => {
          const band = this.engine.state.bands[this.selectedBandIdx];
          if (!band) return;
          band.routing = btn.dataset.route;
          this.routingPopover.classList.add('hidden');
          this.syncHUD();
          this.onNotify(`Band ${band.id} 聲道路由：${band.routing}`);
        });
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.hud-select-wrap') && !e.target.closest('.hud-routing-wrap')) {
          this._closePopovers();
        }
      });
    }

    _bindKnobInteractions() {
      const bindKnob = (id, onDelta, onDblClick) => {
        const el = document.getElementById(id);
        if (!el) return;
        let dragging = false;
        let lastY = 0;

        el.addEventListener('pointerdown', (e) => {
          dragging = true;
          lastY = e.clientY;
          el.setPointerCapture(e.pointerId);
        });

        el.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          const dy = lastY - e.clientY;
          lastY = e.clientY;
          if (dy !== 0) {
            onDelta(dy, e.shiftKey);
            this.engine.applyPEQ();
            this.syncHUD();
            this.onStateChange();
          }
        });

        el.addEventListener('pointerup', (e) => {
          if (!dragging) return;
          dragging = false;
          this.engine.pushHistory();
          try { el.releasePointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('wheel', (e) => {
          e.preventDefault();
          onDelta(e.deltaY < 0 ? 4 : -4, e.shiftKey);
          this.engine.applyPEQ();
          this.syncHUD();
          this.onStateChange();
        }, { passive: false });

        if (onDblClick) {
          el.addEventListener('dblclick', () => {
            onDblClick();
            this.engine.pushHistory();
            this.engine.applyPEQ();
            this.syncHUD();
            this.onStateChange();
          });
        }
      };

      bindKnob('knob-freq', (dy) => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (!band) return;
        band.freq = Math.round(Math.max(12, Math.min(24000, band.freq * Math.pow(10, dy * 0.004))));
      });

      bindKnob('knob-gain', (dy, shift) => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (!band) return;
        if (shift) {
          band.dynRange = Math.round(Math.max(-15, Math.min(15, (band.dynRange || 0) + dy * 0.1)) * 10) / 10;
        } else {
          band.gain = Math.round(Math.max(-30, Math.min(30, band.gain + dy * 0.12)) * 10) / 10;
        }
      }, () => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (band) band.gain = 0;
      });

      bindKnob('knob-q', (dy) => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (!band) return;
        band.q = Math.round(Math.max(0.05, Math.min(40, band.q * Math.pow(10, dy * 0.005))) * 100) / 100;
      }, () => {
        const band = this.engine.state.bands[this.selectedBandIdx];
        if (band) band.q = 1.0;
      });
    }

    _setKnobVisual(arcEl, ptrEl, norm, radius, center, accentColor) {
      const circ = 2 * Math.PI * radius;
      const sweep = circ * 0.75;
      const clamped = Math.max(0, Math.min(1, norm));
      arcEl.style.strokeDasharray = `${(clamped * sweep).toFixed(1)} ${circ.toFixed(1)}`;
      if (accentColor) arcEl.style.stroke = accentColor;
      const deg = -135 + clamped * 270;
      ptrEl.setAttribute('transform', `rotate(${deg.toFixed(1)} ${center} ${center})`);
    }

    syncHUD() {
      const bands = this.engine.state.bands;
      if (this.selectedBandIdx >= bands.length) this.selectedBandIdx = Math.max(0, bands.length - 1);
      const band = bands[this.selectedBandIdx];
      if (!band) return;

      // Colored top rim glow matching selected band
      this.hudGlowRim.style.background = band.color;
      this.hudGlowRim.style.boxShadow = `0 0 16px ${band.color}`;

      this.hudPower.classList.toggle('on', band.enabled);
      this.hudSolo.classList.toggle('on', this.engine.state.soloBandIdx === this.selectedBandIdx);
      this.hudShapeBtn.textContent = SHAPE_LABELS[band.type] || '∧ Bell';
      this.hudSlopeBtn.textContent = `${band.slope || 12} dB/oct`;
      this.hudBandIdx.textContent = String(band.id);
      this.hudRoutingBtn.textContent = band.routing || 'Stereo';

      this.routingPopover.querySelectorAll('button[data-route]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.route === band.routing);
      });

      this.hudFreqVal.textContent = formatFreq(band.freq);
      this.hudGainVal.textContent = `${band.gain > 0 ? '+' : ''}${band.gain.toFixed(1)} dB`;
      this.hudQVal.textContent = band.q.toFixed(2);
      const dyn = band.dynRange || 0;
      this.hudDynVal.textContent = dyn === 0 ? 'OFF' : `${dyn > 0 ? '+' : ''}${dyn.toFixed(1)}`;

      // Update metallic knob visuals
      const freqNorm = (Math.log10(Math.max(10, band.freq)) - LOG_MIN) / (LOG_MAX - LOG_MIN);
      const gainNorm = (band.gain + 30) / 60;
      const qNorm = (Math.log10(Math.max(0.05, band.q)) - Math.log10(0.05)) / (Math.log10(40) - Math.log10(0.05));

      this._setKnobVisual(this.arcFreq, this.ptrFreq, freqNorm, 28, 32, band.color);
      this._setKnobVisual(this.arcGain, this.ptrGain, gainNorm, 32, 42, band.color);
      this._setKnobVisual(this.arcQ, this.ptrQ, qNorm, 28, 32, band.color);

      // Outer Dynamic EQ ring arc
      const dynCirc = 2 * Math.PI * 38;
      const dynSweep = dynCirc * 0.75;
      const dynPct = Math.min(1, Math.abs(dyn) / 15);
      this.arcDyn.style.strokeDasharray = `${(dynPct * dynSweep).toFixed(1)} ${dynCirc.toFixed(1)}`;
      this.arcDyn.style.stroke = dyn < 0 ? '#38bdf8' : '#f3b83a';
    }

    applyPreset(key) {
      const preset = global.SonicEngine.PEQ_PRESETS[key];
      if (!preset) return;
      this.engine.state.bands = preset.map(b => ({ ...b }));
      this.selectedBandIdx = 0;
      this.engine.pushHistory();
      this.engine.applyPEQ();
      this.syncHUD();
      this.onStateChange();
    }

    draw() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const { left, right, top, bottom } = this.pad;
      const plotW = w - left - right;
      const plotH = h - top - bottom;

      ctx.clearRect(0, 0, w, h);

      // 1. Deep Obsidian Subtle Radial Background
      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.4, 40, w * 0.5, h * 0.5, w * 0.75);
      bgGrad.addColorStop(0, '#1a1a23');
      bgGrad.addColorStop(1, '#101015');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Logarithmic Frequency Grid
      const minorFreqs = [
        20, 30, 40, 50, 60, 70, 80, 90,
        100, 150, 200, 300, 400, 500, 600, 700, 800, 900,
        1000, 1500, 2000, 3000, 4000, 5000, 6000, 8000,
        10000, 15000, 20000
      ];
      const majorLabels = { 20: '20', 50: '50', 100: '100', 200: '200', 500: '500', 1000: '1k', 2000: '2k', 5000: '5k', 10000: '10k', 20000: '20k' };

      ctx.font = '500 10px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      minorFreqs.forEach(f => {
        const x = Math.round(this.freqToX(f)) + 0.5;
        const isMajor = f === 100 || f === 1000 || f === 10000;
        ctx.strokeStyle = isMajor ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.04)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, h - bottom);
        ctx.stroke();

        if (majorLabels[f]) {
          ctx.fillStyle = 'rgba(170, 173, 188, 0.72)';
          ctx.fillText(majorLabels[f], x, h - bottom + 7);
        }
      });

      // 3. Horizontal Grid + Dual Right-Hand Scales (Gold EQ dB + Gray Analyzer dBFS)
      const r = this.dbRange;
      const step = r === 6 ? 2 : (r === 12 ? 3 : 6);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';

      for (let db = -r; db <= r; db += step) {
        const y = Math.round(this.dbToY(db)) + 0.5;
        ctx.strokeStyle = db === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.045)';
        ctx.lineWidth = db === 0 ? 1.1 : 1;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(w - right, y);
        ctx.stroke();

        // Warm Gold EQ Gain Scale (omit top +r since the clickable range pill occupies it like real Pro-Q 3)
        if (db !== r) {
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillStyle = db === 0 ? '#ffd061' : 'rgba(243, 184, 58, 0.78)';
          ctx.fillText((db > 0 ? '+' : '') + db, w - 34, y);
        }
      }

      // Secondary Gray Analyzer dBFS Scale (0 to -100) on far-right edge
      ctx.font = '400 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(145, 148, 165, 0.55)';
      for (let aDb = 0; aDb >= -100; aDb -= 10) {
        const norm = (-aDb) / 100;
        const y = top + norm * plotH;
        ctx.fillText(String(aDb), w - 6, y);
      }

      // 4. Pre + Post Layered Translucent Mountain FFT Spectrum Analyzer
      if (this.engine.state.analyzerMode !== 'Off') {
        const fft = this.engine.getFFTData();
        if (fft) {
          const drawSpectrum = (bytes, fillStyle, strokeStyle) => {
            const binHz = fft.sampleRate / fft.fftSize;
            ctx.save();
            ctx.beginPath();
            const steps = 200;
            for (let i = 0; i <= steps; i++) {
              const x = left + (i / steps) * plotW;
              const f = this.xToFreq(x);
              const bin = Math.min(bytes.length - 1, Math.max(1, Math.round(f / binHz)));
              const val = bytes[bin] / 255;
              const y = (h - bottom) - val * plotH * 0.9;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.lineTo(w - right, h - bottom);
            ctx.lineTo(left, h - bottom);
            ctx.closePath();
            ctx.fillStyle = fillStyle;
            ctx.fill();
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          };

          if (this.engine.state.analyzerMode === 'Pre+Post') {
            drawSpectrum(fft.pre, 'rgba(140, 138, 166, 0.14)', 'rgba(175, 172, 200, 0.32)');
          }
          drawSpectrum(fft.post, 'rgba(182, 184, 210, 0.16)', 'rgba(225, 228, 244, 0.55)');
        }
      }

      // 5. Individual Per-Band Translucent Colored Curves + Dynamic EQ Range Preview
      const zeroY = this.dbToY(0);
      const samples = 280;

      if (this.engine.state.peqEnabled) {
        this.engine.state.bands.forEach((band, idx) => {
          if (!band.enabled) return;
          const isSel = idx === this.selectedBandIdx;
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i <= samples; i++) {
            const x = left + (i / samples) * plotW;
            const f = this.xToFreq(x);
            const db = this.engine.getBandResponseDb(band, f);
            const y = this.dbToY(db);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          // Translucent colored fill toward 0 dB
          ctx.save();
          ctx.lineTo(w - right, zeroY);
          ctx.lineTo(left, zeroY);
          ctx.closePath();
          ctx.fillStyle = band.color + (isSel ? '2d' : '15');
          ctx.fill();
          ctx.restore();

          // Subtle colored individual stroke
          ctx.strokeStyle = band.color + (isSel ? 'cc' : '66');
          ctx.lineWidth = isSel ? 1.5 : 1;
          ctx.stroke();

          // Dynamic EQ Range dashed preview curve if active
          if (band.dynRange && Math.abs(band.dynRange) > 0.1 && isSel) {
            ctx.beginPath();
            for (let i = 0; i <= samples; i++) {
              const x = left + (i / samples) * plotW;
              const f = this.xToFreq(x);
              const dynBand = { ...band, gain: band.gain + band.dynRange };
              const db = this.engine.getBandResponseDb(dynBand, f);
              const y = this.dbToY(db);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = '#38bdf8aa';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          ctx.restore();
        });
      }

      // 6. Signature Warm Amber-Gold Summed EQ Curve (#f5c044)
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const x = left + (i / samples) * plotW;
        const f = this.xToFreq(x);
        const db = this.engine.getTotalResponseDb(f);
        const y = this.dbToY(db);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.shadowColor = this.engine.state.peqEnabled ? 'rgba(243, 184, 58, 0.7)' : 'transparent';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = this.engine.state.peqEnabled ? '#f5c044' : '#6b6e7d';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();

      // 7. Colored Pro-Q 3 Band Dots
      this.engine.state.bands.forEach((band, idx) => {
        const pt = this._getNodeCoords(band);
        const isSel = idx === this.selectedBandIdx;
        const isHov = idx === this.hoveredIdx || idx === this.draggingIdx;
        const radius = isSel || isHov ? 7.5 : 5.5;

        ctx.save();
        if (isSel) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius + 5, 0, Math.PI * 2);
          ctx.fillStyle = band.color + '33';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = band.enabled ? band.color : '#3f4250';
        ctx.fill();
        ctx.lineWidth = isSel ? 2 : 1.2;
        ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(0,0,0,0.65)';
        ctx.stroke();
        ctx.restore();
      });

      // 8. Optional Piano Keyboard Roll along bottom of canvas
      if (this.showPiano) {
        const notes = [
          { n: 'C1', f: 32.7 }, { n: 'C2', f: 65.4 }, { n: 'C3', f: 130.8 },
          { n: 'C4', f: 261.6 }, { n: 'A4', f: 440 }, { n: 'C5', f: 523.3 },
          { n: 'C6', f: 1046.5 }, { n: 'C7', f: 2093 }, { n: 'C8', f: 4186 }
        ];
        ctx.save();
        ctx.fillStyle = 'rgba(14, 14, 20, 0.85)';
        ctx.fillRect(left, h - bottom - 18, plotW, 18);
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        notes.forEach(item => {
          const x = this.freqToX(item.f);
          ctx.fillStyle = '#f3b83a';
          ctx.fillText(item.n, x, h - bottom - 9);
        });
        ctx.restore();
      }
    }
  }

  global.PEQController = PEQController;
  global.styleRangeFill = styleRangeFill;
})(window);
