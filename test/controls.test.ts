import { describe, expect, it } from 'vitest';
import {
  cellAtBoardPoint,
  cellAtWorldPoint,
  neighborDirection,
} from '../public/js/controls.js';

describe('neighborDirection', () => {
  const from = { x: 4, y: 4 };

  it('возвращает направление для ортогональных соседей', () => {
    expect(neighborDirection(from, { x: 5, y: 4 })).toBe('right');
    expect(neighborDirection(from, { x: 3, y: 4 })).toBe('left');
    expect(neighborDirection(from, { x: 4, y: 5 })).toBe('down');
    expect(neighborDirection(from, { x: 4, y: 3 })).toBe('up');
  });

  it('игнорирует саму клетку, диагонали и дальние клетки', () => {
    expect(neighborDirection(from, { x: 4, y: 4 })).toBeNull();
    expect(neighborDirection(from, { x: 5, y: 5 })).toBeNull();
    expect(neighborDirection(from, { x: 6, y: 4 })).toBeNull();
    expect(neighborDirection(from, null)).toBeNull();
    expect(neighborDirection(null, { x: 5, y: 4 })).toBeNull();
  });
});

describe('cellAtBoardPoint', () => {
  const base = { offset: { x: -20, y: 10 }, tile: 20, width: 5, height: 4 };

  it('определяет клетку по центру тайла', () => {
    expect(cellAtBoardPoint({ ...base, x: -10, y: 20 })).toEqual({ x: 0, y: 0 });
    expect(cellAtBoardPoint({ ...base, x: 30, y: 60 })).toEqual({ x: 2, y: 2 });
  });

  it('корректно обрабатывает границы тайлов', () => {
    expect(cellAtBoardPoint({ ...base, x: -20, y: 10 })).toEqual({ x: 0, y: 0 });
    expect(cellAtBoardPoint({ ...base, x: -0.01, y: 29.99 })).toEqual({
      x: 0,
      y: 0,
    });
    expect(cellAtBoardPoint({ ...base, x: 0, y: 30 })).toEqual({ x: 1, y: 1 });
  });

  it('возвращает null вне поля', () => {
    expect(cellAtBoardPoint({ ...base, x: -21, y: 10 })).toBeNull();
    expect(cellAtBoardPoint({ ...base, x: 100, y: 10 })).toBeNull();
    expect(cellAtBoardPoint({ ...base, x: -20, y: 100 })).toBeNull();
  });
});

describe('cellAtWorldPoint', () => {
  it('переводит мировые координаты в клетку для нечётного поля', () => {
    expect(cellAtWorldPoint({ x: -4, z: -4, width: 9, height: 9 })).toEqual({
      x: 0,
      y: 0,
    });
    expect(cellAtWorldPoint({ x: 0, z: 0, width: 9, height: 9 })).toEqual({
      x: 4,
      y: 4,
    });
    expect(cellAtWorldPoint({ x: 4, z: 4, width: 9, height: 9 })).toEqual({
      x: 8,
      y: 8,
    });
  });

  it('переводит мировые координаты в клетку для чётного поля', () => {
    expect(
      cellAtWorldPoint({ x: -7.5, z: -3.5, width: 16, height: 8 }),
    ).toEqual({ x: 0, y: 0 });
    expect(cellAtWorldPoint({ x: 7.5, z: 3.5, width: 16, height: 8 })).toEqual({
      x: 15,
      y: 7,
    });
  });

  it('возвращает null вне поля', () => {
    expect(cellAtWorldPoint({ x: -5, z: 0, width: 9, height: 9 })).toBeNull();
    expect(cellAtWorldPoint({ x: 0, z: 5, width: 9, height: 9 })).toBeNull();
  });
});
