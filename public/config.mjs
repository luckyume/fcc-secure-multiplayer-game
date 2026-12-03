/*
 * Game settings shared by the browser (game.mjs) and the server
 * (game-server.js), so both sides agree on the size of the board,
 * the size of the pieces and how fast avatars move.
 */

export const CANVAS_WIDTH = 640;
export const CANVAS_HEIGHT = 480;

// Height of the status bar (score, title, rank) at the top of the canvas.
export const HUD_HEIGHT = 48;

// The playing field: everything below the status bar, inside a 10px margin.
export const ARENA = Object.freeze({
  left: 10,
  top: HUD_HEIGHT + 10,
  right: CANVAS_WIDTH - 10,
  bottom: CANVAS_HEIGHT - 10,
});

// Avatars and collectibles are squares; their x and y are the top-left corner.
export const PLAYER_SIZE = 30;
export const ITEM_SIZE = 20;

// Movement runs in fixed ticks: PLAYER_STEP pixels per tick for each held direction.
export const TICKS_PER_SECOND = 60;
export const PLAYER_STEP = 4;
export const PLAYER_SPEED = PLAYER_STEP * TICKS_PER_SECOND; // pixels per second

// How many times per second the server sends the game state to every player.
export const SYNC_RATE = 30;
