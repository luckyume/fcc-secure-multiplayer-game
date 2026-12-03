# Run on a Mac at http://localhost:3000

## 1. Node.js version

Use **Node.js 22 LTS** (the project has an `.nvmrc` with `22`). Node 24 also works:
`server.js` restores the legacy `res._headers` property that Node 24 removed and that
freeCodeCamp's test route (`/_api/app-info`) still reads.

```bash
node -v                      # should print v22.x (v24.x is fine too)
```

To install Node 22:

- With nvm: `nvm install 22 && nvm use 22` (or, inside the project folder, `nvm install && nvm use`).
- With Homebrew: `brew install node@22`, then `export PATH="$(brew --prefix node@22)/bin:$PATH"`.

## 2. Get the code and install

```bash
git clone https://github.com/luckyume/fcc-secure-multiplayer-game.git
cd fcc-secure-multiplayer-game
npm install
```

`npm install` uses the boilerplate's `package-lock.json` (helmet 3, socket.io 2, and so on).
Deprecation and `npm audit` warnings about these old packages are expected.
**Do not run `npm audit fix --force`.** It would upgrade helmet past 3.x and socket.io past 2.x,
and that breaks both the security setup and the game.

## 3. Configure

```bash
cp .env.example .env
```

`.env` sets `PORT=3000` and `NODE_ENV=test`. With `NODE_ENV=test`, the bundled tests run
automatically after startup. freeCodeCamp's header tests pass with or without it.

## 4. Start

```bash
npm start
```

Expected output:

- `Listening on port 3000`
- `Running Tests...`
- After about 2 s, the test report ending in **11 passing** (7 unit tests and 4 functional tests).
- Harmless warnings you can ignore: `helmet.noCache is deprecated` and, on Node 22,
  `[DEP0066] DeprecationWarning: OutgoingMessage.prototype._headers is deprecated`.

To play, open http://localhost:3000. Open a second tab or browser window to add another player.
Move with WASD or the arrow keys.

Quick header check from a second terminal:

```bash
curl -s http://localhost:3000/_api/app-info
```

It should show `"x-content-type-options":"nosniff"`, `"x-xss-protection":"1; mode=block"`,
`"surrogate-control":"no-store"`, `"cache-control":"no-store, no-cache, must-revalidate, proxy-revalidate"`,
`"pragma":"no-cache"`, `"expires":"0"` and `"x-powered-by":"PHP 7.4.3"`.

## 5. Submit on freeCodeCamp

Keep the server running while freeCodeCamp's tests run.

- **Solution Link:** `http://localhost:3000` (no trailing slash)
- **Source Code Link:** `https://github.com/luckyume/secure-real-time-multiplayer-game`

Use Chrome or Firefox. If Chrome asks whether freecodecamp.org may access apps or devices on
your local network or this device, click **Allow**. Otherwise the tests cannot reach localhost.
Safari may block calls from an https page to `http://localhost`.

## 6. Stop

Press `Ctrl+C` in the terminal that runs `npm start`.

If port 3000 is still busy later, find and stop the process that holds it:

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN    # shows the PID
kill <PID>
```

## Optional: run the tests without starting the game

```bash
npm test
```

This runs mocha on port 3005, so it also works while the game is running on port 3000.
