const crypto = require("crypto");

const defaultRegistry = process.env.TO_DONE_REGISTRY || "admin";
const defaultPasscode = process.env.TO_DONE_PASSCODE || "todone";
const supabaseUrl = process.env.SUPABASE_URL || "";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const sessionSecret = process.env.TO_DONE_SESSION_SECRET || "replace-this-session-secret";
const sessionMaxAgeMs = 1000 * 60 * 60 * 24 * 30;

const defaultState = {
  daily: {},
  archive: {},
  profile: {
    name: "Arthur J. Sterling",
    role: "Senior Archivist"
  }
};

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function hashPasscode(passcode, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(passcode, salt, 120_000, 32, "sha256").toString("hex");
  return { salt, hash };
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyPasscode(passcode, config) {
  const next = hashPasscode(passcode, config.passcodeSalt);
  return safeEqual(next.hash, config.passcodeHash);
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

function requireCloudStore() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required on Vercel.");
  }
}

async function requestJson(url, options = {}) {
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

function supabaseHeaders() {
  return {
    apikey: supabaseServiceRoleKey,
    Authorization: `Bearer ${supabaseServiceRoleKey}`
  };
}

function supabaseRestBase() {
  return supabaseUrl
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/, "");
}

async function readCloudRow(id) {
  requireCloudStore();
  const base = supabaseRestBase();
  const rows = await requestJson(`${base}/rest/v1/todone_state?id=eq.${encodeURIComponent(id)}&select=state`, {
    headers: supabaseHeaders()
  });
  return rows && rows[0] ? rows[0].state : null;
}

async function writeCloudRow(id, state) {
  requireCloudStore();
  const base = supabaseRestBase();
  await requestJson(`${base}/rest/v1/todone_state?on_conflict=id`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(),
      Prefer: "resolution=merge-duplicates"
    },
    body: [{
      id,
      state,
      updated_at: new Date().toISOString()
    }]
  });
  return state;
}

async function readState() {
  return normalizeState(await readCloudRow("default") || defaultState);
}

async function writeState(state) {
  return writeCloudRow("default", normalizeState(state));
}

async function readConfig() {
  const saved = await readCloudRow("config");
  if (saved) return saved;

  const passcode = hashPasscode(defaultPasscode);
  const config = {
    registry: defaultRegistry,
    passcodeSalt: passcode.salt,
    passcodeHash: passcode.hash
  };
  await writeCloudRow("config", config);
  return config;
}

async function changePasscode(nextPasscode) {
  const config = await readConfig();
  const next = hashPasscode(nextPasscode);
  config.passcodeSalt = next.salt;
  config.passcodeHash = next.hash;
  await writeCloudRow("config", config);
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
  return `${body}.${signature}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, signature] = token.split(".");
  const expected = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
  if (!safeEqual(signature, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (_error) {
    return null;
  }
}

function createSessionToken(registry) {
  return signToken({
    registry,
    exp: Date.now() + sessionMaxAgeMs
  });
}

function requireAuth(req, res) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const payload = verifyToken(token);
  if (!payload) {
    sendJson(res, 401, { error: "unauthorized" });
    return null;
  }
  return payload;
}

module.exports = {
  changePasscode,
  createSessionToken,
  readConfig,
  readState,
  requireAuth,
  sendJson,
  verifyPasscode,
  writeState
};
