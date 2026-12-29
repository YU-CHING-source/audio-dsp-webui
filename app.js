/**
 * SonicFilter Pro-Q 3 — Main Application Controller
 * Exclusive View Switcher, Undo/Redo, A/B Compare, Segmented LED 5.1/Stereo Meter,
 * Effortless Master Volume, DSP Rack, and Drag-to-Toggle I/O Dot-Matrix.
 */

(function () {
  'use strict';

  const engine = new window.SonicEngine.AudioDSPEngine();
  const dspState = engine.state.dsp;
  const modulePropMap = {
    crossover: 'crossoverEnabled',
    compressor: 'compEnabled',
    delay: 'delayEnabled',
    enhancer: 'enhancerEnabled'
  };

  let currentTab = 'peq';
  let toastTimer = null;

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function syncSignalFlowChips() {
    document.querySelectorAll('[data-flow-toggle]').forEach(chip => {
      const mod = chip.dataset.flowToggle;
      const isOn = mod === 'peq' ? engine.state.peqEnabled : dspState[modulePropMap[mod]];
      chip.classList.toggle('active', isOn);
    });
    Object.entries(modulePropMap).forEach(([mod, prop]) => {
      const enabled = dspState[prop];
      const card = document.getElementById(`dsp-card-${mod}`);
      const btn = document.querySelector(`[data-dsp-toggle="${mod}"]`);
      if (card) card.classList.toggle('bypassed', !enabled);
      if (btn) {
        btn.classList.toggle('active', enabled);
        btn.textContent = enabled ? 'ON' : 'OFF';
      }
    });
  }

  // ==================== CONTROLLERS ====================
  const peqCtrl = new window.PEQController(engine, () => syncSignalFlowChips(), showToast);
  const matrixCtrl = new window.IOMatrixController(showToast, () => {});

  // ==================== EXCLUSIVE HEADER VIEW SWITCHER ====================
  const pqTabs = document.querySelectorAll('.proq-tabs .pq-tab');
  const screenViews = document.querySelectorAll('.screen-view');

  function switchView(tabName) {
    currentTab = tabName;
    pqTabs.forEach(btn => {
      const match = btn.dataset.tab === tabName;
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-selected', String(match));
    });
    screenViews.forEach(sec => sec.classList.toggle('active', sec.dataset.view === tabName));
    if (tabName === 'peq') requestAnimationFrame(() => peqCtrl.resize());
  }

  pqTabs.forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.tab)));

  // ==================== PRO-Q 3 WORKFLOW: UNDO / REDO / A-B / PRESETS ====================
  document.getElementById('btn-undo').addEventListener('click', () => {
    if (engine.undo()) {
      peqCtrl.syncHUD();
      showToast('已復原上一步 (Undo)');
    }
  });

  document.getElementById('btn-redo').addEventListener('click', () => {
    if (engine.redo()) {
      peqCtrl.syncHUD();
      showToast('已重做 (Redo)');
    }
  });

  const abA = document.getElementById('ab-a');
  const abB = document.getElementById('ab-b');
  function updateABVisual() {
    abA.classList.toggle('ab-active', engine.activeSlot === 'A');
    abB.classList.toggle('ab-active', engine.activeSlot === 'B');
  }

  document.getElementById('btn-ab').addEventListener('click', () => {
    const slot = engine.switchAB();
    updateABVisual();
    peqCtrl.syncHUD();
    showToast(`已切換至設定組 ${slot}`);
  });

  document.getElementById('btn-copy-ab').addEventListener('click', () => {
    const target = engine.copyAB();
    showToast(`已複製目前設定至組別 ${target}`);
  });

  const presetSelect = document.getElementById('peq-preset-select');
  function selectPresetByDelta(delta) {
    const len = presetSelect.options.length;
    presetSelect.selectedIndex = (presetSelect.selectedIndex + delta + len) % len;
    peqCtrl.applyPreset(presetSelect.value);
    showToast(`預設：${presetSelect.options[presetSelect.selectedIndex].text}`);
  }

  presetSelect.addEventListener('change', () => {
    peqCtrl.applyPreset(presetSelect.value);
    showToast(`預設：${presetSelect.options[presetSelect.selectedIndex].text}`);
  });
  document.getElementById('btn-preset-prev').addEventListener('click', () => selectPresetByDelta(-1));
  document.getElementById('btn-preset-next').addEventListener('click', () => selectPresetByDelta(1));

  // ==================== AUDIO PREVIEW ====================
  const btnDemoPlay = document.getElementById('btn-demo-play');
  const srcBtns = document.querySelectorAll('.audio-preview-pill .pq-src-btn[data-source]');
  const fileInput = document.getElementById('audio-file-input');
  let selectedSource = 'synth';

  btnDemoPlay.addEventListener('click', () => {
    const playing = engine.togglePlay(selectedSource);
    btnDemoPlay.classList.toggle('playing', playing);
    showToast(playing ? '已啟動 Pro-Q 3 即時試聽與頻譜分析' : '已停止播放');
  });

  srcBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      selectedSource = btn.dataset.source;
      srcBtns.forEach(b => b.classList.toggle('active', b === btn));
      if (engine.isPlaying) engine.startAudio(selectedSource);
      showToast(`試聽音源：${btn.textContent}`);
    });
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    engine.loadAudioFile(file);
    btnDemoPlay.classList.add('playing');
    showToast(`正在播放本機音檔：${file.name}`);
  });

  // ==================== BOTTOM BAR: PIANO / PHASE / ANALYZER / SCALE / MASTER VOL ====================
  const btnPiano = document.getElementById('btn-piano-toggle');
  btnPiano.addEventListener('click', () => {
    peqCtrl.showPiano = !peqCtrl.showPiano;
    btnPiano.classList.toggle('active', peqCtrl.showPiano);
  });

  const phaseModes = ['Zero Latency', 'Natural Phase', 'Linear Phase'];
  let phaseIdx = 0;
  const btnPhaseMode = document.getElementById('btn-phase-mode');
  btnPhaseMode.addEventListener('click', () => {
    phaseIdx = (phaseIdx + 1) % phaseModes.length;
    engine.state.phaseMode = phaseModes[phaseIdx];
    btnPhaseMode.textContent = engine.state.phaseMode;
    showToast(`相位處理模式：${engine.state.phaseMode}`);
  });

  const analyzerModes = ['Pre+Post', 'Post', 'Off'];
  let analyzerIdx = 0;
  const btnAnalyzer = document.getElementById('btn-analyzer-mode');
  const analyzerLbl = document.getElementById('analyzer-mode-lbl');
  btnAnalyzer.addEventListener('click', () => {
    analyzerIdx = (analyzerIdx + 1) % analyzerModes.length;
    engine.state.analyzerMode = analyzerModes[analyzerIdx];
    analyzerLbl.textContent = engine.state.analyzerMode;
    btnAnalyzer.classList.toggle('active', engine.state.analyzerMode !== 'Off');
  });

  const scalePresets = [100, 125, 150, 50, 75];
  let scaleIdx = 0;
  const btnGainScale = document.getElementById('btn-gain-scale');
  const gainScaleLbl = document.getElementById('gain-scale-lbl');
  btnGainScale.addEventListener('click', () => {
    scaleIdx = (scaleIdx + 1) % scalePresets.length;
    engine.state.gainScalePct = scalePresets[scaleIdx];
    gainScaleLbl.textContent = `${engine.state.gainScalePct}%`;
    engine.applyPEQ();
  });
  btnGainScale.addEventListener('wheel', (e) => {
    e.preventDefault();
    engine.state.gainScalePct = Math.max(0, Math.min(200, engine.state.gainScalePct + (e.deltaY < 0 ? 5 : -5)));
    gainScaleLbl.textContent = `${engine.state.gainScalePct}%`;
    engine.applyPEQ();
  }, { passive: false });

  // Effortless Master Volume Control
  const masterRange = document.getElementById('master-gain');
  const masterDbVal = document.getElementById('master-db-readout');
  const masterZone = document.getElementById('master-volume-zone');
  const btnVolDown = document.getElementById('btn-vol-down');
  const btnVolUp = document.getElementById('btn-vol-up');
  const btnDim = document.getElementById('btn-master-dim');
  const btnMute = document.getElementById('btn-master-mute');
  const btnPeqBypass = document.getElementById('btn-peq-bypass');

  function renderMasterUI() {
    const db = engine.state.masterGainDb;
    const muted = engine.state.masterMuted;
    const dimmed = engine.state.masterDimmed;
    masterRange.value = db;
    window.styleRangeFill(masterRange, muted ? '#ef4444' : '#f3b83a');
    masterDbVal.textContent = muted ? 'MUTE' : (db <= -60 ? '-∞ dB' : `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`);
    masterDbVal.classList.toggle('muted', muted);
    masterDbVal.classList.toggle('dimmed', dimmed && !muted);
    btnDim.classList.toggle('active', dimmed);
    btnMute.classList.toggle('muted', muted);
  }

  function setMasterVolume(dbVal) {
    const clamped = Math.round(Math.max(-60, Math.min(6, dbVal)) * 2) / 2;
    engine.state.masterGainDb = clamped;
    if (engine.state.masterMuted && clamped > -60) engine.state.masterMuted = false;
    renderMasterUI();
    engine.applyMaster();
  }

  masterRange.addEventListener('input', () => setMasterVolume(parseFloat(masterRange.value)));
  masterRange.addEventListener('dblclick', () => { setMasterVolume(0); showToast('總音量已歸零 (0.0 dB)'); });
  masterDbVal.addEventListener('dblclick', () => { setMasterVolume(0); showToast('總音量已歸零 (0.0 dB)'); });
  masterZone.addEventListener('wheel', (e) => {
    e.preventDefault();
    setMasterVolume(engine.state.masterGainDb + (e.deltaY < 0 ? 1.5 : -1.5));
  }, { passive: false });

  btnVolDown.addEventListener('click', () => setMasterVolume(engine.state.masterGainDb - 2));
  btnVolUp.addEventListener('click', () => setMasterVolume(engine.state.masterGainDb + 2));
  btnDim.addEventListener('click', () => {
    engine.state.masterDimmed = !engine.state.masterDimmed;
    renderMasterUI();
    engine.applyMaster();
    showToast(engine.state.masterDimmed ? 'DIM 衰減 -20 dB 已開啟' : '已解除 DIM 衰減');
  });
  btnMute.addEventListener('click', () => {
    engine.state.masterMuted = !engine.state.masterMuted;
    renderMasterUI();
    engine.applyMaster();
    showToast(engine.state.masterMuted ? '主輸出已靜音 (MUTE)' : '已解除靜音');
  });

  function setPeqEnabled(enabled) {
    engine.state.peqEnabled = enabled;
    btnPeqBypass.classList.toggle('active', enabled);
    engine.applyPEQ();
    syncSignalFlowChips();
  }
  btnPeqBypass.addEventListener('click', () => {
    setPeqEnabled(!engine.state.peqEnabled);
    showToast(engine.state.peqEnabled ? 'Pro·Q³ EQ 已啟用' : 'Pro·Q³ EQ 已旁通');
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (engine.undo()) peqCtrl.syncHUD();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      if (engine.redo()) peqCtrl.syncHUD();
    } else if (e.key.toLowerCase() === 'm') {
      btnMute.click();
    }
  });

  renderMasterUI();

  // ==================== DSP RACK BINDINGS ====================
  const dspSliderBindings = [
    { id: 'dsp-hpf-freq',     out: 'val-hpf-freq',     prop: 'hpfFreq',     color: '#f3b83a', fmt: v => `${Math.round(v)} Hz` },
    { id: 'dsp-lpf-freq',     out: 'val-lpf-freq',     prop: 'lpfFreq',     color: '#f3b83a', fmt: v => v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz` },
    { id: 'dsp-comp-thresh',  out: 'val-comp-thresh',  prop: 'compThresh',  color: '#f3b83a', fmt: v => `${v} dB` },
    { id: 'dsp-comp-ratio',   out: 'val-comp-ratio',   prop: 'compRatio',   color: '#f3b83a', fmt: v => `${v.toFixed(1)} : 1` },
    { id: 'dsp-comp-attack',  out: 'val-comp-attack',  prop: 'compAttack',  color: '#f3b83a', fmt: v => `${Math.round(v)} ms` },
    { id: 'dsp-comp-release', out: 'val-comp-release', prop: 'compRelease', color: '#f3b83a', fmt: v => `${Math.round(v)} ms` },
    { id: 'dsp-delay-ms',     out: 'val-delay-ms',     prop: 'delayMs',     color: '#5ad867', fmt: v => `${v.toFixed(1)} ms · ${Math.round(v * 34.3)} cm` },
    { id: 'dsp-stereo-width', out: 'val-stereo-width', prop: 'stereoWidth', color: '#5ad867', fmt: v => `${Math.round(v)}%` },
    { id: 'dsp-pan',          out: 'val-pan',          prop: 'pan',         color: '#5ad867', fmt: v => v === 0 ? 'C 0' : (v < 0 ? `L ${Math.abs(v)}` : `R ${v}`) },
    { id: 'dsp-bass-boost',   out: 'val-bass-boost',   prop: 'bassBoost',   color: '#38bdf8', fmt: v => `+${v.toFixed(1)} dB` },
    { id: 'dsp-air-exciter',  out: 'val-air-exciter',  prop: 'airExciter',  color: '#38bdf8', fmt: v => `+${v.toFixed(1)} dB` }
  ];

  function refreshAllDspSliders() {
    dspSliderBindings.forEach(item => {
      const el = document.getElementById(item.id);
      const out = document.getElementById(item.out);
      if (!el || !out) return;
      el.value = dspState[item.prop];
      out.textContent = item.fmt(dspState[item.prop]);
      window.styleRangeFill(el, item.color);
    });
  }

  dspSliderBindings.forEach(item => {
    const el = document.getElementById(item.id);
    const out = document.getElementById(item.out);
    if (!el || !out) return;
    el.addEventListener('input', () => {
      dspState[item.prop] = parseFloat(el.value);
      out.textContent = item.fmt(dspState[item.prop]);
      window.styleRangeFill(el, item.color);
      engine.applyDSP();
    });
  });

  refreshAllDspSliders();

  document.querySelectorAll('[data-slope]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-slope]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      dspState.slope = parseInt(btn.dataset.slope, 10);
      engine.applyDSP();
    });
  });

  const btnPhaseInv = document.getElementById('btn-phase-invert');
  const btnMono = document.getElementById('btn-mono-sum');
  btnPhaseInv.addEventListener('click', () => {
    dspState.phaseInvert = !dspState.phaseInvert;
    btnPhaseInv.classList.toggle('active', dspState.phaseInvert);
    engine.applyDSP();
  });
  btnMono.addEventListener('click', () => {
    dspState.monoSum = !dspState.monoSum;
    btnMono.classList.toggle('active', dspState.monoSum);
    engine.applyDSP();
  });

  function toggleModule(mod) {
    if (mod === 'peq') { setPeqEnabled(!engine.state.peqEnabled); return; }
    const prop = modulePropMap[mod];
    if (!prop) return;
    dspState[prop] = !dspState[prop];
    syncSignalFlowChips();
    engine.applyDSP();
  }

  document.querySelectorAll('[data-dsp-toggle]').forEach(b => b.addEventListener('click', () => toggleModule(b.dataset.dspToggle)));
  document.querySelectorAll('[data-flow-toggle]').forEach(c => c.addEventListener('click', () => toggleModule(c.dataset.flowToggle)));
  syncSignalFlowChips();

  // ==================== EXPORT JSON & RESET ====================
  document.getElementById('btn-export-json').addEventListener('click', () => {
    const payload = {
      device: 'SonicFilter Pro-Q 3',
      exportedAt: new Date().toISOString(),
      peq: {
        enabled: engine.state.peqEnabled,
        phaseMode: engine.state.phaseMode,
        gainScalePct: engine.state.gainScalePct,
        bands: engine.state.bands
      },
      dsp: engine.state.dsp,
      master: {
        gainDb: engine.state.masterGainDb,
        dimmed: engine.state.masterDimmed,
        muted: engine.state.masterMuted
      },
      ioMatrix: matrixCtrl.getExportState()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sonic-proq3-config.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('已匯出 Pro-Q 3 / DSP / IO 設定檔 (JSON)');
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    presetSelect.value = 'default';
    peqCtrl.applyPreset('default');
    setPeqEnabled(true);
    engine.state.gainScalePct = 100;
    gainScaleLbl.textContent = '100%';
    engine.state.masterDimmed = false;
    engine.state.masterMuted = false;
    setMasterVolume(0);
    Object.assign(dspState, {
      crossoverEnabled: true, hpfFreq: 20, lpfFreq: 20000, slope: 12,
      compEnabled: true, compThresh: -18, compRatio: 3, compAttack: 10, compRelease: 180,
      delayEnabled: true, delayMs: 0, stereoWidth: 100, pan: 0,
      enhancerEnabled: true, bassBoost: 0, airExciter: 0, phaseInvert: false, monoSum: false
    });
    refreshAllDspSliders();
    btnPhaseInv.classList.remove('active');
    btnMono.classList.remove('active');
    syncSignalFlowChips();
    engine.applyDSP();
    matrixCtrl.reset();
    document.querySelectorAll('#matrix-presets .pq-seg').forEach(b => b.classList.toggle('active', b.dataset.mpreset === 'direct'));
    showToast('已還原全部設定為原廠預設值');
  });

  // ==================== FAR-RIGHT SEGMENTED GREEN-TO-YELLOW LED METER ====================
  const meterCanvas = document.getElementById('led-meter-canvas');
  const meterCtx = meterCanvas.getContext('2d');
  const peakReadout = document.getElementById('meter-peak-readout');
  const btnMeterMode = document.getElementById('btn-meter-mode');
  const grFillDsp = document.getElementById('gr-fill-dsp');
  const grReadoutDsp = document.getElementById('gr-readout-dsp');

  const meterPeaks = [0, 0, 0, 0, 0, 0];

  function resizeMeter() {
    const rect = meterCanvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = window.devicePixelRatio || 1;
    meterCanvas.width = Math.round(rect.width * dpr);
    meterCanvas.height = Math.round(rect.height * dpr);
    meterCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeMeter();
  window.addEventListener('resize', resizeMeter);

  btnMeterMode.addEventListener('click', () => {
    engine.state.surroundMode = !engine.state.surroundMode;
    btnMeterMode.innerHTML = engine.state.surroundMode
      ? '<span>L</span><span>C</span><span>R</span><span>Ls</span><span>Rs</span><span>LFE</span>'
      : '<span>L</span><span>R</span>';
    showToast(engine.state.surroundMode ? '電平表已切換：5.1 環繞 (6 聲道)' : '電平表已切換：立體聲 (L / R)');
  });

  function drawSegmentedLedMeter(channelsDb) {
    const rect = meterCanvas.parentElement.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w < 10 || h < 10) return;

    meterCtx.clearRect(0, 0, w, h);

    const chCount = engine.state.surroundMode ? 6 : 2;
    const chIndices = engine.state.surroundMode ? [0, 1, 2, 3, 4, 5] : [0, 2];
    const gap = chCount === 6 ? 2 : 6;
    const colW = (w - gap * (chCount - 1)) / chCount;

    const segH = 4;
    const segGap = 2;
    const numSegs = Math.floor(h / (segH + segGap));

    for (let i = 0; i < chCount; i++) {
      const db = channelsDb[chIndices[i]];
      const norm = Math.max(0, Math.min(1, (db + 60) / 60));
      meterPeaks[i] = Math.max(norm, meterPeaks[i] - 0.006);

      const litCount = Math.round(norm * numSegs);
      const peakIdx = Math.min(numSegs - 1, Math.round(meterPeaks[i] * numSegs));
      const x = i * (colW + gap);

      for (let s = 0; s < numSegs; s++) {
        const y = h - (s + 1) * (segH + segGap);
        const ratio = s / numSegs;

        // Authentic FabFilter green -> lime -> warm yellow -> red LED palette
        let activeColor = '#46b94e';
        if (ratio > 0.92) activeColor = '#ef4444';
        else if (ratio > 0.72) activeColor = '#d4c835';
        else if (ratio > 0.5) activeColor = '#84cc32';

        const isLit = s < litCount;
        const isPeak = s === peakIdx && meterPeaks[i] > 0.04;

        meterCtx.fillStyle = isLit || isPeak ? activeColor : 'rgba(255, 255, 255, 0.05)';
        meterCtx.fillRect(x, y, colW, segH);
      }
    }
  }

  // ==================== MAIN ANIMATION LOOP ====================
  function renderLoop() {
    if (currentTab === 'peq') peqCtrl.draw();

    const lv = engine.getLevels();
    drawSegmentedLedMeter(lv.ch);

    const maxDb = Math.max(...lv.ch);
    peakReadout.textContent = maxDb <= -58 ? '-∞' : maxDb.toFixed(1);

    if (grFillDsp && grReadoutDsp) {
      const grAbs = Math.min(20, Math.abs(lv.gr));
      grFillDsp.style.width = (grAbs / 20) * 100 + '%';
      grReadoutDsp.textContent = `${lv.gr.toFixed(1)} dB`;
    }

    requestAnimationFrame(renderLoop);
  }

  requestAnimationFrame(renderLoop);
})();
