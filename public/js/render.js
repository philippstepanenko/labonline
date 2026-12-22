import { pointKey, hueForPlayer, hueForId, state } from './state.js';
import { BOARD_BACKGROUND, playerColor, tileColor, WALL_EDGE } from './palette.js';
import { fitTileSize, measureBoardArea } from './layout.js';
import { cellAtBoardPoint } from './controls.js';
import {
  centerOffset,
  focusPoint,
  isOverview,
  viewTiles,
  visibleTileRange,
} from './camera.js';

const MIN_TILE = 10;
const MIN_VIEWPORT = 1;

export class BoardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lastView = null;
  }

  resize() {
    this.draw();
  }

  reset() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.lastView = null;
  }

  cellAt(clientX, clientY) {
    const view = this.lastView;
    if (!view) return null;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    const x = ((clientX - rect.left) * view.cssWidth) / rect.width;
    const y = ((clientY - rect.top) * view.cssHeight) / rect.height;

    return cellAtBoardPoint({
      x,
      y,
      offset: view.offset,
      tile: view.tile,
      width: view.width,
      height: view.height,
    });
  }

  dispose() {
    this.reset();
  }

  draw(current = state) {
    const { width, height } = current;
    if (!width || !height) return;

    const focus = focusPoint(current);
    if (!focus) return;

    const { width: availableWidth, height: availableHeight } =
      measureBoardArea(this.canvas);

    const overview = isOverview(current);
    const tiles = viewTiles(current);
    const tile = overview
      ? fitTileSize({
          availableWidth,
          availableHeight,
          columns: width,
          rows: height,
          minTile: MIN_TILE,
        })
      : fitTileSize({
          availableWidth,
          availableHeight,
          columns: tiles,
          rows: tiles,
          minTile: MIN_TILE,
        });

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = Math.max(MIN_VIEWPORT, availableWidth);
    const cssHeight = Math.max(MIN_VIEWPORT, availableHeight);
    const pixelWidth = Math.round(cssWidth * dpr);
    const pixelHeight = Math.round(cssHeight * dpr);

    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    ctx.fillStyle = BOARD_BACKGROUND;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const offset = centerOffset({
      focus,
      tile,
      viewportWidth: cssWidth,
      viewportHeight: cssHeight,
    });
    const range = visibleTileRange({
      offset,
      tile,
      viewportWidth: cssWidth,
      viewportHeight: cssHeight,
      width,
      height,
    });

    this.lastView = {
      width,
      height,
      tile,
      offset: { ...offset },
      cssWidth,
      cssHeight,
    };

    const escapeHues = new Map();
    for (const record of current.escapes ?? []) {
      const hue = Number.isFinite(record.hue) ? record.hue : hueForId(record.id);
      escapeHues.set(pointKey(record.x, record.y), hue);
    }

    ctx.save();
    ctx.translate(offset.x, offset.y);

    for (let y = range.minY; y <= range.maxY; y++) {
      for (let x = range.minX; x <= range.maxX; x++) {
        const key = pointKey(x, y);
        const cell = current.known.get(key);
        if (!cell) continue;
        const visible = current.visibleNow.has(key);

        const isExit = cell === 'exit';
        const isExitUsed = cell === 'exitUsed';
        const fill = isExit || isExitUsed
          ? tileColor('floor', visible)
          : tileColor(cell, visible);

        ctx.fillStyle = fill;
        ctx.fillRect(x * tile, y * tile, tile, tile);
        ctx.lineWidth = 1;
        ctx.lineCap = 'butt';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.strokeRect(x * tile + 0.5, y * tile + 0.5, tile - 1, tile - 1);

        if (cell === 'wall') {
          ctx.lineWidth = 1;
          ctx.strokeStyle = WALL_EDGE;
          ctx.strokeRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2);
        }

        if (isExit || isExitUsed) {
          const centerX = x * tile + tile / 2;
          const centerY = y * tile + tile / 2;

          ctx.save();
          if (isExit) {
            ctx.beginPath();
            ctx.arc(centerX, centerY, tile * 0.2, 0, Math.PI * 2);
            ctx.lineWidth = Math.max(1.5, tile * 0.09);
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          } else {
            const hue = escapeHues.get(key);
            if (hue !== undefined) {
              const half = tile * 0.24;
              ctx.beginPath();
              ctx.moveTo(centerX - half, centerY - half);
              ctx.lineTo(centerX + half, centerY + half);
              ctx.moveTo(centerX + half, centerY - half);
              ctx.lineTo(centerX - half, centerY + half);
              ctx.lineCap = 'round';
              ctx.lineWidth = Math.max(2, tile * 0.12);
              ctx.strokeStyle = playerColor(hue);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
    }

    const groups = new Map();
    for (const player of current.players) {
      if (!player.pos || player.escaped) continue;
      const key = pointKey(player.pos.x, player.pos.y);
      const group = groups.get(key);
      if (group) {
        group.push(player);
      } else {
        groups.set(key, [player]);
      }
    }

    for (const group of groups.values()) {
      const count = group.length;
      const base = group[0].pos;
      const spacing = tile * 0.22;
      const radius = count > 1 ? tile * 0.24 : tile * 0.32;

      group.forEach((player, index) => {
        const groupOffset = (index - (count - 1) / 2) * spacing;
        const centerX = base.x * tile + tile / 2 + groupOffset;
        const centerY = base.y * tile + tile / 2;
        const hue = hueForPlayer(player);

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${hue} 70% 52%)`;
        ctx.fill();

        if (player.id === current.youId && player.isTurn) {
          ctx.lineWidth = Math.max(2, tile * 0.11);
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(centerX, centerY, radius + tile * 0.11, 0, Math.PI * 2);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
          ctx.stroke();
        }

        if (current.watchedId && player.id === current.watchedId) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, radius + tile * 0.17, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(1.5, tile * 0.08);
          ctx.strokeStyle = '#33ccff';
          ctx.stroke();
        }

        const initial = (player.name || '?').trim().charAt(0).toUpperCase();
        ctx.fillStyle = '#08111a';
        ctx.font = `bold ${Math.max(8, Math.round(radius * 1.3))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initial, centerX, centerY + 1);

        if (player.defeated && player.energy < 1) {
          ctx.beginPath();
          ctx.arc(
            centerX + radius,
            centerY - radius,
            Math.max(2, tile * 0.09),
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = '#ff6b6b';
          ctx.fill();
        }
      });
    }

    ctx.restore();
  }
}
