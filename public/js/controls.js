export function neighborDirection(from, cell) {
  if (!from || !cell) return null;

  const dx = cell.x - from.x;
  const dy = cell.y - from.y;

  if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
  if (dx === 1) return 'right';
  if (dx === -1) return 'left';
  if (dy === 1) return 'down';
  return 'up';
}

export function cellAtBoardPoint({ x, y, offset, tile, width, height }) {
  if (!offset || !tile || !width || !height) return null;

  const cellX = Math.floor((x - offset.x) / tile);
  const cellY = Math.floor((y - offset.y) / tile);
  if (cellX < 0 || cellY < 0 || cellX >= width || cellY >= height) return null;

  return { x: cellX, y: cellY };
}

export function cellAtWorldPoint({ x, z, width, height }) {
  if (!width || !height) return null;

  const cellX = Math.floor(x + width / 2);
  const cellY = Math.floor(z + height / 2);
  if (cellX < 0 || cellY < 0 || cellX >= width || cellY >= height) return null;

  return { x: cellX, y: cellY };
}
