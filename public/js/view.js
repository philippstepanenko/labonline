import { state } from './state.js';
import { BoardRenderer } from './render.js';
import {
  clampViewTiles,
  DEFAULT_VIEW_TILES,
  isOverview,
  MAX_VIEW_TILES,
  MIN_VIEW_TILES,
  ZOOM_STEP,
} from './camera.js';
import { toast } from './ui.js';

const STORAGE_KEY = 'labout.view-mode';
const ZOOM_STORAGE_KEY = 'labout.zoom';
const DEFAULT_MODE = '2d';

function readMode() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === '3d' ? '3d' : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
}

function storeMode(mode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Хранилище может быть недоступно в приватном режиме.
  }
}

function readZoom() {
  try {
    const value = window.localStorage.getItem(ZOOM_STORAGE_KEY);
    if (value === null) return DEFAULT_VIEW_TILES;
    return clampViewTiles(Number(value));
  } catch {
    return DEFAULT_VIEW_TILES;
  }
}

function storeZoom(value) {
  try {
    window.localStorage.setItem(ZOOM_STORAGE_KEY, String(value));
  } catch {
    // Хранилище может быть недоступно в приватном режиме.
  }
}

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export class ViewManager {
  constructor({ canvas2d, canvas3d, toggleRoot, zoomRoot }) {
    this.canvas2d = canvas2d;
    this.canvas3d = canvas3d;
    this.toggleRoot = toggleRoot;
    this.zoomRoot = zoomRoot;
    this.renderer2d = new BoardRenderer(canvas2d);
    this.renderer3d = null;
    this.mode = DEFAULT_MODE;
    this.lastState = null;
    this.unsupported = false;
    this.loading3d = false;
    this.resizeObserver = null;
    this.resizeFrame = 0;
    this.resizeForced = false;
    this.lastSize = '';
  }

  attach() {
    if (this.toggleRoot) {
      this.toggleRoot.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-view]');
        if (!button || button.disabled) return;
        this.setMode(button.dataset.view);
      });
    }

    this.mode = readMode();
    state.viewTiles = readZoom();
    this.attachZoom();
    this.applyMode();
    this.observeResize();
  }

  attachZoom() {
    if (!this.zoomRoot) return;

    this.zoomRoot.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-zoom]');
      if (!button || button.disabled) return;
      this.setZoom(button.dataset.zoom === 'in' ? -1 : 1);
    });

    this.updateZoomButtons();
  }

  setZoom(delta) {
    const next = clampViewTiles(state.viewTiles + delta * ZOOM_STEP);
    if (next === state.viewTiles) return;

    state.viewTiles = next;
    storeZoom(next);
    this.updateZoomButtons();
    this.draw(this.lastState ?? state);
  }

  updateZoomButtons(current = this.lastState ?? state) {
    if (!this.zoomRoot) return;

    const overview = isOverview(current);
    for (const button of this.zoomRoot.querySelectorAll('button[data-zoom]')) {
      if (overview) {
        button.disabled = true;
        continue;
      }
      button.disabled =
        button.dataset.zoom === 'in'
          ? state.viewTiles <= MIN_VIEW_TILES
          : state.viewTiles >= MAX_VIEW_TILES;
    }
  }

  observeResize() {
    if (typeof ResizeObserver === 'undefined') return;
    const wrapper = this.canvas2d.parentElement;
    if (!wrapper) return;

    this.resizeObserver = new ResizeObserver(() => this.scheduleResize());
    this.resizeObserver.observe(wrapper);
  }

  scheduleResize(force = false) {
    if (force) this.resizeForced = true;
    if (this.resizeFrame) return;

    this.resizeFrame = window.requestAnimationFrame(() => {
      this.resizeFrame = 0;
      const forced = this.resizeForced;
      this.resizeForced = false;

      const wrapper = this.canvas2d.parentElement;
      if (!wrapper || wrapper.clientWidth === 0) return;

      const size = `${wrapper.clientWidth}x${wrapper.clientHeight}`;
      if (!forced && size === this.lastSize) return;

      this.lastSize = size;
      this.resize();
    });
  }

  async setMode(mode) {
    if (mode !== '2d' && mode !== '3d') return;
    if (mode === '3d' && this.unsupported) return;

    this.mode = mode;
    storeMode(mode);
    this.applyMode();

    if (mode === '3d') {
      await this.ensure3d();
      this.applyMode();
    }

    this.draw(this.lastState ?? state);
  }

  applyMode() {
    const show3d = this.mode === '3d' && Boolean(this.renderer3d);
    this.canvas2d.hidden = show3d;
    this.canvas3d.hidden = !show3d;

    if (!this.toggleRoot) return;
    for (const button of this.toggleRoot.querySelectorAll('button[data-view]')) {
      const active = button.dataset.view === this.mode;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (button.dataset.view === '3d') {
        button.disabled = this.unsupported;
      }
    }
  }

  activeRenderer() {
    return this.mode === '3d' ? this.renderer3d : this.renderer2d;
  }

  cellAt(clientX, clientY) {
    const renderer = this.activeRenderer();
    if (!renderer || typeof renderer.cellAt !== 'function') return null;
    return renderer.cellAt(clientX, clientY);
  }

  draw(current = state) {
    this.lastState = current;
    this.updateZoomButtons(current);

    if (this.mode !== '3d') {
      this.renderer2d.draw(current);
      return;
    }

    if (!this.renderer3d) {
      this.renderer2d.draw(current);
      this.ensure3d().then(() => {
        this.applyMode();
        if (this.renderer3d && this.lastState) {
          this.renderer3d.draw(this.lastState);
        }
      });
      return;
    }

    this.renderer3d.draw(current);
  }

  resize() {
    const renderer = this.activeRenderer();
    if (renderer) renderer.resize();
  }

  reset() {
    this.renderer2d.reset();
    if (this.renderer3d) this.renderer3d.reset();
  }

  dispose() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.resizeFrame) {
      window.cancelAnimationFrame(this.resizeFrame);
      this.resizeFrame = 0;
    }

    this.renderer2d.dispose();
    if (this.renderer3d) {
      this.renderer3d.dispose();
      this.renderer3d = null;
    }
  }

  async ensure3d() {
    if (this.renderer3d || this.unsupported || this.loading3d) {
      return this.renderer3d;
    }

    if (!supportsWebGL()) {
      this.fallbackTo2d();
      return null;
    }

    this.loading3d = true;
    try {
      const { ThreeRenderer } = await import('./render3d.js');
      this.renderer3d = new ThreeRenderer(this.canvas3d);
      this.applyMode();
      return this.renderer3d;
    } catch (error) {
      console.error('Не удалось включить 3D-режим', error);
      this.fallbackTo2d();
      return null;
    } finally {
      this.loading3d = false;
    }
  }

  fallbackTo2d() {
    this.unsupported = true;
    this.mode = '2d';
    storeMode('2d');
    this.applyMode();
    toast('3D недоступен на этом устройстве, включён 2D.');
    this.renderer2d.draw(this.lastState ?? state);
  }
}
