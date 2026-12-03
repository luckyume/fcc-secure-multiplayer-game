/*
 * A gem that players can pick up. `value` is the number of points it is
 * worth (1, 2 or 3; the game draws each value in its own colour).
 * Like a player, x and y are the top-left corner of its square
 * (ITEM_SIZE in config.mjs).
 */
class Collectible {
  constructor({ x, y, value = 1, id }) {
    this.x = x;
    this.y = y;
    this.value = value;
    this.id = id;
  }
}

/*
  Note: Attempt to export this for use
  in server.js
*/
try {
  module.exports = Collectible;
} catch(e) {}

export default Collectible;
