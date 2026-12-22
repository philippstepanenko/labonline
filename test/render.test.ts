import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardRenderer } from '../public/js/render.js';

class FakeContext {
  lineWidth = 1;
  lineCap = 'butt';
  strokeStyle = '';
  fillStyle = '';
  font = '';
  textAlign = '';
  textBaseline = '';
  strokeRects: Array<{ lineWidth: number; lineCap: string }> = [];
  strokes: Array<{ lineWidth: number; lineCap: string; strokeStyle: string }> = [];
  stack: Array<{ lineWidth: number; lineCap: string; strokeStyle: string; fillStyle: string }> = [];

  setTransform() {}
  clearRect() {}
  fillRect() {}
  translate() {}
  beginPath() {}
  arc() {}
  fill() {}
  moveTo() {}
  lineTo() {}
  fillText() {}

  strokeRect() {
    this.strokeRects.push({ lineWidth: this.lineWidth, lineCap: this.lineCap });
  }

  stroke() {
    this.strokes.push({
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      strokeStyle: this.strokeStyle,
    });
  }

  save() {
    this.stack.push({
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      strokeStyle: this.strokeStyle,
      fillStyle: this.fillStyle,
    });
  }

  restore() {
    const saved = this.stack.pop();
    if (!saved) return;
    Object.assign(this, saved);
  }
}

function renderMap() {
  const ctx = new FakeContext();
  const canvas = {
    width: 0,
    height: 0,
    style: {} as Record<string, string>,
    parentElement: { clientWidth: 600 },
    closest: () => null,
    getContext: () => ctx,
  };

  const known = new Map<string, string>([
    ['0,0', 'exit'],
    ['1,0', 'floor'],
    ['0,1', 'exitUsed'],
    ['1,1', 'floor'],
  ]);

  const renderer = new BoardRenderer(canvas as never);
  renderer.draw({
    width: 4,
    height: 2,
    phase: 'playing',
    you: { pos: { x: 0, y: 0 } },
    viewTiles: 11,
    known,
    visibleNow: new Set(known.keys()),
    players: [],
    escapes: [{ id: 'p1', name: 'P1', hue: 270, x: 0, y: 1 }],
    watchedId: null,
  } as never);

  return { ctx, canvas };
}

describe('BoardRenderer: сетка клеток', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('не переносит толщину обводки выходов на рамки следующих клеток пола', () => {
    vi.stubGlobal('window', { innerHeight: 700, devicePixelRatio: 1 });

    const { ctx } = renderMap();

    expect(ctx.strokeRects).toHaveLength(4);
    for (const rect of ctx.strokeRects) {
      expect(rect.lineWidth).toBe(1);
      expect(rect.lineCap).toBe('butt');
    }
  });

  it('сохраняет увеличенную толщину маркеров выхода и использованного выхода', () => {
    vi.stubGlobal('window', { innerHeight: 700, devicePixelRatio: 1 });

    const { ctx } = renderMap();

    expect(ctx.strokes).toHaveLength(2);
    expect(ctx.strokes[0].lineWidth).toBeGreaterThan(1);
    expect(ctx.strokes[1].lineWidth).toBeGreaterThan(1);
    expect(ctx.strokes[1].lineCap).toBe('round');
  });
});
