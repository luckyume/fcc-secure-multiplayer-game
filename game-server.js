'use strict';

/*
 * Game server: the real-time multiplayer part, over Socket.io.
 *
 * The server owns the game. Clients only report where they moved to; the
 * server checks that each move is possible (well-formed, inside the arena,
 * no faster than the game allows), applies it with Player#movePlayer,
 * decides when a gem is collected and keeps the scores. A modified client
 * therefore cannot teleport, change its score or grab a gem it never reached.
 *
 * Messages
 *   server -> client  'welcome'    { id }                     your player id
 *                     'state'      { players, item }          players: [{ id, x, y, score }]
 *                     'correction' { x, y }                   your real position after a refused move
 *                     'collected'  { playerId, value, x, y }  someone picked up a gem
 *   client -> server  'move'       { x, y }                   my avatar's new position
 */

const { randomUUID } = require('crypto');

// Moves can arrive in bursts, so allow a little more than top speed and keep
// up to half a second of unused movement in reserve.
const SPEED_TOLERANCE = 1.25;
const MOVE_RESERVE_SECONDS = 0.5;

// Player, Collectible and the settings are ES modules shared with the browser.
function loadSharedModules() {
  return Promise.all([
    import('./public/Player.mjs'),
    import('./public/Collectible.mjs'),
    import('./public/config.mjs'),
  ]).then(([playerModule, collectibleModule, config]) => ({
    Player: playerModule.default,
    Collectible: collectibleModule.default,
    config,
  }));
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const isPosition = value =>
  value !== null &&
  typeof value === 'object' &&
  Number.isFinite(value.x) &&
  Number.isFinite(value.y);

function createGame(io, { Player, Collectible, config }) {
  const { ARENA, PLAYER_SIZE, ITEM_SIZE, PLAYER_SPEED, SYNC_RATE } = config;
  const maxReserve = PLAYER_SPEED * MOVE_RESERVE_SECONDS;

  const players = new Map(); // socket id -> Player
  let item = null; // the Collectible currently on the board
  let changed = false; // does everyone need a fresh 'state'?

  const randomSpot = size => ({
    x: randomInt(ARENA.left, ARENA.right - size),
    y: randomInt(ARENA.top, ARENA.bottom - size),
  });

  // 60% of gems are worth 1 point, 30% are worth 2 and 10% are worth 3.
  function randomValue() {
    const roll = Math.random();
    if (roll < 0.6) return 1;
    if (roll < 0.9) return 2;
    return 3;
  }

  // A new gem appears where no avatar is standing (tries a few random spots).
  function spawnItem() {
    let gem;
    for (let attempt = 0; attempt < 25; attempt++) {
      const spot = randomSpot(ITEM_SIZE);
      gem = new Collectible({ x: spot.x, y: spot.y, value: randomValue(), id: randomUUID() });
      const covered = Array.from(players.values()).some(player => player.collision(gem));
      if (!covered) break;
    }
    return gem;
  }

  // A new player starts somewhere it is not already touching the gem.
  function spawnPlayer(id) {
    let player;
    for (let attempt = 0; attempt < 25; attempt++) {
      const spot = randomSpot(PLAYER_SIZE);
      player = new Player({ x: spot.x, y: spot.y, score: 0, id });
      if (!player.collision(item)) break;
    }
    return player;
  }

  function snapshot() {
    return {
      players: Array.from(players.values(), ({ id, x, y, score }) => ({ id, x, y, score })),
      item: item && { id: item.id, x: item.x, y: item.y, value: item.value },
    };
  }

  function collect(player) {
    const gem = item;
    player.score += gem.value;
    item = spawnItem();
    changed = true;
    io.emit('collected', { playerId: player.id, value: gem.value, x: gem.x, y: gem.y });
  }

  function addPlayer(socket) {
    if (!socket.connected) return; // left before the game had finished loading

    const player = spawnPlayer(socket.id);
    players.set(player.id, player);
    changed = true;

    socket.emit('welcome', { id: player.id });
    socket.emit('state', snapshot());

    let reserve = maxReserve; // how many pixels this player may move right now
    let lastMoveAt = Date.now();

    socket.on('move', target => {
      if (!isPosition(target)) return; // ignore malformed messages

      const now = Date.now();
      const earned = ((now - lastMoveAt) / 1000) * PLAYER_SPEED * SPEED_TOLERANCE;
      reserve = Math.min(maxReserve, reserve + earned);
      lastMoveAt = now;

      // Head for the requested spot, but never further than the reserve allows.
      const dx = clamp(target.x - player.x, -reserve, reserve);
      const dy = clamp(target.y - player.y, -reserve, reserve);
      reserve -= Math.max(Math.abs(dx), Math.abs(dy));

      if (dx !== 0) player.movePlayer(dx > 0 ? 'right' : 'left', Math.abs(dx));
      if (dy !== 0) player.movePlayer(dy > 0 ? 'down' : 'up', Math.abs(dy));
      changed = true;

      if (Math.abs(player.x - target.x) > 0.01 || Math.abs(player.y - target.y) > 0.01) {
        socket.emit('correction', { x: player.x, y: player.y });
      }

      if (player.collision(item)) collect(player);
    });

    socket.on('disconnect', () => {
      players.delete(player.id);
      changed = true;
    });
  }

  item = spawnItem();

  // Send the state to everyone, at most SYNC_RATE times per second and only
  // when something changed, however many messages the clients send.
  setInterval(() => {
    if (!changed) return;
    changed = false;
    io.emit('state', snapshot());
  }, 1000 / SYNC_RATE);

  return { addPlayer };
}

module.exports = function startGameServer(io) {
  const game = loadSharedModules().then(shared => createGame(io, shared));
  game.catch(err => console.error('The game server could not start:', err));

  io.on('connection', socket => {
    game
      .then(({ addPlayer }) => addPlayer(socket))
      .catch(err => console.error('Could not add a player:', err));
  });

  return game;
};
