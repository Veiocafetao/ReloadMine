const crypto = require("node:crypto");
const { promisify } = require("node:util");
const scrypt = promisify(crypto.scrypt);
const allowed = new Set([
  "kick",
  "block",
  "unblock",
  "mute",
  "unmute",
  "promote",
  "demote",
  "remove",
  "enchant",
  "repair",
  "upgrade",
  "cleanupConfig",
  "cleanupNow",
  "xp",
  "give",
  "setSkin",
  "broadcast",
  "privateMessage",
  "claimCreate",
  "claimUpdate",
  "claimDelete",
  "securityConfig",
]);
const timeoutMs = 25000;
const validId = (id) =>
  typeof id === "string" &&
  id.length > 0 &&
  id.length <= 100 &&
  !/[\x00-\x1f\x7f]/.test(id);
const digest = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
function validEnchantments(entries, native = false) {
  return (
    Array.isArray(entries) &&
    entries.length <= (native ? 42 : 20) &&
    entries.every(
      (e) =>
        e &&
        typeof e.id === "string" &&
        /^(?:minecraft:)?[a-z0-9_]{1,80}$/.test(e.id) &&
        Number.isInteger(e.level) &&
        e.level >= 1 &&
        e.level <= (native ? 32767 : 255),
    ) &&
    new Set(entries.map((e) => e.id.replace(/^minecraft:/, ""))).size ===
      entries.length
  );
}

function same(a, b) {
  const first = Buffer.from(String(a || "")),
    second = Buffer.from(String(b || ""));
  return (
    first.length === second.length && crypto.timingSafeEqual(first, second)
  );
}
async function read(req, limit) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw Error("Limite excedido");
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString());
}
function reply(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}
function createAdminService(env = process.env) {
  const username = env.MOD_ADMIN_USERNAME || "admin";
  const passwordHash = env.MOD_ADMIN_PASSWORD_HASH || "";
  const agentToken = env.MOD_AGENT_TOKEN || "";
  const origin = env.MOD_PUBLIC_ORIGIN || "https://reloadmine.onrender.com";
  const apiPrefix = env.MOD_API_PREFIX || "/api/admin/";
  const agentPath = env.MOD_AGENT_PATH || "/api/mod-agent/sync";
  const cookieName = env.MOD_COOKIE_NAME || "__Host-rmAdmin";
  const nativeAgent = env.MOD_NATIVE_AGENT === "true";
  const configured =
    /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(passwordHash) &&
    agentToken.length >= 32;
  const sessions = new Map(),
    attempts = new Map(),
    pending = new Map();
  let lastSync = 0,
    latest = { live: false, players: [], entries: [], mode: "production" },
    entriesHash = "";
  let catalogVersion = "",
    nativeEntriesRevision = "";
  let global = { count: 0, until: 0 };
  const token = (req) =>
    String(req.headers.cookie || "").match(
      new RegExp("(?:^|;\\s*)" + cookieName + "=([a-f0-9]{64})(?:;|$)"),
    )?.[1];
  const cookie = (value) =>
    cookieName + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Strict";
  function expire(now) {
    for (const [key, session] of sessions)
      if (session.expires <= now) sessions.delete(key);
    for (const [key, attempt] of attempts)
      if (attempt.until <= now) attempts.delete(key);
    for (const [key, action] of pending) {
      if (action.expires + 300000 <= now) pending.delete(key);
      else if (action.expires <= now && !action.result)
        action.result = {
          ok: false,
          error: action.delivered
            ? "O servidor não confirmou a ação no prazo. Consulte o histórico antes de repetir."
            : "A ação expirou antes de chegar ao servidor.",
        };
    }
  }
  function state() {
    const connected = Date.now() - lastSync < 20000 && latest.live;
    return {
      ...latest,
      live: !!connected,
      updatedAt: lastSync || null,
      players: latest.players.map((p) => ({
        ...p,
        online: !!connected && p.online,
      })),
    };
  }
  function session(req) {
    return sessions.get(token(req));
  }
  function originAllowed(req) {
    return req.headers.origin === origin;
  }
  function checkToken(req) {
    return (
      configured && same(req.headers.authorization, "Bearer " + agentToken)
    );
  }
  async function login(req, res) {
    if (!originAllowed(req))
      return reply(res, 403, { error: "Origem inválida" });
    const now = Date.now();
    const ip = String(
      req.headers["x-forwarded-for"] || req.socket.remoteAddress || "",
    )
      .split(",")[0]
      .trim();
    const entry = attempts.get(ip) || { count: 0, until: now + 900000 };
    if (global.until < now) global = { count: 0, until: now + 900000 };
    if (global.count >= 40 || entry.count >= 6)
      return reply(res, 429, {
        error: "Muitas tentativas. Aguarde alguns minutos.",
      });
    entry.count++;
    global.count++;
    attempts.set(ip, entry);
    let data;
    try {
      data = await read(req, 1024);
    } catch {
      return reply(res, 400, { error: "Dados inválidos" });
    }
    if (
      typeof data.password !== "string" ||
      data.password.length > 128 ||
      data.password.length < 1
    )
      return reply(res, 401, { error: "Credenciais inválidas" });
    const [salt, hash] = passwordHash.split(":");
    const calculated = await scrypt(
      data.password,
      Buffer.from(salt, "hex"),
      64,
    );
    if (
      !same(calculated.toString("hex"), hash) ||
      !same(data.username, username)
    )
      return reply(res, 401, { error: "Credenciais inválidas" });
    attempts.delete(ip);
    const oldToken = token(req);
    if (oldToken) sessions.delete(oldToken);
    const id = crypto.randomBytes(32).toString("hex");
    sessions.set(id, { username, expires: now + 8 * 3600000 });
    res.setHeader("Set-Cookie", cookie(id) + "; Max-Age=28800");
    reply(res, 200, { ok: true, username });
  }
  async function sync(req, res) {
    if (!checkToken(req))
      return reply(res, 401, { error: "Autenticação necessária" });
    let data;
    try {
      data = await read(req, 3 * 1024 * 1024);
    } catch {
      return reply(res, 400, { error: "Dados inválidos" });
    }
    if (nativeAgent && Array.isArray(data.entries))
      data.entriesHash = digest(JSON.stringify(data.entries));
    else if (nativeAgent) data.entriesHash = entriesHash || digest("[]");
    if (
      typeof data.live !== "boolean" ||
      !Array.isArray(data.players) ||
      data.players.length > 500 ||
      !/^[a-f0-9]{64}$/.test(data.entriesHash || "")
    )
      return reply(res, 400, { error: "Estado inválido" });
    const players = data.players
      .filter(
        (player) =>
          player && validId(player.id) && typeof player.name === "string",
      )
      .map((player) => {
        const {
          id,
          name,
          online,
          blocked,
          muted,
          mutedConfirmed,
          role,
          gamemode,
          hp,
          level,
          xp,
          xpProgress,
          dim,
          xyz,
          items,
          seen,
          at,
          pending,
          skin,
          lastJoinAt,
          lastLeaveAt,
          inventoryAt,
          previousInventory,
        } = player;
        return {
          id,
          name,
          online: !!online,
          blocked: !!blocked,
          muted: !!muted,
          mutedConfirmed: !!mutedConfirmed,
          role,
          gamemode,
          hp,
          level,
          xp,
          xpProgress,
          dim,
          xyz,
          items,
          seen,
          at,
          pending: !!pending,
          skin,
          lastJoinAt,
          lastLeaveAt,
          inventoryAt,
          previousInventory,
        };
      });
    let entries = latest.entries;
    if (
      Array.isArray(data.entries) &&
      data.entries.length <= 2000 &&
      digest(JSON.stringify(data.entries)) === data.entriesHash
    ) {
      entries = data.entries;
      entriesHash = data.entriesHash;
      if (
        nativeAgent &&
        typeof data.entriesRevision === "string" &&
        data.entriesRevision.length <= 80
      )
        nativeEntriesRevision = data.entriesRevision;
    }
    const catalog =
      Array.isArray(data.catalog) && data.catalog.length <= 10000
        ? [
            ...new Set(
              data.catalog.filter(
                (id) =>
                  typeof id === "string" &&
                  id.length <= 160 &&
                  /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id),
              ),
            ),
          ]
        : latest.catalog || [];
    const itemOptions =
      data.itemOptions &&
      typeof data.itemOptions === "object" &&
      !Array.isArray(data.itemOptions)
        ? data.itemOptions
        : latest.itemOptions || {};
    const enchantmentTypes = Array.isArray(data.enchantmentTypes)
      ? data.enchantmentTypes
      : latest.enchantmentTypes || [];
    if (data.catalog || data.itemOptions || !catalogVersion)
      catalogVersion = digest(
        JSON.stringify([catalog, itemOptions, enchantmentTypes]),
      );
    latest = {
      catalog,
      catalogVersion,
      catalogReady: data.catalogReady === true,
      itemOptions,
      enchantmentTypes,
      mode: data.mode === "lab" ? "lab" : "production",
      cleanup: typeof data.cleanup?.revision === "string" ? data.cleanup : null,
      capabilities: Array.isArray(data.capabilities)
        ? data.capabilities.filter(
            (a) => allowed.has(a) || a === "nativeEnchantments",
          )
        : [],
      security:
        data.security &&
        typeof data.security === "object" &&
        Array.isArray(data.security.claims) &&
        data.security.claims.length <= 64
          ? data.security
          : null,
      live: data.live,
      players,
      entries,
    };
    lastSync = Date.now();
    if (Array.isArray(data.results))
      for (const result of data.results.slice(0, 50)) {
        const action = pending.get(result.id);
        if (!action || !action.delivered || action.result) continue;
        action.result = {
          ok: result.ok === true,
          error: String(result.error || "").slice(0, 200),
          warning: String(result.warning || "").slice(0, 200),
        };
      }
    const commands = [];
    if (latest.live)
      for (const [id, action] of pending) {
        if (
          (!action.delivered ||
            (nativeAgent && Date.now() - action.deliveredAt >= 3000)) &&
          !action.result &&
          action.expires > Date.now()
        ) {
          action.delivered = true;
          action.deliveredAt = Date.now();
          commands.push({
            id,
            playerId: action.playerId,
            action: action.action,
            actor: action.actor,
            payload: action.payload,
            expires: action.expires,
            expiresInMs: action.expires - Date.now(),
          });
        }
      }
    return reply(res, 200, {
      commands,
      acceptedEntriesHash: entriesHash,
      acceptedEntriesRevision: nativeEntriesRevision,
      needCatalog: !latest.catalogReady || !latest.catalog.length,
      serverTime: Date.now(),
    });
  }
  async function action(req, res, who) {
    if (!originAllowed(req))
      return reply(res, 403, { error: "Origem inválida" });
    const current = state();
    if (!current.live)
      return reply(res, 409, { error: "Monitor do mundo desconectado" });
    let data;
    try {
      data = await read(req, 100000);
    } catch {
      return reply(res, 400, { error: "Dados inválidos" });
    }
    const p = [
      "broadcast",
      "cleanupConfig",
      "cleanupNow",
      "claimCreate",
      "claimUpdate",
      "claimDelete",
      "securityConfig",
    ].includes(data.action)
      ? data.id === "*"
        ? { id: "*", online: true }
        : null
      : current.players.find((p) => p.id === data.id);
    if (
      !p ||
      !allowed.has(data.action) ||
      ([
        "kick",
        "promote",
        "demote",
        "remove",
        "enchant",
        "repair",
        "upgrade",
        "xp",
        "give",
        "privateMessage",
      ].includes(data.action) &&
        !p.online)
    )
      return reply(res, 400, { error: "Jogador ou ação inválida" });
    let payload;
    if (data.action === "cleanupConfig" || data.action === "cleanupNow") {
      const { revision, enabled, minutes } = data.payload || {};
      if (
        !current.cleanup ||
        current.cleanup.phase !== "waiting" ||
        current.cleanup.revision !== revision
      )
        return reply(res, 409, {
          error: "O ciclo de limpeza mudou. Confira o painel.",
        });
      payload = { revision };
      if (data.action === "cleanupConfig") {
        if (
          typeof enabled !== "boolean" ||
          !Number.isInteger(minutes) ||
          minutes < 1 ||
          minutes > 120
        )
          return reply(res, 400, {
            error: "Informe um intervalo de 1 a 120 minutos.",
          });
        payload = { revision, enabled, minutes };
      }
    }
    if (
      ["claimCreate", "claimUpdate", "claimDelete", "securityConfig"].includes(
        data.action,
      )
    ) {
      if (!current.security?.ready)
        return reply(res, 409, {
          error:
            "O módulo de proteção ainda não está disponível neste servidor.",
        });
      const input = data.payload || {};
      if (
        typeof input.revision !== "string" ||
        input.revision !== current.security.revision
      )
        return reply(res, 409, {
          error: "A proteção mudou. Atualize o painel antes de salvar.",
        });
      payload = { revision: input.revision };
      if (data.action === "securityConfig") {
        const keys = [
          "enabled",
          "explosions",
          "inventoryAlerts",
          "preventFireSpread",
        ];
        if (!keys.every((key) => typeof input.settings?.[key] === "boolean"))
          return reply(res, 400, { error: "Regras inválidas." });
        payload.settings = Object.fromEntries(
          keys.map((key) => [key, input.settings[key]]),
        );
      } else if (data.action === "claimDelete") {
        if (!current.security.claims.some((c) => c.id === input.claimId))
          return reply(res, 400, { error: "Terreno não encontrado." });
        payload.claimId = input.claimId;
      } else {
        const people = [
          ...current.players,
          ...current.security.claims.flatMap((c) => [c.owner, ...c.members]),
        ];
        const bounds = [input.minX, input.maxX, input.minZ, input.maxZ];
        if (
          typeof input.name !== "string" ||
          !input.name.trim() ||
          input.name.length > 48 ||
          /[\x00-\x1f§]/.test(input.name) ||
          !["overworld", "nether", "the_end"].includes(input.dimension) ||
          !bounds.every(
            (n) => Number.isInteger(n) && Math.abs(n) <= 29999984,
          ) ||
          input.minX > input.maxX ||
          input.minZ > input.maxZ ||
          input.maxX - input.minX > 255 ||
          input.maxZ - input.minZ > 255 ||
          !people.some((p) => p.id === input.ownerId) ||
          !Array.isArray(input.members) ||
          input.members.length > 16 ||
          !input.members.every((id) => people.some((p) => p.id === id))
        )
          return reply(res, 400, {
            error:
              "Confira o dono, os moradores e as coordenadas. O limite é 256 × 256 blocos por terreno.",
          });
        if (
          data.action === "claimUpdate" &&
          !current.security.claims.some((c) => c.id === input.claimId)
        )
          return reply(res, 400, { error: "Terreno não encontrado." });
        payload = {
          ...payload,
          name: input.name.trim(),
          dimension: input.dimension,
          minX: input.minX,
          maxX: input.maxX,
          minZ: input.minZ,
          maxZ: input.maxZ,
          ownerId: input.ownerId,
          members: [...new Set(input.members)],
          ...(data.action === "claimCreate"
            ? { newId: crypto.randomBytes(12).toString("hex") }
            : { claimId: input.claimId }),
        };
      }
    }
    if (data.action === "repair" || data.action === "upgrade") {
      const { slot, signature } = data.payload || {};
      const item = p.items?.find((item) => item.slot === slot);
      if (!current.capabilities?.includes(data.action))
        return reply(res, 409, {
          error: "O monitor deste servidor ainda precisa ser atualizado.",
        });
      if (
        data.action === "upgrade" &&
        !/^(?:minecraft:)?diamond_(sword|axe|pickaxe|shovel|hoe|helmet|chestplate|leggings|boots|spear)$/.test(
          item?.id,
        )
      )
        return reply(res, 400, {
          error: "Selecione um equipamento de diamante.",
        });
      if (
        !item?.durability ||
        !/^[a-f0-9]{16}$/.test(signature || "") ||
        signature !== item.signature
      )
        return reply(res, 409, {
          error: "O item mudou ou não tem durabilidade. Selecione-o novamente.",
        });
      payload = { slot, signature };
    }
    if (data.action === "xp") {
      const { mode, value, expectedXp, expectedLevel } = data.payload || {};
      if (
        !["points", "levels"].includes(mode) ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 16777216
      )
        return reply(res, 400, {
          error: "Use um valor inteiro de 0 a 16777216.",
        });
      if (
        !Number.isFinite(expectedXp) ||
        !Number.isFinite(expectedLevel) ||
        p.xp !== expectedXp ||
        p.level !== expectedLevel
      )
        return reply(res, 409, {
          error: "O XP mudou. Atualize os valores antes de salvar.",
        });
      payload = { mode, value, expectedXp, expectedLevel };
    }
    if (data.action === "give") {
      const {
        itemId,
        quantity,
        enchantments = [],
        advanced = false,
      } = data.payload || {};
      if (
        typeof itemId !== "string" ||
        itemId.length > 160 ||
        !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(itemId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 64
      )
        return reply(res, 400, {
          error: "Item ou quantidade inválida (1 a 64).",
        });
      const native = current.capabilities?.includes("nativeEnchantments");
      if (!validEnchantments(enchantments, native) || (advanced && !native))
        return reply(res, 400, { error: "Encantamentos inválidos." });
      payload = {
        itemId,
        quantity,
        ...(native && advanced === true ? { advanced: true } : {}),
        ...(enchantments.length
          ? {
              enchantments: enchantments.map(({ id, level }) => ({
                id,
                level,
              })),
            }
          : {}),
      };
    }
    if (data.action === "setSkin") {
      const png = data.payload?.png;
      if (
        typeof png !== "string" ||
        !/^[A-Za-z0-9+/]+=*$/.test(png) ||
        png.length > 90000
      )
        return reply(res, 400, { error: "Skin PNG inválida." });
      const bytes = Buffer.from(png, "base64");
      if (
        bytes.length < 33 ||
        bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
        ![64, 128].includes(bytes.readUInt32BE(16)) ||
        ![bytes.readUInt32BE(16), bytes.readUInt32BE(16) / 2].includes(
          bytes.readUInt32BE(20),
        )
      )
        return reply(res, 400, {
          error: "Use uma skin PNG 64×64, 64×32, 128×128 ou 128×64.",
        });
      payload = { png };
    }
    if (data.action === "enchant") {
      const {
        slot,
        signature,
        enchantments,
        advanced = false,
      } = data.payload || {};
      const item = p.items?.find((item) => item.slot === slot);
      if (
        !item ||
        !/^[a-f0-9]{16}$/.test(signature || "") ||
        signature !== item.signature
      )
        return reply(res, 409, {
          error: "O inventário mudou. Selecione o item novamente.",
        });
      const native = current.capabilities?.includes("nativeEnchantments");
      if (!validEnchantments(enchantments, native) || (advanced && !native))
        return reply(res, 400, { error: "Encantamentos inválidos." });
      payload = {
        slot,
        signature,
        ...(native && advanced === true ? { advanced: true } : {}),
        enchantments: enchantments.map(({ id, level }) => ({ id, level })),
      };
    }
    if (data.action === "remove") {
      const { slot, quantity, signature } = data.payload || {};
      const item = p.items?.find((item) => item.slot === slot);
      if (
        !item ||
        !/^[a-f0-9]{16}$/.test(signature || "") ||
        signature !== item.signature ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > item.amount
      )
        return reply(res, 409, {
          error: "O inventário mudou. Selecione o item novamente.",
        });
      payload = { slot, quantity, signature };
    }
    if (["broadcast", "privateMessage"].includes(data.action)) {
      const message = data.payload?.message;
      if (
        typeof message !== "string" ||
        !message.trim() ||
        message.length > 200 ||
        /[\x00-\x1f\x7f§\uD800-\uDFFF]/u.test(message) ||
        encodeURIComponent(message).length > 1200
      )
        return reply(res, 400, {
          error: "Mensagem inválida (limite de 200 caracteres).",
        });
      payload = { message: message.trim() };
    }
    if ([...pending.values()].some((a) => a.playerId === p.id && !a.result))
      return reply(res, 409, {
        error: "Já existe uma ação em andamento para este jogador",
      });
    if (pending.size >= 100)
      return reply(res, 429, { error: "Aguarde as ações pendentes" });
    const id = crypto.randomUUID(),
      expires = Date.now() + timeoutMs;
    pending.set(id, {
      playerId: p.id,
      action: data.action,
      actor: who.username,
      payload,
      expires,
      delivered: false,
      result: null,
    });
    return reply(res, 202, { id });
  }
  async function handle(req, res, url) {
    if (!url.startsWith(apiPrefix) && url !== agentPath) return false;
    url =
      url === agentPath
        ? "/api/mod-agent/sync"
        : "/api/admin/" + url.slice(apiPrefix.length);
    res.setHeader("Cache-Control", "no-store");
    const now = Date.now();
    expire(now);
    if (!configured) {
      reply(res, 503, { error: "Painel ainda não configurado" });
      return true;
    }
    if (url === "/api/mod-agent/sync" && req.method === "POST") {
      await sync(req, res);
      return true;
    }
    if (url === "/api/admin/login" && req.method === "POST") {
      await login(req, res);
      return true;
    }
    const who = session(req);
    if (!who) {
      reply(res, 401, { error: "Faça login" });
      return true;
    }
    if (
      url === "/api/admin/logout" &&
      req.method === "POST" &&
      originAllowed(req)
    ) {
      sessions.delete(token(req));
      res.setHeader("Set-Cookie", cookie("") + "; Max-Age=0");
      reply(res, 200, { ok: true });
      return true;
    }
    if (url === "/api/admin/state" && req.method === "GET") {
      const body = { ...state(), username: who.username };
      if (
        body.catalogReady &&
        req.headers["x-rm-catalog-version"] === body.catalogVersion
      ) {
        delete body.catalog;
        delete body.itemOptions;
        delete body.enchantmentTypes;
      }
      reply(res, 200, body);
      return true;
    }
    if (url === "/api/admin/action" && req.method === "POST") {
      await action(req, res, who);
      return true;
    }
    if (url.startsWith("/api/admin/result/") && req.method === "GET") {
      const requestId = url.slice("/api/admin/result/".length);
      const action = pending.get(requestId);
      if (!action)
        reply(res, 404, { error: "Ação expirada; confira o histórico" });
      else if (action.result)
        reply(res, 200, { status: "done", ...action.result });
      else reply(res, 200, { status: "pending" });
      return true;
    }
    reply(res, 404, { error: "Rota inválida" });
    return true;
  }
  return { handle };
}
module.exports = { createAdminService };
