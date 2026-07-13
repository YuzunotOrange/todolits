const {
  readState,
  requireAuth,
  sendJson,
  writeState
} = require("./_lib");

module.exports = async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  try {
    if (req.method === "GET") {
      sendJson(res, 200, await readState());
      return;
    }

    if (req.method === "POST") {
      sendJson(res, 200, await writeState(req.body || {}));
      return;
    }

    sendJson(res, 405, { error: "method_not_allowed" });
  } catch (error) {
    sendJson(res, 500, { error: "state_failed", detail: error.message });
  }
};
