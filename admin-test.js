const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const { createAdminService } = require("./admin-service");

test("Painel de validação isola sessão, credencial, jogadores e comandos da produção", async (t) => {
  const salt = crypto.randomBytes(16),
    password = "Senha-de-teste-123";
  const env = {
    MOD_ADMIN_USERNAME: "admin",
    MOD_ADMIN_PASSWORD_HASH:
      salt.toString("hex") +
      ":" +
      crypto.scryptSync(password, salt, 64).toString("hex"),
    MOD_PUBLIC_ORIGIN: "https://reloadmine.example",
    MOD_AGENT_TOKEN: "p".repeat(43),
  };
  const production = createAdminService(env);
  const validation = createAdminService({
    ...env,
    MOD_AGENT_TOKEN: "t".repeat(43),
    MOD_NATIVE_AGENT: "true",
    MOD_API_PREFIX: "/api/admin-test/",
    MOD_AGENT_PATH: "/api/mod-agent/test/sync",
    MOD_COOKIE_NAME: "__Host-rmAdminTest",
  });
  const server = http.createServer(async (req, res) => {
    if (await production.handle(req, res, req.url)) return;
    if (await validation.handle(req, res, req.url)) return;
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (route, data, headers = {}) =>
    fetch(base + route, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: env.MOD_PUBLIC_ORIGIN,
        ...headers,
      },
      body: JSON.stringify(data),
    });
  const login = await post("/api/admin-test/login", {
    username: "admin",
    password,
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  assert.match(cookie, /^__Host-rmAdminTest=/);
  assert.equal(
    (await fetch(base + "/api/admin/state", { headers: { Cookie: cookie } }))
      .status,
    401,
  );
  const data = {
    live: true,
    mode: "lab",
    capabilities: ["repair"],
    security: {
      ready: true,
      revision: "security-test:0",
      claims: [],
      settings: {
        enabled: true,
        explosions: true,
        preventFireSpread: true,
        inventoryAlerts: true,
      },
    },
    catalog: ["minecraft:bow"],
    catalogReady: true,
    itemOptions: { "minecraft:bow": { maxAmount: 1, enchantments: [] } },
    players: [
      {
        id: "1",
        name: "Somente teste",
        online: true,
        items: [
          {
            slot: 7,
            id: "bow",
            signature: "a".repeat(16),
            durability: { remaining: 100, max: 384 },
          },
        ],
      },
    ],
    entries: [],
    entriesRevision: "test:1",
    results: [],
  };
  assert.equal(
    (
      await post("/api/mod-agent/test/sync", data, {
        Authorization: "Bearer " + env.MOD_AGENT_TOKEN,
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await post("/api/mod-agent/sync", data, {
        Authorization: "Bearer " + "t".repeat(43),
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await post("/api/mod-agent/test/sync", data, {
        Authorization: "Bearer " + "t".repeat(43),
      })
    ).status,
    200,
  );
  const state = await (
    await fetch(base + "/api/admin-test/state", { headers: { Cookie: cookie } })
  ).json();
  assert.equal(state.players[0].name, "Somente teste");
  assert.equal(state.mode, "lab");
  const compact = await (
    await fetch(base + "/api/admin-test/state", {
      headers: { Cookie: cookie, "X-RM-Catalog-Version": state.catalogVersion },
    })
  ).json();
  assert.equal(compact.catalog, undefined);
  assert.equal(compact.players[0].name, "Somente teste");
  const partial = { ...data };
  delete partial.catalog;
  delete partial.itemOptions;
  delete partial.entries;
  const partialReply = await post("/api/mod-agent/test/sync", partial, {
    Authorization: "Bearer " + "t".repeat(43),
  });
  assert.equal(partialReply.status, 200);
  assert.equal((await partialReply.json()).needCatalog, false);
  const action = await post(
    "/api/admin-test/action",
    { id: "*", action: "broadcast", payload: { message: "Apenas teste" } },
    { Cookie: cookie },
  );
  assert.equal(action.status, 202);
  const result = await (
    await post("/api/mod-agent/test/sync", data, {
      Authorization: "Bearer " + "t".repeat(43),
    })
  ).json();
  assert.equal(result.commands.length, 1);
  assert.equal(result.commands[0].payload.message, "Apenas teste");
  data.results = [{ id: result.commands[0].id, ok: true }];
  await post("/api/mod-agent/test/sync", data, {
    Authorization: "Bearer " + "t".repeat(43),
  });
  const claimPayload = {
    revision: "security-test:0",
    name: "Casa",
    dimension: "overworld",
    minX: -10,
    maxX: 10,
    minZ: -10,
    maxZ: 10,
    ownerId: "1",
    members: [],
  };
  assert.equal(
    (
      await post(
        "/api/admin-test/action",
        {
          id: "*",
          action: "claimCreate",
          payload: { ...claimPayload, maxX: 1000 },
        },
        { Cookie: cookie },
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await post(
        "/api/admin-test/action",
        {
          id: "*",
          action: "claimCreate",
          payload: { ...claimPayload, revision: "stale" },
        },
        { Cookie: cookie },
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await post(
        "/api/admin-test/action",
        { id: "*", action: "claimCreate", payload: claimPayload },
        { Cookie: cookie },
      )
    ).status,
    202,
  );
  const claimSync = await (
    await post("/api/mod-agent/test/sync", data, {
      Authorization: "Bearer " + "t".repeat(43),
    })
  ).json();
  const claimCommand = claimSync.commands.find(
    (c) => c.action === "claimCreate",
  );
  assert.equal(claimCommand.playerId, "*");
  assert.match(claimCommand.payload.newId, /^[a-f0-9]{24}$/);
  assert.equal(
    (
      await post(
        "/api/admin-test/action",
        {
          id: "1",
          action: "repair",
          payload: { slot: 7, signature: "b".repeat(16) },
        },
        { Cookie: cookie },
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await post(
        "/api/admin-test/action",
        {
          id: "1",
          action: "repair",
          payload: { slot: 7, signature: "a".repeat(16) },
        },
        { Cookie: cookie },
      )
    ).status,
    202,
  );
  const empty = {
    ...data,
    players: [],
    entriesHash: crypto.createHash("sha256").update("[]").digest("hex"),
  };
  const productionResult = await (
    await post("/api/mod-agent/sync", empty, {
      Authorization: "Bearer " + env.MOD_AGENT_TOKEN,
    })
  ).json();
  assert.deepEqual(productionResult.commands, []);
  const sync = async (body) =>
    (
      await post("/api/mod-agent/test/sync", body, {
        Authorization: "Bearer " + "t".repeat(43),
      })
    ).json();
  const outstanding = await sync(data);
  const upgraded = structuredClone(data);
  upgraded.capabilities.push("upgrade");
  upgraded.players[0].items[0].id = "diamond_sword";
  upgraded.cleanup = { revision: "cycle1", phase: "waiting" };
  upgraded.results = [claimCommand, ...outstanding.commands].map(({ id }) => ({
    id,
    ok: true,
  }));
  await sync(upgraded);
  async function send(id, action, payload) {
    const response = await post(
      "/api/admin-test/action",
      { id, action, payload },
      { Cookie: cookie },
    );
    return response.status;
  }
  assert.equal(await send("*", "cleanupNow", { revision: "stale" }), 409);
  assert.equal(
    await send("*", "cleanupConfig", {
      revision: "cycle1",
      enabled: true,
      minutes: 0,
    }),
    400,
  );
  assert.equal(await send("*", "cleanupNow", { revision: "cycle1" }), 202);
  assert.equal(
    await send("1", "upgrade", { slot: 7, signature: "c".repeat(16) }),
    409,
  );
  assert.equal(
    await send("1", "upgrade", { slot: 7, signature: "a".repeat(16) }),
    202,
  );
  const batch = await sync(upgraded);
  assert.deepEqual(
    batch.commands.map((c) => c.action),
    ["cleanupNow", "upgrade"],
  );
  assert.equal(batch.commands[1].payload.slot, 7);
  upgraded.capabilities.push("nativeEnchantments");
  upgraded.results = batch.commands.map(({ id }) => ({ id, ok: true }));
  await sync(upgraded);
  const request = {
    slot: 7,
    signature: "a".repeat(16),
    enchantments: [
      { id: "lunge", level: 32767 },
      { id: "sharpness", level: 10 },
    ],
    advanced: true,
  };
  assert.equal(
    await send("1", "enchant", {
      ...request,
      enchantments: [{ id: "lunge", level: 32768 }],
    }),
    400,
  );
  assert.equal(await send("1", "enchant", request), 202);
  const advancedBatch = await sync(upgraded);
  assert.deepEqual(advancedBatch.commands[0].payload, request);
});

test("Login, sessão exclusiva, origem, sincronização privada e confirmação de ação", async (t) => {
  const password = "Senha-de-teste-123",
    salt = crypto.randomBytes(16);
  const env = {
    MOD_ADMIN_USERNAME: "admin",
    MOD_ADMIN_PASSWORD_HASH:
      salt.toString("hex") +
      ":" +
      crypto.scryptSync(password, salt, 64).toString("hex"),
    MOD_AGENT_TOKEN: "x".repeat(43),
    MOD_PUBLIC_ORIGIN: "https://reloadmine.example",
  };
  const api = createAdminService(env);
  const server = http.createServer((req, res) => api.handle(req, res, req.url));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (route, body, headers = {}) =>
    fetch(base + route, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  assert.equal((await fetch(base + "/api/admin/state")).status, 401);
  assert.equal(
    (await post("/api/admin/login", { username: "admin", password })).status,
    403,
  );
  assert.equal(
    (
      await post(
        "/api/admin/login",
        { username: "admin", password: "errada" },
        { Origin: env.MOD_PUBLIC_ORIGIN },
      )
    ).status,
    401,
  );
  const login = await post(
    "/api/admin/login",
    { username: "admin", password },
    { Origin: env.MOD_PUBLIC_ORIGIN },
  );
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie");
  assert.match(cookie, /Secure; HttpOnly; SameSite=Strict/);
  const auth = { Cookie: cookie.split(";")[0], Origin: env.MOD_PUBLIC_ORIGIN };
  const events = [
    {
      type: "chat",
      name: "Teste",
      text: "mensagem privada do painel",
      at: Date.now(),
    },
  ];
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(events))
    .digest("hex");
  const snapshot = {
    catalog: ["minecraft:diamond", "minecraft:bow", "reload:test_item"],
    itemOptions: {
      "minecraft:bow": {
        id: "minecraft:bow",
        maxAmount: 1,
        enchantments: ["power"],
      },
    },
    enchantmentTypes: [{ id: "power", maxLevel: 5 }],
    catalogReady: true,
    mode: "production",
    live: true,
    players: [
      {
        id: "-123",
        name: "Teste",
        online: true,
        role: "member",
        xp: 42,
        level: 4,
        xpProgress: { earned: 2, needed: 15 },
        lastJoinAt: 1000,
        lastLeaveAt: 2000,
        previousInventory: { at: 500, items: [] },
        items: [
          { slot: 0, id: "water_bucket", amount: 1, signature: "a".repeat(16) },
        ],
      },
    ],
    entriesHash: hash,
    entries: events,
    results: [],
  };
  assert.equal((await post("/api/mod-agent/sync", snapshot)).status, 401);
  const agentHeaders = { Authorization: "Bearer " + env.MOD_AGENT_TOKEN };
  assert.equal(
    (await post("/api/mod-agent/sync", snapshot, agentHeaders)).status,
    200,
  );
  assert.equal((await fetch(base + "/api/admin/state")).status, 401);
  const state = await (
    await fetch(base + "/api/admin/state", { headers: auth })
  ).json();
  assert.equal(state.entries[0].text, events[0].text);
  assert.deepEqual(state.players[0].previousInventory, { at: 500, items: [] });
  assert.equal(state.players[0].lastJoinAt, 1000);
  assert.equal(state.players[0].lastLeaveAt, 2000);
  assert.deepEqual(state.catalog, snapshot.catalog);
  assert.deepEqual(state.itemOptions, snapshot.itemOptions);
  assert.deepEqual(state.enchantmentTypes, snapshot.enchantmentTypes);
  assert.equal(state.players[0].xp, 42);
  assert.deepEqual(state.players[0].xpProgress, { earned: 2, needed: 15 });
  assert.equal(
    (
      await post(
        "/api/admin/action",
        { id: "-123", action: "block" },
        { ...auth, Origin: "https://evil.example" },
      )
    ).status,
    403,
  );
  assert.equal(
    (await post("/api/admin/action", { id: "-123", action: "stop" }, auth))
      .status,
    400,
  );
  const request = await post(
    "/api/admin/action",
    { id: "-123", action: "promote" },
    auth,
  );
  assert.equal(request.status, 202);
  const { id } = await request.json();
  const sync = await (
    await post("/api/mod-agent/sync", snapshot, agentHeaders)
  ).json();
  assert.deepEqual(
    sync.commands.map((x) => [x.id, x.playerId, x.action]),
    [[id, "-123", "promote"]],
  );
  const second = await (
    await post("/api/mod-agent/sync", snapshot, agentHeaders)
  ).json();
  assert.equal(second.commands.length, 0);
  await post(
    "/api/mod-agent/sync",
    { ...snapshot, results: [{ id, ok: true }] },
    agentHeaders,
  );
  const result = await (
    await fetch(base + "/api/admin/result/" + id, { headers: auth })
  ).json();
  assert.equal(result.status, "done");
  assert.equal(result.ok, true);
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "remove",
          payload: { slot: 0, quantity: 2, signature: "a".repeat(16) },
        },
        auth,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "remove",
          payload: { slot: 0, quantity: 1, signature: "b".repeat(16) },
        },
        auth,
      )
    ).status,
    409,
  );
  const removal = await post(
    "/api/admin/action",
    {
      id: "-123",
      action: "remove",
      payload: { slot: 0, quantity: 1, signature: "a".repeat(16) },
    },
    auth,
  );
  assert.equal(removal.status, 202);
  const chat = await post(
    "/api/admin/action",
    { id: "*", action: "broadcast", payload: { message: "Olá!" } },
    auth,
  );
  assert.equal(chat.status, 202);
  const commands = (
    await (await post("/api/mod-agent/sync", snapshot, agentHeaders)).json()
  ).commands;
  assert.deepEqual(
    commands.map((c) => [c.action, c.payload]),
    [
      ["remove", { slot: 0, quantity: 1, signature: "a".repeat(16) }],
      ["broadcast", { message: "Olá!" }],
    ],
  );
  await post(
    "/api/mod-agent/sync",
    { ...snapshot, results: commands.map((c) => ({ id: c.id, ok: true })) },
    agentHeaders,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "give",
          payload: { itemId: "minecraft:diamond\nstop", quantity: 1 },
        },
        auth,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        { id: "-123", action: "setSkin", payload: { png: "bm90IGEgcG5n" } },
        auth,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "give",
          payload: {
            itemId: "minecraft:bow",
            quantity: 1,
            enchantments: [
              { id: "power", level: 5 },
              { id: "unbreaking", level: 3 },
            ],
          },
        },
        auth,
      )
    ).status,
    202,
  );
  const delivery = await (
    await post("/api/mod-agent/sync", snapshot, agentHeaders)
  ).json();
  assert.deepEqual(delivery.commands[0].payload, {
    itemId: "minecraft:bow",
    quantity: 1,
    enchantments: [
      { id: "power", level: 5 },
      { id: "unbreaking", level: 3 },
    ],
  });
  await post(
    "/api/mod-agent/sync",
    {
      ...snapshot,
      results: delivery.commands.map((c) => ({ id: c.id, ok: true })),
    },
    agentHeaders,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "enchant",
          payload: { slot: 0, signature: "b".repeat(16), enchantments: [] },
        },
        auth,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "enchant",
          payload: {
            slot: 0,
            signature: "a".repeat(16),
            enchantments: [{ id: "power", level: 0 }],
          },
        },
        auth,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "enchant",
          payload: { slot: 0, signature: "a".repeat(16), enchantments: [] },
        },
        auth,
      )
    ).status,
    202,
  );
  const editing = await (
    await post("/api/mod-agent/sync", snapshot, agentHeaders)
  ).json();
  assert.deepEqual(editing.commands[0].payload, {
    slot: 0,
    signature: "a".repeat(16),
    enchantments: [],
  });
  await post(
    "/api/mod-agent/sync",
    {
      ...snapshot,
      results: editing.commands.map((c) => ({ id: c.id, ok: true })),
    },
    agentHeaders,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "xp",
          payload: {
            mode: "points",
            value: 100,
            expectedXp: 40,
            expectedLevel: 4,
          },
        },
        auth,
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "xp",
          payload: {
            mode: "points",
            value: -1,
            expectedXp: 42,
            expectedLevel: 4,
          },
        },
        auth,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await post(
        "/api/admin/action",
        {
          id: "-123",
          action: "xp",
          payload: {
            mode: "levels",
            value: 30,
            expectedXp: 42,
            expectedLevel: 4,
          },
        },
        auth,
      )
    ).status,
    202,
  );
  const xpCommand = await (
    await post("/api/mod-agent/sync", snapshot, agentHeaders)
  ).json();
  assert.deepEqual(xpCommand.commands[0].payload, {
    mode: "levels",
    value: 30,
    expectedXp: 42,
    expectedLevel: 4,
  });
  assert.equal((await post("/api/admin/logout", {}, auth)).status, 200);
  assert.equal(
    (await fetch(base + "/api/admin/state", { headers: auth })).status,
    401,
  );
});
