const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test('Altare mantém autenticação, leituras e comandos isolados dos outros dois servidores', async t => {
  const salt = crypto.randomBytes(16).toString('hex');
  const password = crypto.randomBytes(24).toString('hex');
  const tokens = Array.from({ length: 3 }, () => crypto.randomBytes(32).toString('hex'));
  Object.assign(process.env, {
    MOD_ADMIN_USERNAME: 'admin',
    MOD_ADMIN_PASSWORD_HASH: salt + ':' + crypto.scryptSync(password, Buffer.from(salt, 'hex'), 64).toString('hex'),
    MOD_AGENT_TOKEN: tokens[0],
    MOD_TEST_AGENT_TOKEN: tokens[1],
    MOD_ALTARE_AGENT_TOKEN: tokens[2],
    MOD_PUBLIC_ORIGIN: 'https://reloadmine.example',
  });
  const server = require('./server');
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const prefixes = ['admin', 'admin-test', 'admin-altare'];
  const agents = ['sync', 'test/sync', 'altare/sync'];
  const post = (route, body, extra = {}) => fetch(base + route, {
    method: 'POST', headers: { Origin: process.env.MOD_PUBLIC_ORIGIN, 'Content-Type': 'application/json', ...extra },
    body: JSON.stringify(body),
  });
  const cookies = [];
  for (let i = 0; i < 3; i++) {
    const login = await post('/api/' + prefixes[i] + '/login', { username: 'admin', password });
    assert.equal(login.status, 200);
    cookies.push(login.headers.get('set-cookie').split(';')[0]);
    for (let j = 0; j < 3; j++) {
      const synced = await post('/api/mod-agent/' + agents[i], {
        live: true, mode: 'lab', capabilities: ['broadcast'], catalog: [], catalogReady: true,
        players: [{ id: 'fixture', name: prefixes[i], online: true }],
        entries: [], entriesHash: crypto.createHash('sha256').update('[]').digest('hex'), entriesRevision: 'fixture:' + i, results: [],
      }, { Authorization: 'Bearer ' + tokens[j] });
      assert.equal(synced.status, i === j ? 200 : 401);
    }
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const response = await fetch(base + '/api/' + prefixes[i] + '/state', { headers: { Cookie: cookies[j] } });
      assert.equal(response.status, i === j ? 200 : 401);
      if (i === j) assert.equal((await response.json()).players[0].name, prefixes[i]);
    }
  }
  const action = await post('/api/admin-altare/action', {
    id: '*', action: 'broadcast', payload: { message: 'Somente laboratório Altare' },
  }, { Cookie: cookies[2] });
  assert.equal(action.status, 202);
  for (let i = 0; i < 3; i++) {
    const response = await post('/api/mod-agent/' + agents[i], {
      live: true, mode: 'lab', capabilities: ['broadcast'], players: [], entries: [], entriesHash: crypto.createHash('sha256').update('[]').digest('hex'), entriesRevision: 'fixture:' + i, results: [],
    }, { Authorization: 'Bearer ' + tokens[i] });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.commands.length, i === 2 ? 1 : 0);
  }
  const page = await fetch(base + '/admin-altare');
  assert.equal(page.status, 200);
});
