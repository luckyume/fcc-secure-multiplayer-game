require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const expect = require('chai');
const socket = require('socket.io');
const helmet = require('helmet');
const cors = require('cors');

const startGameServer = require('./game-server.js');
const fccTestingRoutes = require('./routes/fcctesting.js');
const runner = require('./test-runner.js');

const app = express();

// Security headers (helmet@3 API, as the project requires)
app.use(helmet.noSniff()); // X-Content-Type-Options: nosniff
app.use(helmet.xssFilter()); // X-XSS-Protection: 1; mode=block
app.use(helmet.noCache()); // Surrogate-Control, Cache-Control, Pragma, Expires
app.use(helmet.hidePoweredBy({ setTo: 'PHP 7.4.3' })); // X-Powered-By: PHP 7.4.3

// routes/fcctesting.js (which must not be edited) reads the legacy
// `res._headers` property for /_api/app-info. Node.js 24 removed it, so add
// it back on this app's responses when it is missing. Older Node versions
// still have it and are left alone.
if (!('_headers' in app.response)) {
  Object.defineProperty(app.response, '_headers', {
    get() {
      return this.getHeaders();
    },
  });
}

app.use('/public', express.static(process.cwd() + '/public'));
app.use('/assets', express.static(process.cwd() + '/assets'));

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Browsers that ask for Private Network Access permission (a public https
// page such as freeCodeCamp calling this local server) get it here.
app.use(function (req, res, next) {
  if (req.headers['access-control-request-private-network']) {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  next();
});

//For FCC testing purposes and enables user to connect from outside the hosting platform
app.use(cors({origin: '*'}));

// Index page (static HTML)
app.route('/')
  .get(function (req, res) {
    res.sendFile(process.cwd() + '/views/index.html');
  });

//For FCC testing purposes
fccTestingRoutes(app);

// 404 Not Found Middleware
app.use(function(req, res, next) {
  res.status(404)
    .type('text')
    .send('Not Found');
});

const portNum = process.env.PORT || 3000;

// Set up server and tests
const server = app.listen(portNum, () => {
  console.log(`Listening on port ${portNum}`);
  if (process.env.NODE_ENV==='test') {
    console.log('Running Tests...');
    setTimeout(function () {
      try {
        runner.run();
      } catch (error) {
        console.log('Tests are not valid:');
        console.error(error);
      }
    }, 1500);
  }
});

// Real-time multiplayer game (see game-server.js). Game messages are tiny,
// so anything larger than 100 kB is refused.
const io = socket(server, { maxHttpBufferSize: 1e5 });
startGameServer(io);

module.exports = app; // For testing
