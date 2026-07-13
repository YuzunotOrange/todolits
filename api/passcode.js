const {
  changePasscode,
  readConfig,
  requireAuth,
  sendJson,
  verifyPasscode
} = require("./_lib");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }

  if (!requireAuth(req, res)) return;

  try {
    const body = req.body || {};
    const config = await readConfig();

    if (!verifyPasscode(body.currentPasscode || "", config)) {
      sendJson(res, 401, { error: "current_passcode_invalid" });
      return;
    }

    if (!body.nextPasscode || String(body.nextPasscode).length < 6) {
      sendJson(res, 400, { error: "passcode_too_short" });
      return;
    }

    await changePasscode(String(body.nextPasscode));
    sendJson(res, 200, { ok: true });
  } catch (error) {
    sendJson(res, 500, { error: "passcode_failed", detail: error.message });
  }
};
