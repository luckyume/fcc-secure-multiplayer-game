import Player from './Player.mjs';
import Collectible from './Collectible.mjs';
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  HUD_HEIGHT,
  ARENA,
  PLAYER_SIZE,
  ITEM_SIZE,
  PLAYER_STEP,
  TICKS_PER_SECOND,
} from './config.mjs';

const socket = io();
const canvas = document.getElementById('game-window');
const context = canvas.getContext('2d');

const FONT = '"Press Start 2P", monospace';
const MY_COLOR = '#22d3ee';
const OPPONENT_COLORS = ['#a78bfa', '#f472b6', '#fb923c', '#60a5fa', '#a3e635', '#e2e8f0'];
const GEM_COLORS = { 1: '#fbbf24', 2: '#34d399', 3: '#fb7185' };
const POPUP_MS = 800;

const KEY_DIRECTIONS = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

// ---------------------------------------------------------------------------
// Game state: a copy of what the server says, plus our own predicted moves
// ---------------------------------------------------------------------------

let myId = null;
let connected = false;
let item = null; // the Collectible on the board
let lastSentPosition = null;
const players = new Map(); // id -> Player
const lookDirections = new Map(); // id -> { x, y }: where each avatar's eyes look
const drawnPositions = new Map(); // id -> { x, y }: where each avatar is drawn
const heldDirections = new Set();
const popups = []; // "+N" labels where a gem was just collected

const getMe = () => players.get(myId);

function setLook(id, dx, dy) {
  if (dx !== 0 || dy !== 0) lookDirections.set(id, { x: Math.sign(dx), y: Math.sign(dy) });
}

// ---------------------------------------------------------------------------
// Messages from the server
// ---------------------------------------------------------------------------

socket.on('connect', () => {
  connected = true;
});

socket.on('disconnect', () => {
  connected = false;
  heldDirections.clear();
});

// Sent on every (re)connection: start again from a clean slate.
socket.on('welcome', ({ id }) => {
  myId = id;
  item = null;
  lastSentPosition = null;
  players.clear();
  lookDirections.clear();
  drawnPositions.clear();
});

socket.on('state', state => {
  const online = new Set();

  state.players.forEach(data => {
    online.add(data.id);
    const player = players.get(data.id);

    if (!player) {
      players.set(data.id, new Player(data));
      return;
    }

    player.score = data.score;
    // Our own avatar moves as soon as a key is pressed and is only moved by
    // the server through a 'correction'. Everyone else follows the server.
    if (data.id !== myId) {
      setLook(data.id, data.x - player.x, data.y - player.y);
      player.x = data.x;
      player.y = data.y;
    }
  });

  players.forEach((player, id) => {
    if (!online.has(id)) {
      players.delete(id);
      lookDirections.delete(id);
      drawnPositions.delete(id);
    }
  });

  if (!state.item) {
    item = null;
  } else if (!item || item.id !== state.item.id) {
    item = new Collectible(state.item);
  }
});

// The server refused our last move (for example, it was too fast): snap back.
socket.on('correction', ({ x, y }) => {
  const me = getMe();
  if (!me) return;
  me.x = x;
  me.y = y;
  lastSentPosition = { x, y };
});

socket.on('collected', ({ playerId, value, x, y }) => {
  popups.push({
    text: `+${value}`,
    x: x + ITEM_SIZE / 2,
    y,
    color: playerId === myId ? '#fbbf24' : '#94a3b8',
    shownAt: null, // set by the first frame that draws it
  });
});

// ---------------------------------------------------------------------------
// Keyboard: WASD and the arrow keys
// ---------------------------------------------------------------------------

document.addEventListener('keydown', event => {
  const direction = KEY_DIRECTIONS[event.code];
  if (!direction) return;
  event.preventDefault(); // keep the arrow keys from scrolling the page
  heldDirections.add(direction);
});

document.addEventListener('keyup', event => {
  const direction = KEY_DIRECTIONS[event.code];
  if (direction) heldDirections.delete(direction);
});

// A key released while the window is not focused never sends 'keyup'.
window.addEventListener('blur', () => heldDirections.clear());

// ---------------------------------------------------------------------------
// Game loop: fixed-rate movement, then drawing
// ---------------------------------------------------------------------------

const MAX_TICKS_PER_FRAME = 5; // after a pause (e.g. a hidden tab), do not fast-forward
let pendingTicks = 0;
let lastFrameAt = null;

function tick() {
  const me = getMe();
  if (!me || !connected) return;

  heldDirections.forEach(direction => me.movePlayer(direction, PLAYER_STEP));

  const lookX = (heldDirections.has('right') ? 1 : 0) - (heldDirections.has('left') ? 1 : 0);
  const lookY = (heldDirections.has('down') ? 1 : 0) - (heldDirections.has('up') ? 1 : 0);
  setLook(myId, lookX, lookY);
}

function sendPosition() {
  const me = getMe();
  if (!me) return;

  if (!lastSentPosition) {
    lastSentPosition = { x: me.x, y: me.y }; // the server already knows our spawn point
    return;
  }
  if (me.x === lastSentPosition.x && me.y === lastSentPosition.y) return;

  lastSentPosition = { x: me.x, y: me.y };
  socket.emit('move', lastSentPosition);
}

function frame(now) {
  if (lastFrameAt !== null) {
    const elapsedTicks = ((now - lastFrameAt) * TICKS_PER_SECOND) / 1000;
    pendingTicks = Math.min(pendingTicks + elapsedTicks, MAX_TICKS_PER_FRAME);
  }
  lastFrameAt = now;

  while (pendingTicks >= 1) {
    tick();
    pendingTicks -= 1;
  }

  sendPosition();
  draw(now);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function draw(now) {
  const me = getMe();

  drawArena();
  drawHud(me);
  if (item) drawGem(item, now);

  players.forEach(player => {
    if (player.id !== myId) drawAvatar(player, colorFor(player.id), false);
  });
  if (me) drawAvatar(me, MY_COLOR, true); // drawn last so it is never hidden

  drawPopups(now);

  if (!connected) drawMessage(myId ? 'Reconnecting...' : 'Connecting...');
  else if (!me) drawMessage('Joining...');
}

function drawArena() {
  context.fillStyle = '#0b1020';
  context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // A faint dot grid makes movement easier to follow.
  context.fillStyle = 'rgba(148, 163, 184, 0.15)';
  for (let x = ARENA.left + 12; x < ARENA.right; x += 24) {
    for (let y = ARENA.top + 12; y < ARENA.bottom; y += 24) {
      context.fillRect(x, y, 2, 2);
    }
  }

  context.strokeStyle = '#334155';
  context.lineWidth = 2;
  context.strokeRect(
    ARENA.left - 1,
    ARENA.top - 1,
    ARENA.right - ARENA.left + 2,
    ARENA.bottom - ARENA.top + 2
  );
}

function drawHud(me) {
  context.fillStyle = '#111827';
  context.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);

  const middle = HUD_HEIGHT / 2;
  context.font = `12px ${FONT}`;
  context.textBaseline = 'middle';

  context.fillStyle = '#e2e8f0';
  context.textAlign = 'left';
  context.fillText(me ? `Score: ${me.score}` : 'Score: -', 14, middle);

  context.textAlign = 'right';
  const rank = me ? me.calculateRank(Array.from(players.values())) : 'Rank: -';
  context.fillText(rank, CANVAS_WIDTH - 14, middle);

  context.fillStyle = '#fbbf24';
  context.textAlign = 'center';
  context.fillText('GEM GRAB', CANVAS_WIDTH / 2, middle);
}

function drawGem(gem, now) {
  const radius = ITEM_SIZE / 2;
  const centerX = gem.x + radius;
  const centerY = gem.y + radius + Math.sin(now / 200) * 2; // gentle bobbing

  context.beginPath();
  context.moveTo(centerX, centerY - radius);
  context.lineTo(centerX + radius, centerY);
  context.lineTo(centerX, centerY + radius);
  context.lineTo(centerX - radius, centerY);
  context.closePath();
  context.fillStyle = GEM_COLORS[gem.value] || GEM_COLORS[1];
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  context.stroke();

  // Shine
  context.beginPath();
  context.moveTo(centerX, centerY - radius + 4);
  context.lineTo(centerX + radius / 2, centerY);
  context.lineTo(centerX, centerY);
  context.closePath();
  context.fillStyle = 'rgba(255, 255, 255, 0.5)';
  context.fill();
}

function drawAvatar(player, color, isMe) {
  const position = drawnPosition(player);
  const left = Math.round(position.x);
  const top = Math.round(position.y);
  const size = PLAYER_SIZE;

  roundedRectPath(left, top, size, size, 8);
  context.fillStyle = color;
  context.fill();
  if (isMe) {
    context.lineWidth = 3;
    context.strokeStyle = '#ffffff';
    context.stroke();
  }

  // Eyes that look where the avatar last moved
  const look = lookDirections.get(player.id) || { x: 0, y: 1 };
  [-6, 6].forEach(offset => {
    const eyeX = left + size / 2 + offset;
    const eyeY = top + size / 2 - 3;
    fillCircle(eyeX, eyeY, 5, '#ffffff');
    fillCircle(eyeX + look.x * 2, eyeY + look.y * 2, 2.5, '#0f172a');
  });

  if (isMe) {
    context.font = `8px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.fillStyle = '#ffffff';
    context.fillText('YOU', left + size / 2, top - 4);
  }
}

// Other avatars glide toward their latest synced position, so the server's
// updates (SYNC_RATE per second) still look smooth at 60 frames per second.
function drawnPosition(player) {
  const drawn = drawnPositions.get(player.id);
  if (player.id === myId || !drawn) {
    const exact = { x: player.x, y: player.y };
    drawnPositions.set(player.id, exact);
    return exact;
  }
  drawn.x += (player.x - drawn.x) * 0.35;
  drawn.y += (player.y - drawn.y) * 0.35;
  return drawn;
}

function drawPopups(now) {
  context.font = `12px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'bottom';

  for (let i = popups.length - 1; i >= 0; i--) {
    const popup = popups[i];
    if (popup.shownAt === null) popup.shownAt = now;
    const age = now - popup.shownAt;
    if (age > POPUP_MS) {
      popups.splice(i, 1);
      continue;
    }
    context.globalAlpha = 1 - age / POPUP_MS;
    context.fillStyle = popup.color;
    context.fillText(popup.text, popup.x, popup.y - age / 25);
  }
  context.globalAlpha = 1;
}

function drawMessage(text) {
  context.fillStyle = 'rgba(2, 6, 23, 0.75)';
  context.fillRect(0, HUD_HEIGHT, CANVAS_WIDTH, CANVAS_HEIGHT - HUD_HEIGHT);
  context.font = `14px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#e2e8f0';
  context.fillText(text, CANVAS_WIDTH / 2, (CANVAS_HEIGHT + HUD_HEIGHT) / 2);
}

function colorFor(id) {
  let hash = 0;
  for (const char of String(id)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return OPPONENT_COLORS[hash % OPPONENT_COLORS.length];
}

function roundedRectPath(x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function fillCircle(x, y, radius, color) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}
