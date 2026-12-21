const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createAdminService } = require("./admin-service");
const adminService = createAdminService();
const testAdminService = createAdminService({
  ...process.env,
  MOD_AGENT_TOKEN: process.env.MOD_TEST_AGENT_TOKEN || "",
  MOD_API_PREFIX: "/api/admin-test/",
  MOD_AGENT_PATH: "/api/mod-agent/test/sync",
  MOD_COOKIE_NAME: "__Host-rmAdminTest",
  MOD_NATIVE_AGENT: "true",
});
const altareAdminService = createAdminService({
  ...process.env,
  MOD_AGENT_TOKEN: process.env.MOD_ALTARE_AGENT_TOKEN || "",
  MOD_API_PREFIX: "/api/admin-altare/",
  MOD_AGENT_PATH: "/api/mod-agent/altare/sync",
  MOD_COOKIE_NAME: "__Host-rmAdminAltare",
  MOD_NATIVE_AGENT: "true",
});

const host = process.env.MC_HOST || "psychic-celebrity.tun.ply.gg";
const port = Number(process.env.MC_PORT || 19132);
const secret = process.env.HEARTBEAT_SECRET;
const max = Number(process.env.MAX_PLAYERS) || 30;
const invite = process.env.WHATSAPP_INVITE || "";
const whatsapp = /^https:\/\/chat\.whatsapp\.com\/[a-z0-9_-]{8,64}$/i.test(invite)
  ? '<a href="' + invite + '" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>'
  : "";
if (
  !/^[a-z0-9.-]+$/i.test(host) ||
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535
)
  throw Error("Endereço Bedrock inválido");
const assets = new Map();
for (const [url, type] of Object.entries({
  "/": "text/html; charset=utf-8",
  "/reload.png": "image/png",
  "/coroa.svg": "image/svg+xml",
  "/reload-64.png": "image/png",
  "/reload-180.png": "image/png",
  "/reload-1254.webp": "image/webp",
  "/reload-800.webp": "image/webp",
  "/barlow.woff2": "font/woff2",
  "/dm-sans.woff2": "font/woff2",
  "/space-grotesk.woff2": "font/woff2",
  "/instrument-serif.woff2": "font/woff2",
  "/instrument-serif-italic.woff2": "font/woff2",
  "/site.css": "text/css; charset=utf-8",
  "/site.js": "text/javascript; charset=utf-8",
  "/admin": "text/html; charset=utf-8",
  "/admin-test": "text/html; charset=utf-8",
  "/admin-altare": "text/html; charset=utf-8",
  "/admin.css": "text/css; charset=utf-8",
  "/admin.js": "text/javascript; charset=utf-8",
  "/admin-player.js": "text/javascript; charset=utf-8",
  "/item-icons.js": "text/javascript; charset=utf-8",
  "/item-icons.css": "text/css; charset=utf-8",
  "/item-atlas.png": "image/png",
  "/default-skin.png": "image/png",
  "/world-icon.jpg": "image/jpeg",
  "/vale.webp": "image/webp",
  "/coast.webp": "image/webp",
  "/mobile.webp": "image/webp",
  "/reef.webp": "image/webp",
  "/mine.webp": "image/webp",
  "/crest.webp": "image/webp",
  "/wildlife.js": "text/javascript; charset=utf-8",
  "/bloco.svg": "image/svg+xml",
  "/russo.woff2": "font/woff2",
  "/motion.js": "text/javascript; charset=utf-8",
})) {
  const file = path.join(
    __dirname,
    "public",
    url === "/"
      ? "index.html"
      : ["/admin", "/admin-test", "/admin-altare"].includes(url)
        ? "admin.html"
        : url,
  );
  let data = fs.readFileSync(file);
  if (url === "/")
    data = Buffer.from(
      data
        .toString()
        .replaceAll("psychic-celebrity.tun.ply.gg", host)
        .replaceAll("19132", String(port))
        .replace('id="cap">/ 30', 'id="cap">/ ' + max)
        .replace("<!--whatsapp-->", whatsapp),
    );
  assets.set(url, {
    data,
    type,
    etag: '"' + crypto.createHash("sha256").update(data).digest("hex") + '"',
  });
}
let signal, lastProbe, pending;
async function probe() {
  const start = Date.now();
  const status = {
    source: "probe",
    state: "unknown",
    playerNames: [],
    playersOnline: null,
    maxPlayers: max,
    uptimeSeconds: null,
    tunnelPingMs: null,
  };
  try {
    const r = await fetch("http://" + host + ":" + port + "/v1/join", {
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) throw Error();
    const info = await r.json();
    if (
      !Number.isInteger(info.players) ||
      info.players < 0 ||
      !Number.isInteger(info.maxPlayers) ||
      info.maxPlayers < 1 ||
      !Number.isInteger(info.protocol)
    )
      throw Error();
    Object.assign(status, {
      state: "online",
      playersOnline: info.players,
      maxPlayers: info.maxPlayers,
      tunnelPingMs: Date.now() - start,
      version: String(info.version || "").slice(0, 20),
    });
  } catch {
    /* A failed network check cannot prove that the game is offline. */
  }
  return (lastProbe = { ...status, updatedAt: Date.now() });
}
async function getLiveStatus() {
  if (!signal || Date.now() - signal.updatedAt >= 40000) {
    if (lastProbe && Date.now() - lastProbe.updatedAt < 5000) return lastProbe;
    if (!pending)
      pending = probe().finally(() => {
        pending = null;
      });
    await pending;
    if (!signal || Date.now() - signal.updatedAt >= 40000) return lastProbe;
  }
  return {
    ...signal,
    uptimeSeconds:
      signal.state === "online"
        ? signal.uptimeSeconds +
          Math.floor((Date.now() - signal.updatedAt) / 1000)
        : 0,
  };
}
function json(res, code, data) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}
const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  const pathname = req.url.split("?")[0];
  const url = pathname === "/favicon.ico" ? "/reload-64.png" : pathname;
  try {
    if (await adminService.handle(req, res, url)) return;
    if (await testAdminService.handle(req, res, url)) return;
    if (await altareAdminService.handle(req, res, url)) return;
    if (["GET", "HEAD"].includes(req.method)) {
      if (url === "/healthz") return json(res, 200, { ok: true });
      if (url === "/api/status") return json(res, 200, await getLiveStatus());
      const file = assets.get(url);
      if (file) {
        res.setHeader(
          "Cache-Control",
          /\.(png|webp|jpg|woff2)$/.test(url)
            ? "public, max-age=86400"
            : "no-cache",
        );
        res.setHeader("ETag", file.etag);
        if (req.headers["if-none-match"] === file.etag) {
          res.writeHead(304);
          return res.end();
        }
        res.writeHead(200, {
          "Content-Type": file.type,
          "Content-Length": file.data.length,
        });
        return res.end(file.data);
      }
    }
    if (req.method === "POST" && url === "/api/heartbeat") {
      if (!secret || req.headers["x-heartbeat-secret"] !== secret)
        return json(res, 401, { error: "Unauthorized" });
      let size = 0;
      const parts = [];
      for await (const chunk of req) {
        if ((size += chunk.length) > 8192)
          return json(res, 413, { error: "Body too large" });
        parts.push(chunk);
      }
      const b = JSON.parse(Buffer.concat(parts).toString());
      if (!["online", "starting", "offline"].includes(b?.state))
        return json(res, 400, { error: "Invalid state" });
      const online = b.state === "online";
      signal = {
        source: "heartbeat",
        updatedAt: Date.now(),
        state: b.state,
        uptimeSeconds:
          Number.isSafeInteger(b.uptimeSeconds) && b.uptimeSeconds >= 0
            ? b.uptimeSeconds
            : 0,
        playersOnline:
          online && Number.isInteger(b.playersOnline)
            ? Math.max(0, b.playersOnline)
            : 0,
        playerNames:
          online && Array.isArray(b.playerNames)
            ? b.playerNames
                .filter((n) => typeof n === "string")
                .slice(0, 128)
                .map((n) => n.slice(0, 32))
            : [],
        maxPlayers:
          Number.isInteger(b.maxPlayers) && b.maxPlayers > 0
            ? b.maxPlayers
            : max,
        tunnelPingMs:
          online && Number.isFinite(b.tunnelPingMs) ? b.tunnelPingMs : null,
      };
      return json(res, 200, { ok: true });
    }
    json(res, 404, { error: "Not found" });
  } catch {
    if (!res.headersSent) json(res, 400, { error: "Bad request" });
  }
});
if (require.main === module)
  server.listen(
    Number(process.env.PORT) || 3000,
    process.env.RENDER ? "0.0.0.0" : "127.0.0.1",
    () => console.log("ReloadMine • porta " + server.address().port),
  );
module.exports = server;
