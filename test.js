const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
test('Página pública, API, sinal do jogo e isolamento', async (t) => {
  const probe = http.createServer((req, res) => {
    assert.equal(req.url, '/v1/join');
    res.end(JSON.stringify({ protocol: 2259, players: 4, maxPlayers: 10 }));
  });
  const bind = (server) =>
    new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve(server.address().port));
      t.after(() => server.close());
    });
  process.env.MC_HOST = '127.0.0.1';
  process.env.MC_PORT = String(await bind(probe));
  process.env.HEARTBEAT_SECRET = 'fixture';
  process.env.WHATSAPP_INVITE = 'https://chat.whatsapp.com/testOnly123456';
  const root = 'http://127.0.0.1:' + (await bind(require('./server')));
  const get = async (url) => fetch(root + url);
  const status = async () => (await get('/api/status')).json();
  const html = await (await get('/')).text();
  assert.ok(
    html.includes('minecraft://?addExternalServer=ReloadMine|127.0.0.1:' + process.env.MC_PORT),
  );
  assert.ok(
    html.includes('minecraft://connect?serverUrl=127.0.0.1&amp;serverPort=' + process.env.MC_PORT),
  );
  assert.ok(html.includes('href="' + process.env.WHATSAPP_INVITE + '"'));
  assert.doesNotMatch(html, /psychic-celebrity|altare\.global/);
  assert.match(html, /<link rel="icon"[^>]+href="\/reload-64.png"/);
  assert.doesNotMatch(html, /<audio|id="audio"/);
  assert.equal((await get('/favicon.ico')).headers.get('content-type'), 'image/png');
  for (const file of [
    '/site.js',
    '/motion.js',
    '/bloco.svg',
    '/vale.webp',
    '/coast.webp',
    '/mobile.webp',
    '/reef.webp',
    '/mine.webp',
    '/crest.webp',
    '/wildlife.js',
    '/russo.woff2',
    '/site.css',
    '/reload-64.png',
    '/reload-180.png',
    '/reload-800.webp',
    '/reload-1254.webp',
    '/barlow.woff2',
    '/dm-sans.woff2',
    '/space-grotesk.woff2',
    '/instrument-serif.woff2',
    '/instrument-serif-italic.woff2',
    '/reload.png',
    '/coroa.svg',
    '/healthz',
  ])
    assert.equal((await get(file)).status, 200);
  for (const file of ['/api/chat', '/server.js', '/monitor-config.json'])
    assert.equal((await get(file)).status, 404);
  assert.equal((await get('/admin')).status, 200);
  assert.equal((await get('/api/admin/state')).status, 503);
  assert.equal((await status()).playersOnline, 4);
  const send = (value, secret = 'fixture') =>
    fetch(root + '/api/heartbeat', {
      method: 'POST',
      headers: { 'x-heartbeat-secret': secret },
      body: JSON.stringify(value),
    });
  assert.equal((await send({}, 'invalid')).status, 401);
  assert.equal((await send({ state: 'bad' })).status, 400);
  assert.equal(
    (
      await send({
        state: 'online',
        playersOnline: 1,
        playerNames: ['Teste'],
        inventory: ['x'],
        chat: 'private',
      })
    ).status,
    200,
  );
  const data = await status();
  assert.equal(data.source, 'heartbeat');
  assert.deepEqual(data.playerNames, ['Teste']);
  assert.equal(data.chat, undefined);
  assert.equal(data.inventory, undefined);
  const names = Array.from({ length: 128 }, (_, i) => 'Player' + i);
  await send({
    state: 'online',
    playerNames: names,
    playersOnline: 128,
    maxPlayers: 128,
    tunnelPingMs: 78,
  });
  assert.deepEqual((await status()).playerNames, names);
  await send({ state: 'offline', playerNames: ['Teste'] });
  assert.deepEqual((await status()).playerNames, []);
});
test('Interações de entrada, cópia, gráfico, guia e falhas de rede', async () => {
  const vm = require('node:vm'),
    fs = require('node:fs');
  const html = fs.readFileSync(__dirname + '/public/index.html', 'utf8');
  const script = fs.readFileSync(__dirname + '/public/site.js', 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target));
  const make = () => ({
    dataset: {},
    children: [],
    classList: { add() {}, remove() {} },
    setAttribute(k, v) {
      this[k] = v;
    },
    toggleAttribute(k, v) {
      this[k] = v;
    },
    replaceChildren() {
      this.children = [];
    },
    append(n) {
      this.children.push(n);
    },
    addEventListener(k, f) {
      this[k] = f;
    },
  });
  const elements = Object.fromEntries(ids.map((i) => [i, make()]));
  for (const i of ['host', 'port'])
    elements[i].textContent = html
      .split('id="' + i + '">')[1]
      .split('<')[0]
      .trim();
  elements.tabs.children = [make(), make()];
  const buttons = ['host', 'port', 'both'].map((copy) => ({ ...make(), dataset: { copy } }));
  let clipboard;
  const doc = {
    ...make(),
    body: make(),
    createElement: make,
    getElementById: (id) => elements[id],
    querySelectorAll: () => buttons,
  };
  const ctx = {
    document: doc,
    setInterval() {},
    setTimeout() {},
    clearTimeout() {},
    performance,
    AbortSignal,
    matchMedia: () => ({ matches: true }),
    navigator: {
      clipboard: {
        writeText: (s) => {
          clipboard = s;
        },
      },
    },
    fetch: async () => {
      throw Error();
    },
  };
  vm.runInNewContext(script, ctx);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(elements.state.textContent, 'Sem confirmação');
  await buttons[2].click();
  assert.equal(clipboard, 'psychic-celebrity.tun.ply.gg:19132');
  elements.play.click();
  assert.equal(elements.fallback.hidden, false);
  elements.fallback.hidden = true;
  elements.save.click();
  assert.equal(elements.fallback.hidden, false);
  elements.tabs.children[1].onclick();
  assert.match(elements.device.textContent, /Windows/);
  for (const n of [125, 175])
    ctx.render({
      state: 'online',
      source: 'heartbeat',
      playersOnline: 1,
      maxPlayers: 30,
      updatedAt: n,
      tunnelPingMs: n,
      playerNames: ['<teste>'],
    });
  assert.equal(elements.avg.textContent, '150 ms');
  assert.equal(elements.min.textContent, '125 ms');
  assert.equal(elements.players.children[0].textContent, '<teste>');
  ctx.render({ state: 'offline', source: 'heartbeat', updatedAt: 200 });
  assert.equal(elements.players.children.length, 0);
  assert.equal(elements.state.textContent, 'Offline');
});
test('O cenário começa animado sem áudio ou botão de pausa', () => {
  const script = require('node:fs').readFileSync(__dirname + '/public/motion.js', 'utf8');
  assert.doesNotMatch(script, /AudioContext|new Audio\(/);
  assert.doesNotMatch(script, /#motion|paused/);
  const html = require('node:fs').readFileSync(__dirname + '/public/index.html', 'utf8');
  assert.doesNotMatch(html, /id="motion"|class="dock"/);
  for (const matches of [false, true]) {
    const frames = [];
    const elapsed = [];
    const handlers = {};
    const node = {
      style: {},
      firstElementChild: { style: {} },
      clientHeight: 800,
      getBoundingClientRect: () => ({ top: 800 }),
      classList: { toggle() {}, add() {} },
      addEventListener(name, fn) {
        handlers[name] = fn;
      },
      setAttribute() {},
      querySelector: () => node,
      querySelectorAll: () => [],
    };
    require('node:vm').runInNewContext(script, {
      window: { scrollY: 0 },
      document: { ...node, documentElement: node },
      addEventListener() {},
      matchMedia: () => ({ matches, addEventListener() {} }),
      makeWildlife: () => ({ draw: (time) => elapsed.push(time) }),
      performance: { now: () => 120 },
      requestAnimationFrame: (fn) => frames.push(fn),
      cancelAnimationFrame() {},
    });
    frames.shift()(60);
    frames.shift()(120);
    assert.ok(elapsed[1] > elapsed[0]);
    frames.shift()(180);
    assert.ok(elapsed[2] > elapsed[1]);
    assert.equal(frames.length, 1);
  }
});

test('A rolagem mantem a logo e o conteudo visiveis e preserva os efeitos da logo', () => {
  const css = require('node:fs').readFileSync(__dirname + '/public/site.css', 'utf8');
  const script = require('node:fs').readFileSync(__dirname + '/public/motion.js', 'utf8');
  assert.doesNotMatch(css, /animation-timeline|scroll-reveal|story-piece|--leaving/);
  assert.doesNotMatch(script, /moveLogo|revealContent|--arrive|--reveal/);
  assert.match(css, /\.crest-face\s*\{[^}]*hovering/s);
  assert.match(css, /@keyframes trace-loop/);
});

test('As áreas do painel são únicas e somente a lista de jogadores começa visível', () => {
  const html = require('node:fs').readFileSync(__dirname + '/public/admin.html', 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  const panels = [...html.matchAll(/data-view="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(panels, ['rosterView', 'chatPanel', 'history', 'protectionPanel']);
  for (const panel of panels) {
    const tag = html.match(new RegExp('<[^>]+id="' + panel + '"[^>]*>'))[0];
    assert.equal(tag.includes('hidden'), panel !== 'rosterView');
  }
});

test('O catálogo inteiro possui sprites, incluindo as sete lanças', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const { catalog, icons } = vm.runInNewContext(
    fs.readFileSync(__dirname + '/public/item-icons.js', 'utf8') +
      ';({catalog: ITEM_CATALOG, icons: ITEM_ICONS})',
  );
  const css = fs.readFileSync(__dirname + '/public/item-icons.css', 'utf8');
  const sprites = new Set([...css.matchAll(/\.icon-([a-z0-9_]+)\{/g)].map(match => match[1]));
  assert.equal(catalog.filter(id => id.endsWith('_spear')).length, 7);
  assert.deepEqual(Array.from(catalog).filter(id => !sprites.has(icons[id])), []);
});
