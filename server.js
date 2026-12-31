const crypto = require("node:crypto");
const express = require("express");
const { ethers } = require("ethers");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const BROKER = String(process.env.PABAL_BROKER_ADDRESS || "").toLowerCase();

function verifyPabalRequest({ headers, rawBody, agentId, brokerAddress, toleranceSec = 300 }) {
  const get = (name) => headers[name] ?? headers[Object.keys(headers).find((key) => key.toLowerCase() === name)];
  const keyId = get("x-pabal-key-id");
  const timestamp = Number(get("x-pabal-timestamp"));
  const signature = get("x-pabal-signature");

  if (!keyId || !signature || !Number.isSafeInteger(timestamp)) {
    return { ok: false, reason: "missing_signature_headers" };
  }
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > toleranceSec) {
    return { ok: false, reason: "timestamp_out_of_range" };
  }
  if (!brokerAddress || !ethers.isAddress(brokerAddress) ||
      String(brokerAddress).toLowerCase() !== String(keyId).toLowerCase()) {
    return { ok: false, reason: "unknown_key_id" };
  }

  const bodyHash = crypto.createHash("sha256").update(rawBody).digest("hex");
  const payload = `${String(keyId).toLowerCase()}\n${timestamp}\n${Number(agentId)}\n${bodyHash}`;
  let signer;
  try {
    signer = ethers.verifyMessage(payload, signature);
  } catch {
    return { ok: false, reason: "bad_signature" };
  }
  if (signer.toLowerCase() !== String(keyId).toLowerCase()) {
    return { ok: false, reason: "signer_mismatch" };
  }
  return { ok: true, signer };
}

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, broker: BROKER || null });
});

// Keep the raw request bytes intact: Pabal's signature is over the raw body.
app.post("/execute", express.raw({ type: "*/*", limit: "256kb" }), (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const rawText = rawBody.toString("utf8");

  // Extract only the signed agentId without parsing/mutating the JSON body.
  const matches = [...rawText.matchAll(/"agentId"\s*:\s*(\d+)/g)];
  if (matches.length !== 1) {
    return res.status(400).json({ error: "invalid_agent_id" });
  }
  const agentId = Number(matches[0][1]);
  if (!Number.isSafeInteger(agentId)) {
    return res.status(400).json({ error: "invalid_agent_id" });
  }

  const verification = verifyPabalRequest({
    headers: req.headers,
    rawBody,
    agentId,
    brokerAddress: BROKER
  });
  if (!verification.ok) {
    return res.status(401).json({ error: "unauthorized", reason: verification.reason });
  }

  let body;
  try {
    body = JSON.parse(rawText);
  } catch {
    return res.status(400).json({ error: "invalid_json" });
  }

  if (body?.request?.action === "pabal.ping") {
    return res.status(200).json({ ok: true });
  }

  // Alpha Radar currently declares no billable actions.
  return res.status(400).json({ error: "unsupported_action" });
});

app.use((_req, res) => res.status(404).json({ error: "not_found" }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Alpha Radar server listening on port ${PORT}`);
});
