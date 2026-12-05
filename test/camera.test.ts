import { describe, expect, it } from 'vitest';
import {
  centerOffset,
  clampViewTiles,
  focusPoint,
  isOverview,
  mapCenter,
  MAX_VIEW_TILES,
  MIN_VIEW_TILES,
  DEFAULT_VIEW_TILES,
  viewTiles,
  visibleTileRange,
} from '../public/js/camera.js';

describe('clampViewTiles', () => {
  it('ограничивает значение диапазоном', () => {
    expect(clampViewTiles(MIN_VIEW_TILES - 5)).toBe(MIN_VIEW_TILES);
    expect(clampViewTiles(MAX_VIEW_TILES + 5)).toBe(MAX_VIEW_TILES);
    expect(clampViewTiles(15)).toBe(15);
  });

  it('возвращает дефолт для невалидного значения', () => {
    expect(clampViewTiles(Number.NaN)).toBe(DEFAULT_VIEW_TILES);
    expect(clampViewTiles(Number.POSITIVE_INFINITY)).toBe(DEFAULT_VIEW_TILES);
  });
});

describe('viewTiles', () => {
  it('берёт значение из состояния', () => {
    expect(viewTiles({ viewTiles: 18 })).toBe(18);
  });

  it('использует дефолт и ограничивает значение', () => {
    expect(viewTiles({})).toBe(DEFAULT_VIEW_TILES);
    expect(viewTiles({ viewTiles: 2 })).toBe(MIN_VIEW_TILES);
  });
});

describe('focusPoint', () => {
  it('центрируется на наблюдаемом игроке', () => {
    const current = {
      width: 15,
      height: 15,
      phase: 'playing',
      spectate: { targetId: 'b' },
      you: { pos: { x: 1, y: 1 } },
      players: [
        { id: 'b', pos: { x: 9, y: 4 } },
        { id: 'c', pos: { x: 2, y: 2 } },
      ],
    };

    expect(focusPoint(current)).toEqual({ x: 9, y: 4 });
  });

  it('использует позицию игрока, если наблюдение не задано', () => {
    const current = {
      width: 15,
      height: 15,
      phase: 'playing',
      spectate: null,
      you: { pos: { x: 3, y: 7 } },
      players: [],
    };

    expect(focusPoint(current)).toEqual({ x: 3, y: 7 });
  });

  it('возвращает центр карты в фазе завершения игры', () => {
    const current = {
      width: 15,
      height: 9,
      phase: 'over',
      spectate: null,
      you: { pos: { x: 3, y: 7 } },
      players: [],
    };

    expect(isOverview(current)).toBe(true);
    expect(focusPoint(current)).toEqual(mapCenter(current));
    expect(focusPoint(current)).toEqual({ x: 7, y: 4 });
  });

  it('возвращает центр карты, если позиции нет', () => {
    const current = {
      width: 10,
      height: 10,
      phase: 'playing',
      spectate: null,
      you: null,
      players: [],
    };

    expect(focusPoint(current)).toEqual({ x: 4.5, y: 4.5 });
  });

  it('возвращает null при нулевых размерах карты', () => {
    expect(focusPoint({ width: 0, height: 0 })).toBeNull();
  });
});

describe('centerOffset', () => {
  it('помещает центр клетки фокуса в центр вьюпорта', () => {
    const offset = centerOffset({
      focus: { x: 4, y: 6 },
      tile: 40,
      viewportWidth: 400,
      viewportHeight: 360,
    });

    expect((4 + 0.5) * 40 + offset.x).toBe(200);
    expect((6 + 0.5) * 40 + offset.y).toBe(180);
  });
});

describe('visibleTileRange', () => {
  it('ограничивает диапазон размерами карты', () => {
    const range = visibleTileRange({
      offset: { x: 0, y: 0 },
      tile: 40,
      viewportWidth: 400,
      viewportHeight: 360,
      width: 15,
      height: 15,
    });

    expect(range).toEqual({ minX: 0, maxX: 10, minY: 0, maxY: 9 });
  });

  it('учитывает сдвиг камеры', () => {
    const range = visibleTileRange({
      offset: { x: -200, y: -160 },
      tile: 40,
      viewportWidth: 400,
      viewportHeight: 360,
      width: 20,
      height: 20,
    });

    expect(range).toEqual({ minX: 5, maxX: 15, minY: 4, maxY: 13 });
  });
});
