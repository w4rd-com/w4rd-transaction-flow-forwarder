function parseInteger(env, name, defaultValue, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = env[name];
  if (raw === undefined || raw === "") {
    return defaultValue;
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function optionalHeader(headers, name, value) {
  if (value !== undefined && value !== "") {
    headers[name] = value;
  }
}

export function loadConfig(env = process.env) {
  const jrpcUrl = env.W4RD_JRPC_URL || env.PARTNER_ROUTER_JRPC_URL;
  if (!jrpcUrl) {
    throw new Error("W4RD_JRPC_URL is required");
  }

  const responseMode = env.RESPONSE_MODE || "signature";
  if (!["signature", "passthrough", "accepted"].includes(responseMode)) {
    throw new Error("RESPONSE_MODE must be signature, passthrough, or accepted");
  }

  const headers = {};
  if (env.W4RD_AUTH_TOKEN) {
    headers.authorization = `Bearer ${env.W4RD_AUTH_TOKEN}`;
  }
  optionalHeader(headers, "x-api-key", env.W4RD_API_KEY);
  optionalHeader(headers, "x-w4rd-partner-id", env.W4RD_PARTNER_ID);
  optionalHeader(headers, "x-w4rd-source", env.W4RD_SOURCE_NAME);

  return {
    jrpcUrl: new URL(jrpcUrl).toString(),
    healthUrl: env.W4RD_HEALTH_URL ? new URL(env.W4RD_HEALTH_URL).toString() : null,
    listenHost: env.LISTEN_HOST || "0.0.0.0",
    port: parseInteger(env, "PORT", 8898, { min: 1, max: 65535 }),
    requestTimeoutMs: parseInteger(env, "REQUEST_TIMEOUT_MS", 1000, { min: 1 }),
    retryAttempts: parseInteger(env, "RETRY_ATTEMPTS", 1, { min: 0, max: 10 }),
    retryBaseDelayMs: parseInteger(env, "RETRY_BASE_DELAY_MS", 25, { min: 0 }),
    maxTransactionBytes: parseInteger(env, "MAX_TRANSACTION_BYTES", 1400, { min: 64 }),
    maxHttpBodyBytes: parseInteger(env, "MAX_HTTP_BODY_BYTES", 4096, { min: 512 }),
    responseMode,
    headers
  };
}
