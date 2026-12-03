# Secure Real Time Multiplayer Game

This is the boilerplate for the Secure Real Time Multiplayer Game project. Instructions for building your project can be found at https://www.freecodecamp.org/learn/information-security/information-security-projects/secure-real-time-multiplayer-game

## Gem Grab

A real-time multiplayer game built with the HTML Canvas API and Socket.io.

- Move your avatar with WASD or the arrow keys and grab gems worth 1, 2 or 3 points.
- Your rank among all connected players is calculated from the scores (`Player#calculateRank`).
- The server owns the game: it checks every move (no teleporting or speeding), decides when a
  gem is collected and keeps the scores, so a modified client cannot cheat.
- Security headers with helmet 3: no MIME sniffing, XSS filter, no client-side caching, and
  `X-Powered-By: PHP 7.4.3`.

Code: `public/Player.mjs`, `public/Collectible.mjs` and `public/config.mjs` are shared by the
browser (`public/game.mjs`) and the server (`game-server.js`); `server.js` sets up Express,
helmet and Socket.io.

See [RUN-ON-MAC.md](RUN-ON-MAC.md) to run it locally.
