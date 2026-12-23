import { state, hueForPlayer, playersInTurnOrder } from './state.js';
import { PLAYER_COLORS, playerColorName } from './palette.js';

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);
}

function $(selector) {
  return document.querySelector(selector);
}

export const ALGORITHM_LABELS = {
  classic: 'Classic',
  prim: 'Prim',
  braided: 'Braided',
  wide: 'Wide',
  random: 'Случайный',
};

export function algorithmLabel(value) {
  return ALGORITHM_LABELS[value] ?? String(value ?? '—');
}

function corridorLabel(width) {
  if (width === 'random') return 'коридор случайный';
  return `коридор ${width ?? 1}`;
}

function sizeLabel(width, height) {
  if (width === 'random' && height === 'random') return 'Случайный размер';
  const w = width === 'random' ? 'Случайно' : width;
  const h = height === 'random' ? 'Случайно' : height;
  return `${w}×${h}`;
}

export function setScreen(name) {
  state.screen = name;
  for (const element of document.querySelectorAll('.screen')) {
    element.hidden = element.id !== `${name}-screen`;
  }
}

export function showJoinError(message) {
  const element = $('#join-error');
  element.textContent = message;
  element.hidden = false;
}

export function clearJoinError() {
  const element = $('#join-error');
  element.textContent = '';
  element.hidden = true;
}

export function showRoomsError(message) {
  const element = $('#rooms-error');
  element.textContent = message;
  element.hidden = false;
}

export function clearRoomsError() {
  const element = $('#rooms-error');
  element.textContent = '';
  element.hidden = true;
}

export function renderRooms(rooms) {
  state.rooms = rooms;

  const list = $('#rooms-list');
  const hint = $('#rooms-hint');

  if (rooms.length === 0) {
    list.innerHTML = '';
    hint.textContent = 'Комнат пока нет — создайте первую.';
    return;
  }

  hint.textContent = '';

  list.innerHTML = rooms
    .map((room) => {
      const full = room.playerCount >= room.maxPlayers;
      const joinable = room.phase === 'lobby' && !full;
      const owner = room.ownerName ? escapeHtml(room.ownerName) : 'без владельца';
      const status =
        room.phase === 'lobby'
          ? full
            ? 'полная'
            : 'ждёт игроков'
          : room.phase === 'playing'
            ? 'игра идёт'
            : 'игра окончена';
      const label = joinable
        ? 'Вступить'
        : full
          ? 'Полная'
          : room.phase === 'playing'
            ? 'Игра идёт'
            : 'Недоступна';
      const mode = `${algorithmLabel(room.algorithm)} · ${corridorLabel(room.corridorWidth)}`;

      return `<li class="room-item">
        <div class="room-info">
          <span class="room-code">${escapeHtml(room.id)}</span>
          <span class="player-name">${owner}</span>
          <span class="tags">${room.playerCount}/${room.maxPlayers} · ${sizeLabel(room.mazeWidth, room.mazeHeight)} · ${mode} · ${status}</span>
        </div>
        <button type="button" data-room-id="${escapeHtml(room.id)}" ${joinable ? '' : 'disabled'}>${label}</button>
      </li>`;
    })
    .join('');
}

export function shouldSyncMazeSettings(previous, message) {
  if (!previous) return true;
  if (previous.roomId !== message.roomId) return true;
  if (previous.ownerId !== message.ownerId) return true;

  return (
    previous.mazeWidth !== message.mazeWidth ||
    previous.mazeHeight !== message.mazeHeight ||
    (previous.algorithm ?? 'prim') !== (message.algorithm ?? 'prim') ||
    (previous.corridorWidth ?? 1) !== (message.corridorWidth ?? 1)
  );
}

export function renderLobby(message) {
  const previous = state.lobby;
  const syncSettings = shouldSyncMazeSettings(previous, message);
  state.lobby = message;
  state.roomId = message.roomId;
  state.ownerId = message.ownerId;
  state.mazeWidth = message.mazeWidth;
  state.mazeHeight = message.mazeHeight;
  state.mazeAlgorithm = message.algorithm ?? 'prim';
  state.corridorWidth = message.corridorWidth ?? 1;

  $('#room-code').textContent = message.roomId;
  $('#lobby-owner').textContent =
    message.players.find((player) => player.id === message.ownerId)?.name ??
    '—';
  $('#maze-size').textContent = sizeLabel(
    message.mazeWidth,
    message.mazeHeight,
  );
  $('#maze-mode').textContent = `${algorithmLabel(state.mazeAlgorithm)} · ${corridorLabel(state.corridorWidth)}`;
  $('#lobby-count').textContent = `${message.players.length} / ${message.maxPlayers}`;

  const list = $('#lobby-players');
  list.innerHTML = message.players
    .map((player) => {
      const isYou = player.id === state.youId;
      const isOwner = player.id === message.ownerId;
      const canRemove = player.bot && message.ownerId === state.youId;
      const removeButton = canRemove
        ? `<button type="button" class="remove-bot-button secondary" data-bot-id="${escapeHtml(player.id)}" title="Удалить бота" aria-label="Удалить бота">×</button>`
        : '';
      return `<li class="${player.ready ? 'ready' : ''}">
        <span class="dot" style="--hue: ${hueForPlayer(player)}"></span>
        <span class="player-name">${escapeHtml(player.name)}${isYou ? ' <span class="you-tag">вы</span>' : ''}${isOwner ? ' <span class="you-tag">владелец</span>' : ''}${player.bot ? ' <span class="you-tag">бот</span>' : ''}</span>
        <span class="badge ${player.ready ? 'badge-ready' : ''}">${player.ready ? 'готов' : 'ждём'}</span>
        ${removeButton}
      </li>`;
    })
    .join('');

  renderColorPicker(message);

  const me = message.players.find((player) => player.id === state.youId);
  const ready = Boolean(me && me.ready);
  const button = $('#ready-button');
  button.textContent = ready ? 'Отменить готовность' : 'Готов';
  button.disabled = false;

  const sizeForm = $('#maze-size-form');
  const isOwner = message.ownerId === state.youId;
  sizeForm.hidden = !isOwner;

  if (syncSettings) {
    $('#maze-width').value = String(message.mazeWidth);
    $('#maze-height').value = String(message.mazeHeight);
    $('#maze-algorithm').value = state.mazeAlgorithm;
    $('#maze-corridor').value = String(state.corridorWidth);
  }

  $('#bot-controls').hidden = !isOwner;
  $('#add-bot-button').disabled = message.players.length >= message.maxPlayers;
  $('#maze-fast-bots').checked = Boolean(message.fastBots);

  const hint = $('#lobby-hint');
  if (message.canStart) {
    hint.textContent = 'Все готовы — игра начинается!';
  } else if (!ready) {
    hint.textContent = `Нужно минимум ${message.minPlayers} игроков. Нажмите «Готов», когда будете готовы.`;
  } else {
    hint.textContent = 'Ждём остальных игроков…';
  }
}

function renderColorPicker(message) {
  const me = message.players.find((player) => player.id === state.youId);
  const canPick = Boolean(me) && !me.ready;

  const options = $('#color-options');
  options.innerHTML = PLAYER_COLORS.map((color) => {
    const selected = Boolean(me && me.hue === color.hue);
    const owner = message.players.find(
      (player) => player.id !== state.youId && player.hue === color.hue,
    );
    const disabled = !canPick || Boolean(owner);
    const label = owner
      ? `${color.name} — занят игроком ${owner.name}`
      : color.name;

    return `<button
      type="button"
      class="swatch"
      data-hue="${color.hue}"
      style="--hue: ${color.hue}"
      title="${escapeHtml(label)}"
      aria-label="${escapeHtml(label)}"
      aria-pressed="${selected ? 'true' : 'false'}"
      ${disabled ? 'disabled' : ''}
    ></button>`;
  }).join('');

  const status = $('#color-status');
  if (!me) {
    status.textContent = 'Выберите цвет персонажа.';
  } else if (me.ready) {
    status.textContent = `Ваш цвет: ${playerColorName(me.hue)}. Чтобы сменить цвет, отмените готовность.`;
  } else {
    status.textContent = `Ваш цвет: ${playerColorName(me.hue)}.`;
  }
}

export function renderGame() {
  const screen = $('#game-screen');
  screen.classList.toggle('spectating', Boolean(state.spectate));

  const turn = state.turn;
  const watched = state.spectate
    ? state.players.find((player) => player.id === state.spectate.targetId)
    : null;

  $('#turn-info').textContent = turn
    ? `${turn.name}${turn.id === state.youId ? ' (вы)' : ''}`
    : '—';
  $('#exits-info').textContent = String(state.exitsRemaining);
  $('#energy-info').textContent = watched
    ? String(watched.energy)
    : state.you
      ? String(state.you.energy)
      : '—';
  $('#energy-info').title = watched ? `Энергия: ${watched.name}` : '';

  const you = state.you;
  const mobile = window.matchMedia('(max-width: 560px)').matches;
  const youName = you ? you.name : '—';
  let youStatus = '';
  let youShortStatus = '—';

  if (you) {
    if (state.spectate) {
      youStatus = 'сбежал, наблюдает';
      youShortStatus = 'наблюдает';
    } else if (you.pending === 'choose') {
      youStatus = 'выберите действие';
      youShortStatus = 'выбор';
    } else if (you.pending === 'wait') {
      youStatus = 'ждём ответа';
      youShortStatus = 'ждём';
    } else if (you.pending === 'respond') {
      youStatus = 'вам предложили обмен';
      youShortStatus = 'обмен';
    } else if (you.defeated && you.energy < 1) {
      youStatus = 'повержен, ход пропускается';
      youShortStatus = 'повержен';
    } else if (you.energy < 1) {
      youStatus = 'нет энергии, ход пропускается';
      youShortStatus = 'нет энергии';
    } else if (you.pos && state.phase === 'over') {
      youStatus = 'игра окончена';
      youShortStatus = 'игра окончена';
    } else {
      youShortStatus = 'в игре';
    }
  }

  const youInfo = $('#you-info');
  const fullYouText = youStatus ? `${youName} — ${youStatus}` : youName;
  youInfo.title = fullYouText;
  if (mobile) {
    youInfo.innerHTML = `<span class="you-name">${escapeHtml(youName)}</span><span class="you-status">${escapeHtml(youShortStatus)}</span>`;
  } else {
    youInfo.textContent = fullYouText;
  }

  renderSpectate();
  renderPlayers();
  renderLog();
}

export function spectateFastBotsControl({
  spectatorFastBots,
  lobbyFastBots,
}) {
  const disabled = Boolean(lobbyFastBots);
  return {
    checked: disabled || Boolean(spectatorFastBots),
    disabled,
  };
}

function renderSpectate() {
  const spectate = state.spectate;
  const panel = $('#spectate-panel');
  panel.hidden = !spectate;
  if (!spectate) return;

  const autoActive = spectate.mode === 'auto';
  const buttons = [
    `<button type="button" data-spectate="auto" aria-pressed="${autoActive}">Авто</button>`,
  ];

  for (const player of state.players) {
    if (player.escaped || !player.active) continue;
    const active = !autoActive && spectate.targetId === player.id;
    buttons.push(
      `<button type="button" data-spectate-player="${escapeHtml(player.id)}" aria-pressed="${active}">${escapeHtml(player.name)}</button>`,
    );
  }

  $('#spectate-options').innerHTML = buttons.join('');
  $('#spectate-hint').textContent =
    spectate.mode === 'auto'
      ? `Авто: ${escapeHtml(spectate.targetName)}`
      : `Смотрите за ${escapeHtml(spectate.targetName)}`;
  const fastBotsControl = spectateFastBotsControl({
    spectatorFastBots: state.spectatorFastBots,
    lobbyFastBots: state.lobbyFastBots,
  });
  $('#spectate-fast-bots').checked = fastBotsControl.checked;
  $('#spectate-fast-bots').disabled = fastBotsControl.disabled;
}

function namedPlayerLabel(player) {
  if (!player) return '—';
  return player.id === state.youId ? `${player.name} (вы)` : player.name;
}

function playersSummaryText() {
  if (state.phase === 'over') return 'Игра окончена';

  const current = state.turn;
  const next = state.nextTurn;
  if (!current && !next) return 'Ход не определён';

  const parts = [];
  if (current) parts.push(`Сейчас: ${namedPlayerLabel(current)}`);
  if (next) parts.push(`далее: ${namedPlayerLabel(next)}`);
  return parts.join(' · ');
}

function updatePanelToggle(toggle, collapsed, expandLabel, collapseLabel) {
  if (!toggle) return;
  toggle.setAttribute('aria-expanded', String(!collapsed));
  toggle.setAttribute('aria-label', collapsed ? expandLabel : collapseLabel);
  toggle.textContent = collapsed ? '▸' : '▾';
}

function renderPlayers() {
  const list = $('#players-panel');
  list.innerHTML = playersInTurnOrder()
    .map((player) => {
      const tags = [];
      if (player.escaped) tags.push('сбежал');
      else if (!player.connected) tags.push('отключён');
      else if (player.defeated && player.energy < 1) tags.push(`энергия: ${player.energy}`);

      const classes = [
        player.isTurn && state.phase === 'playing' ? 'current' : '',
        player.escaped ? 'escaped' : '',
        !player.connected ? 'offline' : '',
        player.id === state.watchedId ? 'watched' : '',
      ]
        .filter(Boolean)
        .join(' ');

      return `<li class="${classes}">
        <span class="dot" style="--hue: ${hueForPlayer(player)}"></span>
        <span class="player-name">${escapeHtml(player.name)}</span>
        <span class="tags">${tags.join(' · ')}</span>
      </li>`;
    })
    .join('');

  const summary = $('#players-summary');
  if (summary) {
    summary.textContent = playersSummaryText();
    summary.hidden = !state.playersCollapsed;
  }
  list.hidden = state.playersCollapsed;
  updatePanelToggle(
    $('#players-toggle'),
    state.playersCollapsed,
    'Развернуть игроков',
    'Свернуть игроков',
  );
}

const COMPACT_LOG_ENTRIES = 5;
const MOBILE_LOG_ENTRIES = 3;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function logPlayerMatcher() {
  const byName = new Map();
  for (const player of state.players) {
    if (!player || !player.name || byName.has(player.name)) continue;
    byName.set(player.name, player);
  }
  if (byName.size === 0) return null;

  const pattern = [...byName.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  return { regex: new RegExp(`(${pattern})`, 'g'), byName };
}

export function formatLogEntry(entry) {
  const text = String(entry);
  const matcher = logPlayerMatcher();
  if (!matcher) return escapeHtml(text);

  let html = '';
  let lastIndex = 0;
  for (const match of text.matchAll(matcher.regex)) {
    const player = matcher.byName.get(match[0]);
    html += escapeHtml(text.slice(lastIndex, match.index));
    html += `<span class="log-player" style="--hue: ${hueForPlayer(player)}">${escapeHtml(match[0])}</span>`;
    lastIndex = match.index + match[0].length;
  }
  html += escapeHtml(text.slice(lastIndex));
  return html;
}

export function renderLog() {
  const log = $('#log-panel');
  const toggle = $('#log-toggle');
  if (!log || !toggle) return;

  const mobile = window.matchMedia('(max-width: 560px)').matches;
  const expanded = state.logExpanded;
  const compactLimit = mobile ? MOBILE_LOG_ENTRIES : COMPACT_LOG_ENTRIES;
  const entries = expanded ? state.log : state.log.slice(-compactLimit);
  const previousScrollTop = log.scrollTop;
  const wasAtBottom =
    log.scrollHeight - previousScrollTop - log.clientHeight < 24;

  log.classList.toggle('log-compact', !expanded);
  log.classList.toggle('log-expanded', expanded);
  log.innerHTML = entries
    .map((entry) => `<li>${formatLogEntry(entry)}</li>`)
    .join('');
  log.hidden = state.eventsCollapsed;

  toggle.hidden = state.eventsCollapsed || state.log.length <= compactLimit;
  toggle.textContent = expanded ? 'Свернуть' : mobile ? 'Все' : 'Показать все';
  toggle.setAttribute('aria-expanded', String(expanded));

  const summary = $('#log-summary');
  if (summary) {
    summary.innerHTML = state.log.length
      ? formatLogEntry(state.log[state.log.length - 1])
      : 'Пока событий нет';
    summary.hidden = !state.eventsCollapsed;
  }
  updatePanelToggle(
    $('#events-toggle'),
    state.eventsCollapsed,
    'Развернуть события',
    'Свернуть события',
  );

  if (expanded) {
    log.scrollTop = wasAtBottom ? log.scrollHeight : previousScrollTop;
  }
}

export function closeModal() {
  $('#modal-root').innerHTML = '';
}

export function showInfoModal() {
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay">
    <div class="card modal" role="dialog" aria-modal="true" aria-labelledby="info-title">
      <h2 id="info-title">Правила игры</h2>
      <p class="muted">
        Ход или действие стоит 1 энергию, каждый круг начисляется +1.
      </p>
      <p class="muted">
        Проигравший бой теряет 3 энергии и становится поверженным: на его
        клетку можно заступить, пока он пропускает ходы.
      </p>
      <p class="muted">Обычный соперник всегда вызывает обмен или бой.</p>
      <p class="muted">
        Видно только 8 соседних клеток — исследованная карта запоминается.
      </p>
      <div class="modal-actions">
        <button type="button" data-action="close">Понятно</button>
      </div>
    </div>
  </div>`;

  root
    .querySelector('[data-action="close"]')
    .addEventListener('click', closeModal);

  const overlay = root.querySelector('.overlay');
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeModal();
  });
}

export function showChoiceModal(message, onChoose) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay">
    <div class="card modal" role="dialog" aria-modal="true">
      <h2>На пути игрок ${escapeHtml(message.targetName)}</h2>
      <p class="muted">Соперник занимает клетку. Что делаем?</p>
      <p class="muted">
        Обмен: по 1 энергии каждому. Бой: победитель тратит 1 энергию,
        проигравший — 3.
      </p>
      <div class="modal-actions">
        <button type="button" data-action="swap">Поменяться клетками</button>
        <button type="button" data-action="fight" class="danger">Вступить в бой</button>
      </div>
    </div>
  </div>`;

  root.querySelector('[data-action="swap"]').addEventListener('click', () => {
    closeModal();
    onChoose('swap');
  });
  root.querySelector('[data-action="fight"]').addEventListener('click', () => {
    closeModal();
    onChoose('fight');
  });
}

export function showSwapModal(message, onRespond) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay">
    <div class="card modal" role="dialog" aria-modal="true">
      <h2>${escapeHtml(message.fromName)} предлагает обмен</h2>
      <p class="muted">
        Обмен стоит по 1 энергии каждому. Если отказаться, начнётся бой:
        победитель тратит 1 энергию, проигравший — 3.
      </p>
      <div class="modal-actions">
        <button type="button" data-action="accept">Принять обмен</button>
        <button type="button" data-action="decline" class="danger">Отказаться (бой)</button>
      </div>
    </div>
  </div>`;

  root.querySelector('[data-action="accept"]').addEventListener('click', () => {
    onRespond(true);
  });
  root.querySelector('[data-action="decline"]').addEventListener('click', () => {
    onRespond(false);
  });
}

export function showGameOver(message, onViewMap, onBack) {
  const escaped =
    message.escaped.length > 0
      ? message.escaped.map(escapeHtml).join(', ')
      : 'никто';
  const losers =
    message.losers.length > 0 ? message.losers.map(escapeHtml).join(', ') : '—';

  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay">
    <div class="card modal" role="dialog" aria-modal="true">
      <h2>Игра окончена</h2>
      <p><span class="label">Сбежали:</span> ${escaped}</p>
      <p><span class="label">Не сбежали:</span> ${losers}</p>
      <div class="modal-actions">
        <button type="button" data-action="map" class="secondary">Посмотреть карту</button>
        <button type="button" data-action="back">В лобби</button>
      </div>
    </div>
  </div>`;

  root
    .querySelector('[data-action="map"]')
    .addEventListener('click', () => {
      closeModal();
      onViewMap();
    });

  const button = root.querySelector('[data-action="back"]');
  button.addEventListener('click', () => {
    button.disabled = true;
    button.textContent = 'Ждём остальных…';
    onBack();
  });
}

export function showBackToLobby() {
  const button = $('#back-to-lobby-button');
  button.hidden = false;
  button.disabled = false;
  button.textContent = 'В лобби';
}

export function hideBackToLobby() {
  const button = $('#back-to-lobby-button');
  if (!button) return;
  button.hidden = true;
  button.disabled = false;
  button.textContent = 'В лобби';
}

export function showWaitingForLobby(count) {
  const button = $('#back-to-lobby-button');
  button.hidden = false;
  button.disabled = true;
  button.textContent =
    count === 1 ? 'Ждём другого игрока…' : 'Ждём остальных игроков…';
  toast(count === 1 ? 'Ожидаем другого игрока…' : 'Ожидаем других игроков…');
}

export function toast(message) {
  const root = $('#toast-root');
  const element = document.createElement('div');
  element.className = 'toast';

  const text = document.createElement('span');
  text.className = 'toast-text';
  text.textContent = message;

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.setAttribute('aria-label', 'Закрыть сообщение');
  close.textContent = '×';

  element.append(text, close);
  root.append(element);

  while (root.children.length > 3) {
    root.firstElementChild.remove();
  }

  let hideTimer;
  let removeTimer;
  const remove = () => {
    window.clearTimeout(hideTimer);
    window.clearTimeout(removeTimer);
    element.classList.add('toast-out');
    removeTimer = window.setTimeout(() => element.remove(), 250);
  };

  close.addEventListener('click', remove);
  hideTimer = window.setTimeout(remove, 4000);
}

export function showConnectionLost() {
  const overlay = $('#connection-overlay');
  overlay.hidden = false;
}
