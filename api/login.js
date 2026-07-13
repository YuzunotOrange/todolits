const {
  createSessionToken,
  readConfig,
  sendJson,
  verifyPasscode
} = require("./_lib");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }

  try {
    const body = req.body || {};
    const config = await readConfig();
    const registryOk = !body.registry || body.registry === config.registry;

    if (!registryOk || !verifyPasscode(body.passcode || "", config)) {
      sendJson(res, 401, { error: "invalid_credentials" });
      return;
    }

    sendJson(res, 200, {
      token: createSessionToken(config.registry)
    });
  } catch (error) {
    sendJson(res, 500, { error: "login_failed", detail: error.message });
  }
};
