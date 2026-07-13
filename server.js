const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = __dirname;
const dataDir = process.env.TO_DONE_DATA_DIR || path.join(root, "data");
const stateFile = path.join(dataDir, "state.json");
const configFile = path.join(dataDir, "config.json");
const port = Number(process.env.PORT || 4173);
const defaultRegistry = process.env.TO_DONE_REGISTRY || "admin";
const defaultPasscode = process.env.TO_DONE_PASSCODE || "todone";
const supabaseUrl = process.env.SUPABASE_URL || "";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const sessions = new Set();

const defaultState = {
  daily: {},
  archive: {},
  profile: {
    name: "Arthur J. Sterling",
    role: "Senior Archivist"
  }
};

function hashPasscode(passcode, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(passcode, salt, 120_000, 32, "sha256").toString("hex");
  return { salt, hash };
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configFile, "utf8"));
  } catch (_error) {
    const passcode = hashPasscode(defaultPasscode);
    const config = {
      registry: defaultRegistry,
      passcodeSalt: passcode.salt,
      passcodeHash: passcode.hash
    };
    writeConfig(config);
    return config;
  }
}

function writeConfig(config) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
}

async function readConfigAsync() {
  if (hasCloudStore()) {
    try {
      return await readCloudConfig();
    } catch (error) {
      console.warn(`Cloud config read failed, using local config: ${error.message}`);
    }
  }
  return readConfig();
}

async function writeConfigAsync(config) {
  if (hasCloudStore()) {
    try {
      await writeCloudConfig(config);
    } catch (error) {
      console.warn(`Cloud config write failed, saving local config: ${error.message}`);
    }
  }
  writeConfig(config);
}

function verifyPasscode(passcode, config = readConfig()) {
  const next = hashPasscode(passcode, config.passcodeSalt);
  return safeEqual(next.hash, config.passcodeHash);
}

async function changePasscode(nextPasscode) {
  const config = await readConfigAsync();
  const next = hashPasscode(nextPasscode);
  config.passcodeSalt = next.salt;
  config.passcodeHash = next.hash;
  await writeConfigAsync(config);
  sessions.clear();
}

function requestJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const body = options.body ? JSON.stringify(options.body) : "";
    const request = require("https").request({
      hostname: parsed.hostname,
      path: `${parsed.pathname}${parsed.search}`,
      method: options.method || "GET",
      headers: {
        ...(options.headers || {}),
        ...(body ? {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body)
        } : {})
      }
    }, (response) => {
      let payload = "";
      response.on("data", (chunk) => {
        payload += chunk;
      });
      response.on("end", () => {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(`HTTP ${response.statusCode}: ${payload}`));
          return;
        }
        resolve(payload ? JSON.parse(payload) : null);
      });
    });

    request.on("error", reject);
    if (body) request.write(body);
    request.end();
  });
}

function hasCloudStore() {
  return Boolean(supabaseUrl && supabaseServiceRoleKey);
}

function supabaseRestBase() {
  return supabaseUrl
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/, "");
}

async function readCloudState() {
  const base = supabaseRestBase();
  const rows = await requestJson(`${base}/rest/v1/todone_state?id=eq.default&select=state`, {
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`
    }
  });
  return rows && rows[0] && rows[0].state ? rows[0].state : defaultState;
}

async function readCloudConfig() {
  const base = supabaseRestBase();
  const rows = await requestJson(`${base}/rest/v1/todone_state?id=eq.config&select=state`, {
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`
    }
  });

  if (rows && rows[0] && rows[0].state) {
    return rows[0].state;
  }

  const passcode = hashPasscode(defaultPasscode);
  const config = {
    registry: defaultRegistry,
    passcodeSalt: passcode.salt,
    passcodeHash: passcode.hash
  };
  await writeCloudConfig(config);
  return config;
}

async function writeCloudState(state) {
  const base = supabaseRestBase();
  const nextState = normalizeState(state);
  await requestJson(`${base}/rest/v1/todone_state?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      Prefer: "resolution=merge-duplicates"
    },
    body: [{
      id: "default",
      state: nextState,
      updated_at: new Date().toISOString()
    }]
  });
  return nextState;
}

async function writeCloudConfig(config) {
  const base = supabaseRestBase();
  await requestJson(`${base}/rest/v1/todone_state?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: supabaseServiceRoleKey,
      Authorization: `Bearer ${supabaseServiceRoleKey}`,
      Prefer: "resolution=merge-duplicates"
    },
    body: [{
      id: "config",
      state: config,
      updated_at: new Date().toISOString()
    }]
  });
}

function normalizeState(state) {
  return {
    daily: state.daily || {},
    archive: state.archive || {},
    profile: {
      ...defaultState.profile,
      ...(state.profile || {})
    }
  };
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload)
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Body too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function readState() {
  if (hasCloudStore()) {
    try {
      return normalizeState(await readCloudState());
    } catch (error) {
      console.warn(`Cloud read failed, using local JSON: ${error.message}`);
    }
  }

  try {
    return normalizeState(JSON.parse(fs.readFileSync(stateFile, "utf8")));
  } catch (_error) {
    return defaultState;
  }
}

async function writeState(state) {
  const nextState = normalizeState(state);
  if (hasCloudStore()) {
    try {
      return await writeCloudState(nextState);
    } catch (error) {
      console.warn(`Cloud write failed, saving local JSON: ${error.message}`);
    }
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(nextState, null, 2));
  return nextState;
}

function isAuthorized(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return sessions.has(token);
}

function serveStatic(req, res) {
  const requestPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname);
  const filePath = requestPath === "/" ? path.join(root, "index.html") : path.join(root, requestPath);
  const resolved = path.resolve(filePath);
  const relative = path.relative(root, resolved);

  if (
    !resolved.startsWith(root) ||
    relative.startsWith("data") ||
    relative.startsWith(".env") ||
    relative.includes(`${path.sep}.`)
  ) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(resolved, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const type = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8"
    }[ext] || "application/octet-stream";

    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  });
}

async function handleApi(req, res) {
  if (req.url === "/api/login" && req.method === "POST") {
    try {
      const body = JSON.parse(await readBody(req) || "{}");
      const config = await readConfigAsync();
      const registryOk = !body.registry || body.registry === config.registry;
      if (!registryOk || !verifyPasscode(body.passcode || "", config)) {
        sendJson(res, 401, { error: "invalid_credentials" });
        return;
      }

      const token = crypto.randomBytes(24).toString("hex");
      sessions.add(token);
      sendJson(res, 200, { token });
    } catch (_error) {
      sendJson(res, 400, { error: "bad_request" });
    }
    return;
  }

  if (req.url === "/api/passcode" && req.method === "POST") {
    if (!isAuthorized(req)) {
      sendJson(res, 401, { error: "unauthorized" });
      return;
    }

    try {
      const body = JSON.parse(await readBody(req) || "{}");
      if (!verifyPasscode(body.currentPasscode || "")) {
        sendJson(res, 401, { error: "current_passcode_invalid" });
        return;
      }

      if (!body.nextPasscode || String(body.nextPasscode).length < 6) {
        sendJson(res, 400, { error: "passcode_too_short" });
        return;
      }

      await changePasscode(String(body.nextPasscode));
      sendJson(res, 200, { ok: true });
    } catch (_error) {
      sendJson(res, 400, { error: "bad_request" });
    }
    return;
  }

  if (req.url === "/api/state") {
    if (!isAuthorized(req)) {
      sendJson(res, 401, { error: "unauthorized" });
      return;
    }

    if (req.method === "GET") {
      sendJson(res, 200, await readState());
      return;
    }

    if (req.method === "POST") {
      try {
        const state = JSON.parse(await readBody(req) || "{}");
        sendJson(res, 200, await writeState(state));
      } catch (_error) {
        sendJson(res, 400, { error: "bad_state" });
      }
      return;
    }
  }

  sendJson(res, 404, { error: "not_found" });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    handleApi(req, res);
    return;
  }

  serveStatic(req, res);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`TO DONE running at http://localhost:${port}`);
  console.log(`Registry: ${readConfig().registry}`);
  console.log(`Initial passcode: ${defaultPasscode}`);
  console.log(`Storage: ${hasCloudStore() ? "Supabase cloud" : "local JSON"}`);
});
