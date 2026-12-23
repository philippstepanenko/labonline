import { describe, expect, it } from 'vitest';
import {
  shouldSyncMazeSettings,
  spectateFastBotsControl,
} from '../public/js/ui.js';

function lobby(overrides: Record<string, unknown> = {}) {
  return {
    roomId: 'room-1',
    ownerId: 'owner',
    mazeWidth: 9,
    mazeHeight: 9,
    algorithm: 'prim',
    corridorWidth: 1,
    ...overrides,
  };
}

describe('shouldSyncMazeSettings', () => {
  it('синхронизирует настройки при первом лобби', () => {
    expect(shouldSyncMazeSettings(null, lobby())).toBe(true);
  });

  it('не синхронизирует при несвязанных обновлениях лобби', () => {
    expect(
      shouldSyncMazeSettings(
        lobby(),
        lobby({
          players: [{ id: 'p2', name: 'Guest', ready: true, hue: 90 }],
          fastBots: true,
          canStart: true,
        }),
      ),
    ).toBe(false);
  });

  it('синхронизирует при смене комнаты или владельца', () => {
    expect(shouldSyncMazeSettings(lobby(), lobby({ roomId: 'room-2' }))).toBe(
      true,
    );
    expect(shouldSyncMazeSettings(lobby(), lobby({ ownerId: 'other' }))).toBe(
      true,
    );
  });

  it('синхронизирует при изменении любого параметра лабиринта', () => {
    expect(shouldSyncMazeSettings(lobby(), lobby({ mazeWidth: 13 }))).toBe(
      true,
    );
    expect(shouldSyncMazeSettings(lobby(), lobby({ mazeHeight: 15 }))).toBe(
      true,
    );
    expect(shouldSyncMazeSettings(lobby(), lobby({ algorithm: 'wide' }))).toBe(
      true,
    );
    expect(
      shouldSyncMazeSettings(lobby(), lobby({ corridorWidth: 2 })),
    ).toBe(true);
  });
});

describe('spectateFastBotsControl', () => {
  it('предвыбирает и блокирует чекбокс при включённой настройке лобби', () => {
    expect(
      spectateFastBotsControl({
        spectatorFastBots: false,
        lobbyFastBots: true,
      }),
    ).toEqual({ checked: true, disabled: true });
    expect(
      spectateFastBotsControl({
        spectatorFastBots: true,
        lobbyFastBots: true,
      }),
    ).toEqual({ checked: true, disabled: true });
  });

  it('оставляет чекбокс доступным при выключенной настройке лобби', () => {
    expect(
      spectateFastBotsControl({
        spectatorFastBots: false,
        lobbyFastBots: false,
      }),
    ).toEqual({ checked: false, disabled: false });
    expect(
      spectateFastBotsControl({
        spectatorFastBots: true,
        lobbyFastBots: false,
      }),
    ).toEqual({ checked: true, disabled: false });
  });
});
