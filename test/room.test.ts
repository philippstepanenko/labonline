import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOT_ACTION_DELAY_MS } from '../src/server/bot';
import { Room } from '../src/server/room';
import { loadConfig } from '../src/shared/config';
import type { ServerMessage } from '../src/shared/protocol';

type Lobby = Extract<ServerMessage, { type: 'lobby' }>;

function makeRoom(onEmpty?: () => void): Room {
  const config = loadConfig({
    maxPlayers: 4,
    minPlayers: 2,
    mazeWidth: 9,
    mazeHeight: 9,
  });

  return new Room(
    config,
    { id: 'room-1', mazeWidth: 9, mazeHeight: 9 },
    { onEmpty },
    () => 0,
  );
}

function collect(): {
  sent: Map<string, ServerMessage[]>;
  sendFor: (id: string) => (message: ServerMessage) => void;
} {
  const sent = new Map<string, ServerMessage[]>();

  return {
    sent,
    sendFor: (id) => (message) => {
      const list = sent.get(id) ?? [];
      list.push(message);
      sent.set(id, list);
    },
  };
}

function lastLobby(sent: Map<string, ServerMessage[]>, id: string): Lobby {
  const messages = sent.get(id) ?? [];
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.type === 'lobby') return message;
  }
  throw new Error('Лобби не найдено');
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Настройки лабиринта в комнате', () => {
  it('владелец меняет алгоритм и ширину коридора, гость — нет', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addPlayer('guest', 'Guest', sendFor('guest'));

    expect(
      room.setMazeOptions('guest', {
        width: 15,
        height: 13,
        algorithm: 'wide',
        corridorWidth: 2,
      }),
    ).toMatchObject({ ok: false, code: 'not_owner' });

    expect(
      room.setMazeOptions('owner', {
        width: 15,
        height: 13,
        algorithm: 'wide',
        corridorWidth: 2,
      }),
    ).toEqual({ ok: true });

    const lobby = lastLobby(sent, 'owner');
    expect(lobby).toMatchObject({
      mazeWidth: 15,
      mazeHeight: 13,
      algorithm: 'wide',
      corridorWidth: 2,
    });
  });

  it('сохраняет случайный алгоритм и валидирует значения', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));

    expect(
      room.setMazeOptions('owner', {
        width: 15,
        height: 15,
        algorithm: 'random',
        corridorWidth: 3,
      }),
    ).toEqual({ ok: true });

    const lobby = lastLobby(sent, 'owner');
    expect(lobby).toMatchObject({
      algorithm: 'random',
      corridorWidth: 3,
    });

    expect(
      room.setMazeOptions('owner', {
        width: 15,
        height: 15,
        algorithm: 'wide',
        corridorWidth: 4 as never,
      }),
    ).toMatchObject({ ok: false, code: 'bad_corridor' });

    expect(
      room.setMazeOptions('owner', {
        width: 15,
        height: 15,
        algorithm: 'nope' as never,
        corridorWidth: 1,
      }),
    ).toMatchObject({ ok: false, code: 'bad_algorithm' });
  });

  it('legacy setMazeSize сохраняет алгоритм и ширину коридора', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.setMazeOptions('owner', {
      width: 15,
      height: 15,
      algorithm: 'braided',
      corridorWidth: 2,
    });

    expect(room.setMazeSize('owner', 13, 11)).toEqual({ ok: true });

    const lobby = lastLobby(sent, 'owner');
    expect(lobby).toMatchObject({
      mazeWidth: 13,
      mazeHeight: 11,
      algorithm: 'braided',
      corridorWidth: 2,
    });
  });

  it('применяет случайные размер и ширину коридора при старте', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');

    expect(
      room.setMazeOptions('owner', {
        width: 'random',
        height: 'random',
        algorithm: 'prim',
        corridorWidth: 'random',
      }),
    ).toEqual({ ok: true });

    expect(lastLobby(sent, 'owner')).toMatchObject({
      mazeWidth: 'random',
      mazeHeight: 'random',
      corridorWidth: 'random',
    });

    room.setReady('owner', true);
    expect(room.currentPhase).toBe('playing');

    const start = (sent.get('owner') ?? []).find(
      (message): message is Extract<ServerMessage, { type: 'start' }> =>
        message.type === 'start',
    );
    expect(start).toMatchObject({
      width: 9,
      height: 9,
      corridorWidth: 1,
    });
  });
});

describe('Боты в комнате', () => {
  it('владелец добавляет и удаляет готового бота', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addPlayer('guest', 'Guest', sendFor('guest'));

    expect(room.addBot('owner')).toEqual({ ok: true });
    const lobby = lastLobby(sent, 'owner');
    const bot = lobby.players.find((player) => player.bot);

    expect(bot).toMatchObject({
      name: 'Бот 1',
      ready: true,
      connected: true,
    });
    expect(room.currentOwnerId).toBe('owner');
    expect(room.playerCount).toBe(3);

    expect(room.addBot('guest')).toMatchObject({
      ok: false,
      code: 'not_owner',
    });
    expect(room.removeBot('guest', bot!.id)).toMatchObject({
      ok: false,
      code: 'not_owner',
    });

    expect(room.removeBot('owner', bot!.id)).toEqual({ ok: true });
    expect(room.playerCount).toBe(2);
  });

  it('бот ходит после задержки и передаёт ход человеку', () => {
    vi.useFakeTimers();
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');
    room.setReady('owner', true);

    expect(room.currentPhase).toBe('playing');

    const statesBefore = (sent.get('owner') ?? []).filter(
      (message) => message.type === 'state',
    ).length;

    vi.advanceTimersByTime(BOT_ACTION_DELAY_MS);

    const states = (sent.get('owner') ?? []).filter(
      (message): message is Extract<ServerMessage, { type: 'state' }> =>
        message.type === 'state',
    );

    expect(states.length).toBeGreaterThan(statesBefore);
    expect(states.at(-1)?.turn?.id).toBe('owner');
  });

  it('удаляет ботов и комнату, когда не остаётся людей', () => {
    vi.useFakeTimers();
    const onEmpty = vi.fn();
    const { sendFor } = collect();
    const room = makeRoom(onEmpty);

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');
    room.setReady('owner', true);

    expect(room.currentPhase).toBe('playing');

    room.removePlayer('owner');

    expect(room.currentPhase).toBe('lobby');
    expect(room.playerCount).toBe(0);
    expect(onEmpty).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Настройка ускоренных ботов', () => {
  it('по умолчанию выключена, владелец может включить, гость — нет', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addPlayer('guest', 'Guest', sendFor('guest'));

    expect(lastLobby(sent, 'owner').fastBots).toBe(false);

    expect(room.setFastBots('guest', true)).toMatchObject({
      ok: false,
      code: 'not_owner',
    });
    expect(room.setFastBots('owner', true)).toEqual({ ok: true });
    expect(lastLobby(sent, 'guest').fastBots).toBe(true);
  });

  it('нельзя менять после начала игры', () => {
    const { sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');
    room.setReady('owner', true);

    expect(room.currentPhase).toBe('playing');
    expect(room.setFastBots('owner', true)).toMatchObject({
      ok: false,
      code: 'game_running',
    });
  });

  it('мгновенно проигрывает ходы, когда остались только боты', () => {
    vi.useFakeTimers();
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');
    expect(room.setFastBots('owner', true)).toEqual({ ok: true });
    room.setReady('owner', true);

    const internals = room as unknown as {
      players: Map<string, { active: boolean; escaped: boolean }>;
      scheduleBot: () => void;
    };
    const owner = internals.players.get('owner')!;
    owner.active = false;
    owner.escaped = true;

    const countStates = () =>
      (sent.get('owner') ?? []).filter((message) => message.type === 'state')
        .length;

    const before = countStates();
    internals.scheduleBot();
    const after = countStates();

    expect(after).toBeGreaterThan(before);
    expect(room.currentPhase).toBe('over');
  });
});

describe('Ускорение ходов наблюдателем', () => {
  it('предвыбирает и блокирует ускорение, если оно включено в лобби', () => {
    vi.useFakeTimers();
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');
    expect(room.setFastBots('owner', true)).toEqual({ ok: true });
    room.setReady('owner', true);

    expect(room.currentPhase).toBe('playing');
    expect(room.setSpectatorFastBots('owner', false)).toEqual({
      ok: false,
      code: 'fast_bots_locked',
      message: 'Ускорение ботов уже включено в лобби',
    });

    const internals = room as unknown as {
      players: Map<string, { active: boolean; escaped: boolean }>;
      scheduleBot: () => void;
    };
    const owner = internals.players.get('owner')!;
    owner.active = false;
    owner.escaped = true;

    internals.scheduleBot();
    expect(room.currentPhase).toBe('over');

    const lastState = (sent.get('owner') ?? [])
      .filter(
        (message): message is Extract<ServerMessage, { type: 'state' }> =>
          message.type === 'state',
      )
      .at(-1);
    expect(lastState?.spectatorFastBots).toBe(false);
    expect(lastState?.lobbyFastBots).toBe(true);
  });

  it('включается, даже если чекбокс в лобби выключен', () => {
    vi.useFakeTimers();
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addBot('owner');
    room.setReady('owner', true);

    expect(room.currentPhase).toBe('playing');

    const internals = room as unknown as {
      players: Map<string, { active: boolean; escaped: boolean }>;
    };
    const owner = internals.players.get('owner')!;
    owner.active = false;
    owner.escaped = true;

    expect(room.setSpectatorFastBots('owner', true)).toEqual({ ok: true });
    expect(room.currentPhase).toBe('over');

    const lastState = (sent.get('owner') ?? [])
      .filter(
        (message): message is Extract<ServerMessage, { type: 'state' }> =>
          message.type === 'state',
      )
      .at(-1);
    expect(lastState?.spectatorFastBots).toBe(true);
    expect(lastState?.lobbyFastBots).toBe(false);
  });

  it('доступно только во время игры', () => {
    const { sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));

    expect(room.setSpectatorFastBots('owner', true)).toMatchObject({
      ok: false,
      code: 'game_running',
    });
  });
});

describe('Отключение игрока во время игры', () => {
  it('закрывает один выход и присылает его координаты', () => {
    const { sent, sendFor } = collect();
    const room = makeRoom();

    room.addPlayer('owner', 'Owner', sendFor('owner'));
    room.addPlayer('guest', 'Guest', sendFor('guest'));
    room.addPlayer('third', 'Third', sendFor('third'));
    room.setReady('owner', true);
    room.setReady('guest', true);
    room.setReady('third', true);

    expect(room.currentPhase).toBe('playing');

    const lastState = (id: string) =>
      (sent.get(id) ?? [])
        .filter(
          (
            message,
          ): message is Extract<ServerMessage, { type: 'state' }> =>
            message.type === 'state',
        )
        .at(-1);

    expect(lastState('owner')?.exitsRemaining).toBe(2);

    room.removePlayer('guest');

    const state = lastState('owner');
    expect(state?.exitsRemaining).toBe(1);
    expect(state?.removedExits).toHaveLength(1);
  });
});
