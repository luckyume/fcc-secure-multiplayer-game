import { ARENA, PLAYER_SIZE, ITEM_SIZE } from './config.mjs';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

class Player {
  constructor({ x, y, score = 0, id }) {
    this.x = x;
    this.y = y;
    this.score = score;
    this.id = id;
  }

  /**
   * Moves the avatar `speed` pixels "up", "down", "left" or "right".
   * The avatar is kept inside the arena, so it can never leave the board.
   */
  movePlayer(dir, speed) {
    if (!Number.isFinite(speed)) return;

    switch (dir) {
      case 'up':
        this.y -= speed;
        break;
      case 'down':
        this.y += speed;
        break;
      case 'left':
        this.x -= speed;
        break;
      case 'right':
        this.x += speed;
        break;
      default:
        return; // unknown direction: stay put
    }

    this.x = clamp(this.x, ARENA.left, ARENA.right - PLAYER_SIZE);
    this.y = clamp(this.y, ARENA.top, ARENA.bottom - PLAYER_SIZE);
  }

  /**
   * Returns true when this player's avatar overlaps the collectible `item`.
   * Both are squares whose x and y are their top-left corner.
   */
  collision(item) {
    if (!item) return false;

    return (
      this.x < item.x + ITEM_SIZE &&
      item.x < this.x + PLAYER_SIZE &&
      this.y < item.y + ITEM_SIZE &&
      item.y < this.y + PLAYER_SIZE
    );
  }

  /**
   * Ranks this player by score among `arr` (all connected players) and
   * returns "Rank: currentRanking/totalPlayers". Equal scores share a rank.
   */
  calculateRank(arr) {
    const playersAhead = arr.filter(player => player.score > this.score).length;
    return `Rank: ${playersAhead + 1}/${arr.length}`;
  }
}

export default Player;
