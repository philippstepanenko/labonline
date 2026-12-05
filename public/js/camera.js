export const DEFAULT_VIEW_TILES = 11;
export const MIN_VIEW_TILES = 6;
export const MAX_VIEW_TILES = 24;
export const ZOOM_STEP = 1;

export function clampViewTiles(value) {
  if (!Number.isFinite(value)) return DEFAULT_VIEW_TILES;
  return Math.min(MAX_VIEW_TILES, Math.max(MIN_VIEW_TILES, value));
}

export function viewTiles(current) {
  return clampViewTiles(current.viewTiles ?? DEFAULT_VIEW_TILES);
}

export function isOverview(current) {
  return current.phase === 'over' && !current.spectate;
}

export function mapCenter(current) {
  return {
    x: (current.width - 1) / 2,
    y: (current.height - 1) / 2,
  };
}

export function focusPoint(current) {
  if (!current.width || !current.height) return null;
  if (isOverview(current)) return mapCenter(current);

  if (current.spectate) {
    const target = current.players?.find(
      (player) => player.id === current.spectate.targetId && player.pos,
    );
    if (target) return { x: target.pos.x, y: target.pos.y };
  }

  if (current.you?.pos) {
    return { x: current.you.pos.x, y: current.you.pos.y };
  }

  return mapCenter(current);
}

export function centerOffset({ focus, tile, viewportWidth, viewportHeight }) {
  return {
    x: viewportWidth / 2 - (focus.x + 0.5) * tile,
    y: viewportHeight / 2 - (focus.y + 0.5) * tile,
  };
}

export function visibleTileRange({
  offset,
  tile,
  viewportWidth,
  viewportHeight,
  width,
  height,
}) {
  return {
    minX: Math.max(0, Math.floor(-offset.x / tile)),
    maxX: Math.min(width - 1, Math.floor((viewportWidth - offset.x) / tile)),
    minY: Math.max(0, Math.floor(-offset.y / tile)),
    maxY: Math.min(height - 1, Math.floor((viewportHeight - offset.y) / tile)),
  };
}
