import { state, hueForPlayer } from './state.js';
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
  if (width === 'random' || height === 'random') return 'Случайный размер';
  return `${width}×${height}`;
}

export function syncRandomSize(prefix) {
  const checkbox = $(`#${prefix}-random-size`);
  const width = $(`#${prefix}-width`);
  const height = $(`#${prefix}-height`);
  if (!checkbox || !width || !height) return;
  width.disabled = checkbox.checked;
  height.disabled = checkbox.checked;
}

export function syncAlgorithmPool(prefix) {
  const select = $(`#${prefix}-algorithm`);
  const pool = $(`#${prefix}-algorithm-pool`);
  if (!select || !pool) return;
  pool.hidden = select.value !== 'random';
}

function setPoolCheckboxes(containerSelector, pool) {
  const container = $(containerSelector);
  if (!container) return;

  const values = new Set(
    Array.isArray(pool) && pool.length > 0
      ? pool
      : ['classic', 'prim', 'braided', 'wide'],
  );
  for (const input of container.querySelectorAll('input[data-algorithm]')) {
    input.checked = values.has(input.dataset.algorithm);
  }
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

export function renderLobby(message) {
  state.lobby = message;
  state.roomId = message.roomId;
  state.ownerId = message.ownerId;
  state.mazeWidth = message.mazeWidth;
  state.mazeHeight = message.mazeHeight;
  state.mazeAlgorithm = message.algorithm ?? 'prim';
  state.corridorWidth = message.corridorWidth ?? 1;
  state.algorithmPool = Array.isArray(message.algorithmPool)
    ? [...message.algorithmPool]
    : ['classic', 'prim', 'braided', 'wide'];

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

  const randomSize =
    message.mazeWidth === 'random' || message.mazeHeight === 'random';
  $('#maze-random-size').checked = randomSize;
  if (message.mazeWidth !== 'random') {
    $('#maze-width').value = String(message.mazeWidth);
  } else if (!$('#maze-width').value) {
    $('#maze-width').value = '15';
  }
  if (message.mazeHeight !== 'random') {
    $('#maze-height').value = String(message.mazeHeight);
  } else if (!$('#maze-height').value) {
    $('#maze-height').value = '15';
  }
  syncRandomSize('maze');

  $('#maze-algorithm').value = state.mazeAlgorithm;
  $('#maze-corridor').value = String(state.corridorWidth);
  setPoolCheckboxes('#maze-algorithm-pool', state.algorithmPool);
  syncAlgorithmPool('maze');

  $('#bot-controls').hidden = !isOwner;
  $('#add-bot-button').disabled = message.players.length >= message.maxPlayers;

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
  list.innerHTML = state.players
    .map((player) => {
      const tags = [`энергия: ${player.energy}`];
      if (player.id === state.youId) tags.push('вы');
      if (player.bot) tags.push('бот');
      if (player.isTurn && state.phase === 'playing') tags.push('ходит');
      if (player.id === state.watchedId) tags.push('наблюдаете');
      if (player.escaped) tags.push('сбежал');
      else if (!player.connected) tags.push('отключён');
      else if (player.defeated && player.energy < 1) tags.push('повержен');
      else if (player.energy < 1) tags.push('нет энергии');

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
    .map((entry) => `<li>${escapeHtml(entry)}</li>`)
    .join('');
  log.hidden = state.eventsCollapsed;

  toggle.hidden = state.eventsCollapsed || state.log.length <= compactLimit;
  toggle.textContent = expanded ? 'Свернуть' : mobile ? 'Все' : 'Показать все';
  toggle.setAttribute('aria-expanded', String(expanded));

  const summary = $('#log-summary');
  if (summary) {
    summary.textContent = state.log.length
      ? state.log[state.log.length - 1]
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
