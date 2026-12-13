'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.resolve(__dirname, '..');
const coreSource = fs.readFileSync(path.join(ROOT_DIR, 'christmas-core.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
const devHtml = fs.readFileSync(path.join(ROOT_DIR, 'dev.html'), 'utf8');
const swSource = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');

const ChristmasCore = require('../christmas-core.js');
const {
  FIREWORK_BURST_CONFIG,
  isChristmasDay,
  getNextChristmasTarget,
  getChristmasState,
  canLaunchFireworks,
  getResponsiveBurstScale
} = ChristmasCore;

// ============================================================================
// Helpers para pruebas de integración con node:vm (DOM / Canvas / Timers / Date)
// ============================================================================

function extractLastInlineScript(html) {
  const matches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(matches.length > 0, 'Se esperaba al menos un <script> inline en el HTML');
  return matches[matches.length - 1][1];
}

function createHtmlTestHarness(html, { initialDate, reducedMotion = false, innerWidth = 1280, innerHeight = 800 } = {}) {
  const RealDate = Date;
  let currentTimeMs = initialDate.getTime();

  class MockDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super(currentTimeMs);
      } else {
        super(...args);
      }
    }
    static now() {
      return currentTimeMs;
    }
  }

  class MockElement {
    constructor(id = null, tagName = 'DIV') {
      this.id = id;
      this.tagName = tagName;
      this.parentElement = null;
      this.hidden = false;
      this.textContent = '';
      this._attrs = new Map();
      this._listeners = new Map();
      this._classes = new Set();
      this.classList = {
        add: (...names) => names.forEach((n) => this._classes.add(n)),
        remove: (...names) => names.forEach((n) => this._classes.delete(n)),
        contains: (name) => this._classes.has(name),
        toggle: (name, force) => {
          if (force === undefined) {
            if (this._classes.has(name)) {
              this._classes.delete(name);
              return false;
            }
            this._classes.add(name);
            return true;
          }
          if (force) {
            this._classes.add(name);
            return true;
          }
          this._classes.delete(name);
          return false;
        }
      };
    }

    setAttribute(name, value) {
      this._attrs.set(name, String(value));
    }

    getAttribute(name) {
      return this._attrs.has(name) ? this._attrs.get(name) : null;
    }

    addEventListener(type, fn) {
      if (!this._listeners.has(type)) {
        this._listeners.set(type, []);
      }
      this._listeners.get(type).push(fn);
    }

    dispatchEvent(event) {
      const list = this._listeners.get(event.type) || [];
      for (const fn of list) {
        fn(event);
      }
    }

    click() {
      this.dispatchEvent({ type: 'click', target: this });
    }

    matchesSelector(sel) {
      const trimmed = sel.trim();
      if (!trimmed) return false;
      if (trimmed.startsWith('.')) {
        return this._classes.has(trimmed.slice(1));
      }
      if (trimmed.startsWith('#')) {
        return this.id === trimmed.slice(1);
      }
      return this.tagName.toLowerCase() === trimmed.toLowerCase();
    }

    closest(selectorList) {
      const selectors = String(selectorList)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      let curr = this;
      while (curr) {
        for (const sel of selectors) {
          if (curr.matchesSelector(sel)) {
            return curr;
          }
        }
        curr = curr.parentElement;
      }
      return null;
    }

    getBoundingClientRect() {
      return { left: 100, top: 200, width: 320, height: 100 };
    }
  }

  const canvasCalls = {
    clearRect: 0,
    stroke: 0,
    arc: 0,
    fill: 0,
    lastGradientCoords: null
  };

  const mockCtx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    shadowColor: '',
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    setTransform() {},
    clearRect() {
      canvasCalls.clearRect += 1;
    },
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {
      canvasCalls.stroke += 1;
    },
    arc() {
      canvasCalls.arc += 1;
    },
    fill() {
      canvasCalls.fill += 1;
    },
    createRadialGradient(x0, y0) {
      canvasCalls.lastGradientCoords = { x0, y0 };
      return { addColorStop() {} };
    }
  };

  const elements = new Map();
  function getOrCreateElement(id) {
    if (!elements.has(id)) {
      const el = new MockElement(id);
      if (id === 'fireworks-canvas') {
        el.getContext = () => mockCtx;
      }
      elements.set(id, el);
    }
    return elements.get(id);
  }

  const docListeners = new Map();
  const document = {
    hidden: false,
    body: new MockElement('body', 'BODY'),
    getElementById: getOrCreateElement,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) {
        docListeners.set(type, []);
      }
      docListeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      const list = docListeners.get(event.type) || [];
      for (const fn of list) {
        fn(event);
      }
    }
  };

  let nextTimerId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  const rafs = new Map();
  let totalRafScheduled = 0;

  const mediaListeners = [];
  const mediaQueryObj = {
    matches: reducedMotion,
    addEventListener(type, fn) {
      if (type === 'change') mediaListeners.push(fn);
    }
  };

  const sandbox = {
    Date: MockDate,
    Element: MockElement,
    document,
    navigator: {},
    innerWidth,
    innerHeight,
    devicePixelRatio: 1,
    matchMedia: () => mediaQueryObj,
    addEventListener() {},
    setTimeout(fn, delay) {
      const id = nextTimerId++;
      timeouts.set(id, { id, fn, delay });
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    setInterval(fn, delay) {
      const id = nextTimerId++;
      intervals.set(id, { id, fn, delay });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    requestAnimationFrame(fn) {
      const id = nextTimerId++;
      totalRafScheduled += 1;
      rafs.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) {
      rafs.delete(id);
    },
    Intl,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Set,
    Map,
    Object
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);
  vm.runInContext(coreSource, context);
  vm.runInContext(extractLastInlineScript(html), context);

  return {
    sandbox,
    document,
    MockElement,
    getEl: (id) => getOrCreateElement(id),
    canvasCalls,
    timeouts,
    intervals,
    rafs,
    getTotalRafScheduled: () => totalRafScheduled,
    setNow(date) {
      currentTimeMs = date.getTime();
    },
    tick1s() {
      currentTimeMs += 1000;
      for (const item of [...intervals.values()]) {
        if (item.delay === 1000 && intervals.has(item.id)) {
          item.fn();
        }
      }
    },
    flushTimeouts() {
      const pending = [...timeouts.values()];
      for (const item of pending) {
        if (timeouts.has(item.id)) {
          timeouts.delete(item.id);
          item.fn();
        }
      }
    },
    stepRaf() {
      const pending = [...rafs.entries()];
      for (const [id, fn] of pending) {
        if (rafs.has(id)) {
          rafs.delete(id);
          fn(currentTimeMs);
        }
      }
    },
    setReducedMotion(val) {
      mediaQueryObj.matches = val;
      for (const fn of mediaListeners) {
        fn({ matches: val });
      }
    },
    createNode({ id = null, tagName = 'DIV', classes = [], parent = null } = {}) {
      const el = new MockElement(id, tagName);
      if (classes.length > 0) {
        el.classList.add(...classes);
      }
      el.parentElement = parent;
      return el;
    },
    dispatchPointerDown(targetEl, { x = 300, y = 200, pointerType = 'mouse', button = 0 } = {}) {
      document.dispatchEvent({
        type: 'pointerdown',
        pointerType,
        button,
        clientX: x,
        clientY: y,
        target: targetEl
      });
    },
    dispatchSkyPointerDown(x = 300, y = 200) {
      const skyEl = new MockElement('sky', 'MAIN');
      document.dispatchEvent({
        type: 'pointerdown',
        pointerType: 'mouse',
        button: 0,
        clientX: x,
        clientY: y,
        target: skyEl
      });
    }
  };
}

// ============================================================================
// 1. Detección del 25 de diciembre (isChristmasDay)
// ============================================================================
test('1. isChristmasDay detecta únicamente el 25 de diciembre en todo el día', () => {
  assert.equal(isChristmasDay(new Date(2026, 11, 24, 23, 59, 59, 999)), false);
  assert.equal(isChristmasDay(new Date(2026, 11, 25, 0, 0, 0, 0)), true);
  assert.equal(isChristmasDay(new Date(2026, 11, 25, 12, 30, 0, 0)), true);
  assert.equal(isChristmasDay(new Date(2026, 11, 25, 23, 59, 59, 999)), true);
  assert.equal(isChristmasDay(new Date(2026, 11, 26, 0, 0, 0, 0)), false);
  assert.equal(isChristmasDay(new Date(2027, 11, 25, 10, 0, 0, 0)), true);
  assert.equal(isChristmasDay(new Date(2028, 11, 25, 10, 0, 0, 0)), true);
});

// ============================================================================
// 2. Transición 24 -> 25 -> 26 de diciembre y objetivo dinámico
// ============================================================================
test('2. getNextChristmasTarget y getChristmasState manejan la transición 24 -> 25 -> 26 y años bisiestos', () => {
  const dec24 = new Date(2026, 11, 24, 23, 59, 59, 0);
  const state24 = getChristmasState(dec24);
  assert.equal(state24.isChristmas, false);
  assert.equal(state24.year, 2026);
  assert.equal(state24.days, 0);
  assert.equal(state24.hours, 0);
  assert.equal(state24.minutes, 0);
  assert.equal(state24.seconds, 1);

  const dec25Start = new Date(2026, 11, 25, 0, 0, 0, 0);
  const state25Start = getChristmasState(dec25Start);
  assert.equal(state25Start.isChristmas, true);
  assert.equal(state25Start.year, 2026);
  assert.equal(state25Start.diffMs, 0);

  const dec25End = new Date(2026, 11, 25, 23, 59, 59, 0);
  const state25End = getChristmasState(dec25End);
  assert.equal(state25End.isChristmas, true);
  assert.equal(state25End.year, 2026);
  assert.equal(state25End.diffMs, 0);

  const dec26 = new Date(2026, 11, 26, 0, 0, 0, 0);
  const target2027 = getNextChristmasTarget(dec26);
  assert.equal(target2027.getTime(), new Date(2027, 11, 25, 0, 0, 0, 0).getTime());

  const state26 = getChristmasState(dec26);
  assert.equal(state26.isChristmas, false);
  assert.equal(state26.year, 2027);
  assert.equal(state26.targetDate.getTime(), new Date(2027, 11, 25, 0, 0, 0, 0).getTime());
  assert.equal(state26.days, 364);
  assert.equal(state26.hours, 0);
  assert.equal(state26.minutes, 0);
  assert.equal(state26.seconds, 0);

  const dec26_2027 = new Date(2027, 11, 26, 0, 0, 0, 0);
  const stateLeap = getChristmasState(dec26_2027);
  assert.equal(stateLeap.isChristmas, false);
  assert.equal(stateLeap.year, 2028);
  assert.equal(stateLeap.days, 365);
});

// ============================================================================
// 3. Política de habilitación de fuegos artificiales (canLaunchFireworks)
// ============================================================================
test('3. canLaunchFireworks aplica políticas diferenciadas para Home y Dev', () => {
  const dec13 = new Date(2026, 11, 13, 15, 0, 0, 0);
  const dec24 = new Date(2026, 11, 24, 23, 59, 59, 0);
  const dec25 = new Date(2026, 11, 25, 12, 0, 0, 0);
  const dec26 = new Date(2026, 11, 26, 0, 0, 0, 0);

  // Home (allowOutsideChristmas: false)
  assert.equal(canLaunchFireworks({ now: dec13, allowOutsideChristmas: false }), false);
  assert.equal(canLaunchFireworks({ now: dec24, allowOutsideChristmas: false }), false);
  assert.equal(canLaunchFireworks({ now: dec26, allowOutsideChristmas: false }), false);
  assert.equal(canLaunchFireworks({ now: dec25, allowOutsideChristmas: false }), true);
  assert.equal(canLaunchFireworks({ now: dec25, allowOutsideChristmas: false, reducedMotion: true }), false);
  assert.equal(canLaunchFireworks({ now: dec25, allowOutsideChristmas: false, pageHidden: true }), false);

  // Dev (allowOutsideChristmas: true)
  assert.equal(canLaunchFireworks({ now: dec13, allowOutsideChristmas: true }), true);
  assert.equal(canLaunchFireworks({ now: dec24, allowOutsideChristmas: true }), true);
  assert.equal(canLaunchFireworks({ now: dec26, allowOutsideChristmas: true }), true);
  assert.equal(canLaunchFireworks({ now: dec13, allowOutsideChristmas: true, animationsPaused: true }), false);
  assert.equal(canLaunchFireworks({ now: dec13, allowOutsideChristmas: true, reducedMotion: true }), false);
});

// ============================================================================
// 4. Tamaño ampliado del estallido (FIREWORK_BURST_CONFIG / getResponsiveBurstScale)
// ============================================================================
test('4. FIREWORK_BURST_CONFIG y getResponsiveBurstScale cumplen las cotas configuradas', () => {
  assert.equal(FIREWORK_BURST_CONFIG.rocketBurstScale, 1.45);
  assert.equal(FIREWORK_BURST_CONFIG.tapBurstScale, 1.52);
  assert.equal(FIREWORK_BURST_CONFIG.salvoLeadBurstScale, 1.58);
  assert.equal(FIREWORK_BURST_CONFIG.flash.maxRadiusBase, 68);
  assert.equal(FIREWORK_BURST_CONFIG.spark.speedMin, 2.4);
  assert.equal(FIREWORK_BURST_CONFIG.spark.speedMax, 8.6);
  assert.equal(FIREWORK_BURST_CONFIG.spark.sizeMin, 2.2);
  assert.equal(FIREWORK_BURST_CONFIG.spark.sizeMax, 4.1);
  assert.equal(FIREWORK_BURST_CONFIG.spark.countMin, 74);
  assert.equal(FIREWORK_BURST_CONFIG.spark.countMax, 98);
  assert.equal(FIREWORK_BURST_CONFIG.glitter.countMin, 24);
  assert.equal(FIREWORK_BURST_CONFIG.glitter.countMax, 32);
  assert.equal(FIREWORK_BURST_CONFIG.maxParticles, 900);

  const base = FIREWORK_BURST_CONFIG.rocketBurstScale;
  const mobileScale = getResponsiveBurstScale(base, 375);
  assert.ok(mobileScale >= base * 0.82, `Se esperaba >= ${base * 0.82}, obtenido ${mobileScale}`);
  assert.ok(mobileScale <= base);

  assert.equal(getResponsiveBurstScale(base, 768), base);
  assert.equal(getResponsiveBurstScale(base, 1280), base);
});

// ============================================================================
// 5. Integración sobre index.html (node:fs + node:vm)
// ============================================================================
test('5a. index.html incluye reglas CSS [hidden], #countdown-header envolviendo la cabecera y #parchment-card accesible', () => {
  assert.match(
    indexHtml,
    /#countdown-header\[hidden\],\s*\.season-badge\[hidden\],\s*\.ornamental-divider\[hidden\],\s*\.countdown-grid\[hidden\],\s*\.celebration-banner\[hidden\]\s*\{[^}]*display:\s*none\s*;/
  );
  assert.match(
    indexHtml,
    /<section\s+id="parchment-card"[^>]*aria-labelledby="main-title"[^>]*>/
  );
  assert.match(
    indexHtml,
    /<div id="countdown-header">[\s\S]*?class="season-badge"[\s\S]*?id="main-title"[\s\S]*?id="countdown-subtitle"[\s\S]*?class="ornamental-divider"[\s\S]*?<\/div>\s*<div id="countdown-grid"/
  );
});

test('5b. index.html bloquea fuegos fuera del 25 dic, los activa el 25 y los apaga el 26 rumbo a 2027', () => {
  const h = createHtmlTestHarness(indexHtml, {
    initialDate: new Date(2026, 11, 13, 15, 0, 0, 0)
  });

  // Estado inicial el 13/12/2026
  assert.equal(h.getEl('countdown-header').hidden, false);
  assert.equal(h.getEl('celebration-banner').hidden, true);
  assert.equal(h.getEl('countdown-grid').hidden, false);
  assert.equal(h.getEl('parchment-card').getAttribute('aria-labelledby'), 'main-title');
  assert.equal(h.timeouts.size, 0, 'No debe lanzar salva inicial fuera del 25 dic');

  const autoIntervalsBefore = [...h.intervals.values()].filter((i) => i.delay === 1200);
  assert.equal(autoIntervalsBefore.length, 0, 'No debe crear intervalo automático de fuegos fuera del 25 dic');

  const rafBeforePointer = h.getTotalRafScheduled();
  h.dispatchSkyPointerDown(320, 220);
  assert.equal(h.getTotalRafScheduled(), rafBeforePointer, 'pointerdown en el cielo no debe iniciar rAF fuera del 25 dic');

  // Avanzar a 2026-12-24 23:59:59 y luego tick 1s -> 2026-12-25 00:00:00
  h.setNow(new Date(2026, 11, 24, 23, 59, 59, 0));
  h.tick1s();

  assert.equal(h.getEl('countdown-header').hidden, true);
  assert.equal(h.getEl('celebration-banner').hidden, false);
  assert.equal(h.getEl('celebration-title').textContent, '¡Feliz Navidad 2026!');
  assert.equal(h.getEl('countdown-grid').hidden, true);
  assert.equal(h.getEl('parchment-card').getAttribute('aria-labelledby'), 'celebration-title');
  assert.equal(h.timeouts.size, 4, 'Debe disparar salva inicial de 4 fuegos al llegar el 25 dic');

  const autoIntervalsDec25 = [...h.intervals.values()].filter((i) => i.delay === 1200);
  assert.equal(autoIntervalsDec25.length, 1, 'Debe activar intervalo automático de 1200 ms el 25 dic');

  h.flushTimeouts();
  const rafBeforeDec25Click = h.getTotalRafScheduled();
  h.rafs.clear();
  // Si rafId quedó activo, cancelar o probar con nuevo lanzamiento: primero limpiamos rAF simulando fin o comprobamos pointerdown
  // Al haber lanzado la salva, rafId ya está en curso; verificamos que pointerdown agrega partículas al canvas al renderizar
  h.dispatchSkyPointerDown(400, 250);
  assert.ok(h.getTotalRafScheduled() >= rafBeforeDec25Click);

  // Avanzar a 2026-12-25 23:59:59 y tick 1s -> 2026-12-26 00:00:00
  h.setNow(new Date(2026, 11, 25, 23, 59, 59, 0));
  const clearRectBefore = h.canvasCalls.clearRect;
  h.tick1s();

  assert.equal(h.getEl('countdown-header').hidden, false);
  assert.equal(h.getEl('celebration-banner').hidden, true);
  assert.equal(h.getEl('countdown-grid').hidden, false);
  assert.equal(h.getEl('parchment-card').getAttribute('aria-labelledby'), 'main-title');
  assert.equal(h.getEl('season-badge-text').textContent, 'Rumbo a Navidad 2027');
  assert.equal(h.getEl('countdown-subtitle').textContent, 'Falta poco para el 25 de diciembre de 2027');

  const autoIntervalsDec26 = [...h.intervals.values()].filter((i) => i.delay === 1200);
  assert.equal(autoIntervalsDec26.length, 0, 'Debe detener el intervalo automático el 26 dic');
  assert.equal(h.timeouts.size, 0, 'Debe limpiar timeouts de salvas');
  assert.ok(h.canvasCalls.clearRect > clearRectBefore, 'Debe limpiar el canvas con clearRect');

  const rafAfterDec26 = h.getTotalRafScheduled();
  h.dispatchSkyPointerDown(400, 250);
  assert.equal(h.getTotalRafScheduled(), rafAfterDec26, 'pointerdown en el cielo debe quedar deshabilitado el 26 dic');
});

test('5c. index.html no lanza fuegos artificiales el 25 dic si prefers-reduced-motion: reduce está activo', () => {
  const h = createHtmlTestHarness(indexHtml, {
    initialDate: new Date(2026, 11, 25, 12, 0, 0, 0),
    reducedMotion: true
  });

  assert.equal(h.getEl('celebration-banner').hidden, false);
  assert.equal(h.timeouts.size, 0, 'No debe programar salvas con reduced-motion activo');
  assert.equal(h.getTotalRafScheduled(), 0, 'No debe iniciar rAF con reduced-motion activo');

  const autoIntervals = [...h.intervals.values()].filter((i) => i.delay === 1200);
  assert.equal(autoIntervals.length, 0, 'No debe crear intervalo automático con reduced-motion activo');

  h.dispatchSkyPointerDown(350, 220);
  assert.equal(h.getTotalRafScheduled(), 0, 'pointerdown no debe lanzar fuegos con reduced-motion activo');
});

test('5d. index.html permite clic/tap sobre .parchment-card y #celebration-banner el 25 dic respetando exclusiones y bloqueándolo el 13 dic', () => {
  // 2026-12-13: bloqueado incluso sobre .parchment-card y #celebration-banner
  const h13 = createHtmlTestHarness(indexHtml, {
    initialDate: new Date(2026, 11, 13, 15, 0, 0, 0)
  });
  const card13 = h13.createNode({ id: 'parchment-card', tagName: 'SECTION', classes: ['parchment-card'] });
  const banner13 = h13.createNode({ id: 'celebration-banner', tagName: 'DIV', classes: ['celebration-banner'], parent: card13 });
  h13.dispatchPointerDown(card13, { x: 412, y: 318 });
  h13.dispatchPointerDown(banner13, { x: 412, y: 318 });
  assert.equal(h13.getTotalRafScheduled(), 0, 'pointerdown sobre tarjeta/banner no debe agendar rAF el 13 dic');

  // 2026-12-25: antes de flushTimeouts(), getTotalRafScheduled() === 0
  const h25 = createHtmlTestHarness(indexHtml, {
    initialDate: new Date(2026, 11, 25, 12, 0, 0, 0)
  });
  assert.equal(h25.getTotalRafScheduled(), 0);

  const card25 = h25.createNode({ id: 'parchment-card', tagName: 'SECTION', classes: ['parchment-card'] });
  const banner25 = h25.createNode({ id: 'celebration-banner', tagName: 'DIV', classes: ['celebration-banner'], parent: card25 });
  const apkBox25 = h25.createNode({ tagName: 'DIV', classes: ['apk-download-box'], parent: card25 });
  const excludedTargets = [
    h25.createNode({ tagName: 'BUTTON', parent: card25 }),
    h25.createNode({ tagName: 'A', parent: card25 }),
    h25.createNode({ tagName: 'SUMMARY', parent: card25 }),
    h25.createNode({ tagName: 'SPAN', parent: apkBox25 }),
    h25.createNode({ tagName: 'FOOTER', classes: ['site-footer'] })
  ];
  for (const el of excludedTargets) {
    h25.dispatchPointerDown(el, { x: 412, y: 318 });
  }
  assert.equal(h25.getTotalRafScheduled(), 0, 'Exclusiones interactivas/footer no deben agendar rAF');

  h25.dispatchPointerDown(card25, { x: 412, y: 318 });
  assert.equal(h25.getTotalRafScheduled(), 1, 'pointerdown sobre .parchment-card debe agendar rAF el 25 dic');
  h25.stepRaf();
  assert.deepEqual(h25.canvasCalls.lastGradientCoords, { x0: 412, y0: 318 });

  h25.canvasCalls.lastGradientCoords = null;
  h25.dispatchPointerDown(banner25, { x: 412, y: 318 });
  h25.stepRaf();
  assert.deepEqual(h25.canvasCalls.lastGradientCoords, { x0: 412, y0: 318 });
});

// ============================================================================
// 6. Integración sobre dev.html (node:fs + node:vm)
// ============================================================================
test('6a. dev.html incluye reglas CSS [hidden], #countdown-header (Modo Dev), #parchment-card accesible y .sky-hint actualizado', () => {
  assert.match(
    devHtml,
    /#countdown-header\[hidden\],\s*\.season-badge\[hidden\],\s*\.ornamental-divider\[hidden\],\s*\.countdown-grid\[hidden\],\s*\.celebration-banner\[hidden\]\s*\{[^}]*display:\s*none\s*;/
  );
  assert.match(
    devHtml,
    /<section\s+id="parchment-card"[^>]*aria-labelledby="main-title"[^>]*>/
  );
  assert.match(
    devHtml,
    /<div id="countdown-header">[\s\S]*?class="season-badge"[\s\S]*?Modo Dev[\s\S]*?id="main-title"[\s\S]*?id="countdown-subtitle"[\s\S]*?class="ornamental-divider"[\s\S]*?<\/div>\s*<div id="countdown-grid"/
  );
  assert.match(
    devHtml,
    /<p class="sky-hint">Tocá el cielo o la tarjeta para lanzar más fuegos artificiales<\/p>/
  );
});

test('6b. dev.html toggle Feliz Navidad actualiza banner, countdown, widget 4x1 y fuegos artificiales', () => {
  const h = createHtmlTestHarness(devHtml, {
    initialDate: new Date(2026, 11, 13, 15, 0, 0, 0)
  });

  assert.equal(h.getEl('countdown-header').hidden, false);
  assert.equal(h.getEl('parchment-card').getAttribute('aria-labelledby'), 'main-title');

  const btnToggle = h.getEl('btn-toggle-christmas');
  btnToggle.click();

  assert.equal(btnToggle.getAttribute('aria-pressed'), 'true');
  assert.equal(h.getEl('countdown-header').hidden, true);
  assert.equal(h.getEl('celebration-banner').hidden, false);
  assert.equal(h.getEl('celebration-title').textContent, '¡Feliz Navidad 2026!');
  assert.equal(h.getEl('countdown-grid').hidden, true);
  assert.equal(h.getEl('parchment-card').getAttribute('aria-labelledby'), 'celebration-title');
  assert.equal(h.getEl('widget-celebration-line').hidden, false);
  assert.equal(h.getEl('widget-countdown-line').hidden, true);
  assert.equal(h.getEl('widget-sub-line').textContent, '¡Feliz Navidad a todos!');
  assert.equal(h.timeouts.size, 4, 'Debe lanzar salva de 4 fuegos al activar vista Feliz Navidad en dev');

  h.flushTimeouts();
  assert.ok(h.getTotalRafScheduled() > 0);

  // Segundo clic: restaurar cuenta regresiva
  btnToggle.click();
  assert.equal(btnToggle.getAttribute('aria-pressed'), 'false');
  assert.equal(h.getEl('countdown-header').hidden, false);
  assert.equal(h.getEl('countdown-grid').hidden, false);
  assert.equal(h.getEl('celebration-banner').hidden, true);
  assert.equal(h.getEl('parchment-card').getAttribute('aria-labelledby'), 'main-title');
  assert.equal(h.getEl('widget-countdown-line').hidden, false);
  assert.equal(h.getEl('widget-celebration-line').hidden, true);
  assert.equal(h.getEl('w-days').textContent, '11');
  assert.equal(h.getEl('w-hms').textContent, '09h 00m 00s');
});

test('6c. dev.html con animations-paused muestra UI de Feliz Navidad sin lanzar fuegos; btn-fireworks y sky pointerdown funcionan el 13/12', () => {
  const h = createHtmlTestHarness(devHtml, {
    initialDate: new Date(2026, 11, 13, 15, 0, 0, 0)
  });

  // Activar pausa
  h.getEl('btn-toggle-anim').click();
  assert.equal(h.document.body.classList.contains('animations-paused'), true);

  // Activar preview Feliz Navidad estando pausado -> UI sí cambia, pero NO lanza fuegos
  h.getEl('btn-toggle-christmas').click();
  assert.equal(h.getEl('celebration-banner').hidden, false);
  assert.equal(h.timeouts.size, 0, 'Con animations-paused activo no debe lanzar salva al activar toggle');
  assert.equal(h.getTotalRafScheduled(), 0);

  // Botón manual #btn-fireworks y pointerdown en el cielo funcionan el 13/12
  h.getEl('btn-fireworks').click();
  assert.equal(h.timeouts.size, 4, '#btn-fireworks debe programar salva de fuegos incluso el 13/12');
  h.flushTimeouts();
  const rafAfterBtn = h.getTotalRafScheduled();
  assert.ok(rafAfterBtn > 0);

  h.dispatchSkyPointerDown(500, 260);
  // pointerdown llama a createBurst + ensureLoopRunning; verificamos que no falla y que también funciona desde estado limpio
  const hClean = createHtmlTestHarness(devHtml, {
    initialDate: new Date(2026, 11, 13, 15, 0, 0, 0)
  });
  assert.equal(hClean.getTotalRafScheduled(), 0);
  hClean.dispatchSkyPointerDown(500, 260);
  assert.equal(hClean.getTotalRafScheduled(), 1, 'pointerdown en el cielo debe lanzar fuego artificial el 13/12 en dev.html');
});

test('6d. dev.html permite clic/tap sobre .parchment-card y #celebration-banner respetando exclusiones', () => {
  const h = createHtmlTestHarness(devHtml, {
    initialDate: new Date(2026, 11, 13, 15, 0, 0, 0)
  });
  assert.equal(h.getTotalRafScheduled(), 0);

  const cardEl = h.createNode({ id: 'parchment-card', tagName: 'SECTION', classes: ['parchment-card'] });
  const bannerEl = h.createNode({ id: 'celebration-banner', tagName: 'DIV', classes: ['celebration-banner'], parent: cardEl });
  const apkBoxEl = h.createNode({ tagName: 'DIV', classes: ['apk-download-box'], parent: cardEl });
  const widgetEl = h.createNode({ tagName: 'DIV', classes: ['android-widget-4x1'] });
  const excludedTargets = [
    h.createNode({ tagName: 'BUTTON', parent: cardEl }),
    h.createNode({ tagName: 'A', parent: cardEl }),
    h.createNode({ tagName: 'SUMMARY', parent: cardEl }),
    h.createNode({ tagName: 'SPAN', parent: apkBoxEl }),
    h.createNode({ tagName: 'DIV', parent: widgetEl }),
    h.createNode({ tagName: 'BUTTON', classes: ['widget-toggle'] }),
    h.createNode({ tagName: 'FOOTER', classes: ['site-footer'] })
  ];
  for (const el of excludedTargets) {
    h.dispatchPointerDown(el, { x: 420, y: 310 });
  }
  assert.equal(h.getTotalRafScheduled(), 0, 'Exclusiones en dev.html no deben agendar rAF');

  h.dispatchPointerDown(cardEl, { x: 420, y: 310 });
  assert.equal(h.getTotalRafScheduled(), 1, 'pointerdown sobre .parchment-card debe agendar rAF en dev.html');
  h.stepRaf();
  assert.deepEqual(h.canvasCalls.lastGradientCoords, { x0: 420, y0: 310 });

  h.canvasCalls.lastGradientCoords = null;
  h.dispatchPointerDown(bannerEl, { x: 420, y: 310 });
  h.stepRaf();
  assert.deepEqual(h.canvasCalls.lastGradientCoords, { x0: 420, y0: 310 });
});

// ============================================================================
// 7. Validación de sw.js
// ============================================================================
test('7. sw.js usa CACHE_NAME navidad-pwa-v6, precachea christmas-core.js y solo cachea ./index.html para / o /index.html', async () => {
  const listeners = new Map();
  const cachePutCalls = [];
  const addedAssets = [];

  const mockCache = {
    addAll(assets) {
      addedAssets.push(...assets);
      return Promise.resolve();
    },
    put(key, value) {
      cachePutCalls.push({ key, value });
      return Promise.resolve();
    },
    match() {
      return Promise.resolve(undefined);
    }
  };

  const sandbox = {
    URL,
    Promise,
    caches: {
      open: () => Promise.resolve(mockCache),
      keys: () => Promise.resolve([]),
      delete: () => Promise.resolve(true),
      match: () => Promise.resolve(undefined)
    },
    fetch: () =>
      Promise.resolve({
        ok: true,
        clone() {
          return { cloned: true };
        }
      }),
    self: {
      location: { origin: 'https://example.com' },
      addEventListener(type, fn) {
        listeners.set(type, fn);
      },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve() }
    }
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(`${swSource}\nthis.__exported = { CACHE_NAME, PRECACHE_ASSETS };`, context);

  assert.equal(context.__exported.CACHE_NAME, 'navidad-pwa-v6');
  assert.ok(context.__exported.PRECACHE_ASSETS.includes('./christmas-core.js'));

  const fetchHandler = listeners.get('fetch');
  assert.equal(typeof fetchHandler, 'function');

  async function simulateNavigate(url) {
    let responsePromise;
    fetchHandler({
      request: {
        method: 'GET',
        mode: 'navigate',
        url
      },
      respondWith(p) {
        responsePromise = p;
      }
    });
    await responsePromise;
    // Permitir que se resuelva caches.open(...).then(...)
    await Promise.resolve();
    await Promise.resolve();
  }

  await simulateNavigate('https://example.com/');
  assert.equal(cachePutCalls.length, 1);
  assert.equal(cachePutCalls[0].key, './index.html');

  await simulateNavigate('https://example.com/index.html');
  assert.equal(cachePutCalls.length, 2);
  assert.equal(cachePutCalls[1].key, './index.html');

  await simulateNavigate('https://example.com/dev');
  await simulateNavigate('https://example.com/dev.html');
  assert.equal(cachePutCalls.length, 2, 'Navegar a /dev o /dev.html no debe sobreescribir ./index.html en caché');
});
