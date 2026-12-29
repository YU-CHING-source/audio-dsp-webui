/**
 * SONIC MATRIX PRO — Interactive Drag-to-Toggle Dot-Matrix I/O Port Controller
 */

(function (global) {
  'use strict';

  const INPUT_PORTS = [
    { id: 'IN1', name: 'XLR Left',   enabled: true },
    { id: 'IN2', name: 'XLR Right',  enabled: true },
    { id: 'IN3', name: 'RCA Line L', enabled: true },
    { id: 'IN4', name: 'RCA Line R', enabled: true },
    { id: 'IN5', name: 'USB DAC L',  enabled: true },
    { id: 'IN6', name: 'USB DAC R',  enabled: true },
    { id: 'IN7', name: 'Optical',    enabled: true },
    { id: 'IN8', name: 'BT / Aux',   enabled: true }
  ];

  const OUTPUT_PORTS = [
    { id: 'OUT1', name: 'Main L',   enabled: true },
    { id: 'OUT2', name: 'Main R',   enabled: true },
    { id: 'OUT3', name: 'Sub Out',  enabled: true },
    { id: 'OUT4', name: 'Mon L',    enabled: true },
    { id: 'OUT5', name: 'Mon R',    enabled: true },
    { id: 'OUT6', name: 'Phones',   enabled: true },
    { id: 'OUT7', name: 'Aux Send', enabled: true },
    { id: 'OUT8', name: 'Coax Out', enabled: true }
  ];

  const DEFAULT_GPIO_PORTS = [
    { id: 'IO-01', name: 'AMP CH1 繼電器', on: true,  color: 'emerald' },
    { id: 'IO-02', name: 'AMP CH2 繼電器', on: true,  color: 'emerald' },
    { id: 'IO-03', name: 'SUB 重低音輸出', on: true,  color: 'emerald' },
    { id: 'IO-04', name: '耳擴輸出 Port',  on: true,  color: 'emerald' },
    { id: 'IO-05', name: '+48V 幻象 IN1',  on: false, color: 'amber-type' },
    { id: 'IO-06', name: '+48V 幻象 IN2',  on: false, color: 'amber-type' },
    { id: 'IO-07', name: '12V Trigger A',  on: true,  color: 'amber-type' },
    { id: 'IO-08', name: '12V Trigger B',  on: false, color: 'amber-type' },
    { id: 'IO-09', name: 'Optical 光纖埠', on: true,  color: 'cyan-type' },
    { id: 'IO-10', name: 'Coax 同軸數位',  on: true,  color: 'cyan-type' },
    { id: 'IO-11', name: 'USB-Audio Port', on: true,  color: 'cyan-type' },
    { id: 'IO-12', name: 'I2S Master Clk', on: false, color: 'cyan-type' },
    { id: 'IO-13', name: 'Bypass 類比直通', on: false, color: 'emerald' },
    { id: 'IO-14', name: '散熱風扇 PWM',   on: false, color: 'cyan-type' },
    { id: 'IO-15', name: 'GPIO AUX-1',     on: false, color: 'amber-type' },
    { id: 'IO-16', name: 'GPIO AUX-2',     on: false, color: 'amber-type' }
  ];

  class IOMatrixController {
    constructor(onNotify, onStateChange) {
      this.onNotify = onNotify || (() => {});
      this.onStateChange = onStateChange || (() => {});
      this.inputs = INPUT_PORTS.map(p => ({ ...p }));
      this.outputs = OUTPUT_PORTS.map(p => ({ ...p }));
      this.routes = Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => r === c)
      );
      this.gpioPorts = DEFAULT_GPIO_PORTS.map(p => ({ ...p }));

      // Drag-paint state for effortless multi-node toggling
      this.isPaintingMatrix = false;
      this.matrixPaintVal = true;
      this.isPaintingGpio = false;
      this.gpioPaintVal = true;

      this.matrixEl = document.getElementById('audio-dot-matrix');
      this.gpioGridEl = document.getElementById('gpio-dot-grid');
      this.ledBarEl = document.getElementById('led-dot-bar');
      this.bitmaskHexEl = document.getElementById('io-bitmask-hex');
      this.activeRoutesEl = document.getElementById('active-routes-count');

      global.addEventListener('pointerup', () => {
        this.isPaintingMatrix = false;
        this.isPaintingGpio = false;
      });

      this._bindBulkControls();
      this.renderMatrix();
      this.renderGPIO();
    }

    _bindBulkControls() {
      document.querySelectorAll('#matrix-presets .pq-seg').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#matrix-presets .pq-seg').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.applyMatrixPreset(btn.dataset.mpreset);
        });
      });

      const btnAllOn = document.getElementById('btn-io-all-on');
      const btnAllOff = document.getElementById('btn-io-all-off');
      if (btnAllOn) {
        btnAllOn.addEventListener('click', () => {
          this.gpioPorts.forEach(p => { p.on = true; });
          this.renderGPIO();
          this.onStateChange();
          this.onNotify('已開啟全部 16 組實體 I/O Port (0xFFFF)');
        });
      }
      if (btnAllOff) {
        btnAllOff.addEventListener('click', () => {
          this.gpioPorts.forEach(p => { p.on = false; });
          this.renderGPIO();
          this.onStateChange();
          this.onNotify('已關閉全部 16 組實體 I/O Port (0x0000)');
        });
      }
    }

    applyMatrixPreset(preset) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          this.routes[r][c] = false;
        }
      }

      if (preset === 'direct') {
        for (let i = 0; i < 8; i++) this.routes[i][i] = true;
        this.onNotify('I/O 矩陣已切換：1:1 直通模式');
      } else if (preset === 'stereo') {
        [0, 4].forEach(l => { this.routes[l][0] = true; this.routes[l][3] = true; this.routes[l][5] = true; });
        [1, 5].forEach(r => { this.routes[r][1] = true; this.routes[r][4] = true; this.routes[r][5] = true; });
        this.onNotify('I/O 矩陣已切換：立體聲多埠分發');
      } else if (preset === 'sub21') {
        this.routes[0][0] = true; this.routes[1][1] = true;
        this.routes[0][2] = true; this.routes[1][2] = true;
        this.routes[4][0] = true; this.routes[5][1] = true;
        this.routes[4][2] = true; this.routes[5][2] = true;
        this.onNotify('I/O 矩陣已切換：2.1 重低音分頻輸出');
      } else if (preset === 'broadcast') {
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) this.routes[r][c] = true;
        this.onNotify('I/O 矩陣已切換：全埠廣播矩陣');
      } else if (preset === 'clear') {
        this.onNotify('I/O 矩陣已全部斷開');
      }

      this.renderMatrix();
      this.onStateChange();
    }

    _setMatrixCell(rowIdx, colIdx, val, cellEl) {
      if (this.routes[rowIdx][colIdx] === val) return;
      this.routes[rowIdx][colIdx] = val;
      if (cellEl) {
        cellEl.classList.toggle('active', val);
        cellEl.setAttribute('aria-pressed', String(val));
        const inPort = this.inputs[rowIdx];
        const outPort = this.outputs[colIdx];
        cellEl.title = `${inPort.id} (${inPort.name}) → ${outPort.id} (${outPort.name}) : ${val ? 'ON' : 'OFF'}`;
      }
      this._updateMatrixCounters();
      this.onStateChange();
    }

    renderMatrix() {
      this.matrixEl.innerHTML = '';

      const corner = document.createElement('div');
      corner.className = 'mx-corner';
      corner.textContent = 'IN \\ OUT';
      this.matrixEl.appendChild(corner);

      this.outputs.forEach((outPort) => {
        const colBtn = document.createElement('button');
        colBtn.type = 'button';
        colBtn.className = `mx-col-head${outPort.enabled ? '' : ' port-off'}`;
        colBtn.title = `點擊開/關輸出埠 ${outPort.id} (${outPort.name})`;
        colBtn.innerHTML = `
          <span class="mx-port-code">${outPort.id}</span>
          <span class="mx-port-name">${outPort.name}</span>
          <span class="mx-port-pwr"></span>
        `;
        colBtn.addEventListener('click', () => {
          outPort.enabled = !outPort.enabled;
          this.renderMatrix();
          this.onStateChange();
          this.onNotify(`${outPort.id} (${outPort.name}) 輸出埠：${outPort.enabled ? '已開啟' : '已關閉'}`);
        });
        this.matrixEl.appendChild(colBtn);
      });

      this.inputs.forEach((inPort, rowIdx) => {
        const rowBtn = document.createElement('button');
        rowBtn.type = 'button';
        rowBtn.className = `mx-row-head${inPort.enabled ? '' : ' port-off'}`;
        rowBtn.title = `點擊開/關輸入埠 ${inPort.id} (${inPort.name})`;
        rowBtn.innerHTML = `
          <div class="mx-row-label">
            <span class="mx-port-code">${inPort.id}</span>
            <span class="mx-port-name">${inPort.name}</span>
          </div>
          <span class="mx-port-pwr"></span>
        `;
        rowBtn.addEventListener('click', () => {
          inPort.enabled = !inPort.enabled;
          this.renderMatrix();
          this.onStateChange();
          this.onNotify(`${inPort.id} (${inPort.name}) 輸入埠：${inPort.enabled ? '已開啟' : '已關閉'}`);
        });
        this.matrixEl.appendChild(rowBtn);

        this.outputs.forEach((outPort, colIdx) => {
          const isOn = this.routes[rowIdx][colIdx];
          const isPortMuted = !inPort.enabled || !outPort.enabled;

          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = `mx-cell${isOn ? ' active' : ''}${isPortMuted ? ' port-muted' : ''}`;
          cell.dataset.row = rowIdx;
          cell.dataset.col = colIdx;
          cell.setAttribute('aria-pressed', String(isOn));
          cell.title = `${inPort.id} (${inPort.name}) → ${outPort.id} (${outPort.name}) : ${isOn ? 'ON' : 'OFF'}`;
          cell.innerHTML = '<span class="mx-dot"></span>';

          // Click & Drag-to-paint support
          cell.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            this.isPaintingMatrix = true;
            this.matrixPaintVal = !this.routes[rowIdx][colIdx];
            this._setMatrixCell(rowIdx, colIdx, this.matrixPaintVal, cell);
          });

          cell.addEventListener('pointerenter', () => {
            this._highlightAxis(rowIdx, colIdx, true);
            if (this.isPaintingMatrix) {
              this._setMatrixCell(rowIdx, colIdx, this.matrixPaintVal, cell);
            }
          });

          cell.addEventListener('pointerleave', () => this._highlightAxis(rowIdx, colIdx, false));

          this.matrixEl.appendChild(cell);
        });
      });

      this._updateMatrixCounters();
    }

    _highlightAxis(rowIdx, colIdx, on) {
      this.matrixEl.querySelectorAll('.mx-cell').forEach(el => {
        const r = Number(el.dataset.row);
        const c = Number(el.dataset.col);
        el.classList.toggle('highlight-axis', on && (r === rowIdx || c === colIdx));
      });
    }

    getActiveRouteCount() {
      let count = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (this.routes[r][c] && this.inputs[r].enabled && this.outputs[c].enabled) count++;
        }
      }
      return count;
    }

    _updateMatrixCounters() {
      const count = this.getActiveRouteCount();
      if (this.activeRoutesEl) this.activeRoutesEl.textContent = String(count);
    }

    getBitmaskHex() {
      let bitmask = 0;
      this.gpioPorts.forEach((p, idx) => { if (p.on) bitmask |= (1 << idx); });
      return '0x' + bitmask.toString(16).toUpperCase().padStart(4, '0');
    }

    _setGpioPort(idx, val) {
      const port = this.gpioPorts[idx];
      if (!port || port.on === val) return;
      port.on = val;
      this.renderGPIO();
      this.onStateChange();
    }

    renderGPIO() {
      this.gpioGridEl.innerHTML = '';
      this.ledBarEl.innerHTML = '';

      this.gpioPorts.forEach((port, idx) => {
        const pip = document.createElement('div');
        pip.className = 'led-matrix-pip';
        pip.innerHTML = `
          <span class="led-pip-bulb${port.on ? ' on' : ''} ${port.color}"></span>
          <span class="led-pip-idx">${idx + 1}</span>
        `;
        this.ledBarEl.appendChild(pip);

        const pad = document.createElement('button');
        pad.type = 'button';
        pad.className = `io-pad${port.on ? ' on' : ''} ${port.color}`;
        pad.setAttribute('aria-pressed', String(port.on));
        pad.innerHTML = `
          <div class="io-pad-top">
            <span class="io-pad-id">${port.id}</span>
            <span class="io-pad-dot"></span>
          </div>
          <div class="io-pad-name">${port.name}</div>
          <div class="io-pad-state">${port.on ? 'ACTIVE · ON' : 'OFF'}</div>
        `;

        pad.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.isPaintingGpio = true;
          this.gpioPaintVal = !port.on;
          this._setGpioPort(idx, this.gpioPaintVal);
          this.onNotify(`${port.id} (${port.name})：${this.gpioPaintVal ? '已開啟 ON' : '已關閉 OFF'}`);
        });

        pad.addEventListener('pointerenter', () => {
          if (this.isPaintingGpio) {
            this._setGpioPort(idx, this.gpioPaintVal);
          }
        });

        this.gpioGridEl.appendChild(pad);
      });

      if (this.bitmaskHexEl) this.bitmaskHexEl.textContent = this.getBitmaskHex();
    }

    getExportState() {
      return {
        inputs: this.inputs,
        outputs: this.outputs,
        crosspointMatrix: this.routes,
        gpioBitmaskHex: this.getBitmaskHex(),
        gpioPorts: this.gpioPorts
      };
    }

    reset() {
      this.inputs = INPUT_PORTS.map(p => ({ ...p }));
      this.outputs = OUTPUT_PORTS.map(p => ({ ...p }));
      this.routes = Array.from({ length: 8 }, (_, r) =>
        Array.from({ length: 8 }, (_, c) => r === c)
      );
      this.gpioPorts = DEFAULT_GPIO_PORTS.map(p => ({ ...p }));
      this.renderMatrix();
      this.renderGPIO();
      this.onStateChange();
    }
  }

  global.IOMatrixController = IOMatrixController;
})(window);
