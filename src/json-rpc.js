import { TransactionPayloadError, normalizeBase64Transaction } from "./base64.js";

export function rpcError(id, code, message) {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message
    }
  };
}

function acceptedResponse(id, signature, upstream, responseMode) {
  if (responseMode === "passthrough") {
    return upstream.body;
  }
  if (responseMode === "accepted") {
    return {
      jsonrpc: "2.0",
      id,
      result: "accepted"
    };
  }
  return {
    jsonrpc: "2.0",
    id,
    result: signature
  };
}

export async function handleRpcRequest(value, client, config) {
  if (Array.isArray(value)) {
    const responses = [];
    for (const request of value) {
      responses.push(await handleSingleRpcRequest(request, client, config));
    }
    return responses;
  }
  return handleSingleRpcRequest(value, client, config);
}

export async function handleSingleRpcRequest(request, client, config) {
  const id = request && Object.hasOwn(request, "id") ? request.id : 1;

  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return rpcError(id, -32600, "invalid request");
  }

  if (request.method === "getHealth") {
    try {
      const health = await client.health();
      if (health.ok) {
        return {
          jsonrpc: "2.0",
          id,
          result: "ok"
        };
      }
      return rpcError(id, -32002, "upstream is not healthy");
    } catch (error) {
      return rpcError(id, -32002, error.message || "upstream health check failed");
    }
  }

  if (request.method !== "sendTransaction") {
    return rpcError(id, -32601, "method not supported");
  }

  const params = Array.isArray(request.params) ? request.params : [];
  const rawTransaction = params[0];
  let normalized;
  try {
    normalized = normalizeBase64Transaction(rawTransaction, {
      maxTransactionBytes: config.maxTransactionBytes
    });
  } catch (error) {
    if (error instanceof TransactionPayloadError) {
      return rpcError(id, error.code, error.message);
    }
    return rpcError(id, -32602, "invalid params");
  }

  try {
    const upstream = await client.sendTransaction(normalized.base64, { id });
    if (upstream.body?.error) {
      return {
        jsonrpc: "2.0",
        id,
        error: upstream.body.error
      };
    }
    if (upstream.httpStatus < 200 || upstream.httpStatus >= 300) {
      return rpcError(id, -32000, `upstream HTTP ${upstream.httpStatus}`);
    }
    return acceptedResponse(id, normalized.signature, upstream, config.responseMode);
  } catch (error) {
    return rpcError(id, -32000, error.message || "upstream request failed");
  }
}

export async function handleRawSendRequest(value, client, config) {
  const rawTransaction = value?.transaction || value?.base64 || value?.tx;
  const request = {
    jsonrpc: "2.0",
    id: value?.id ?? 1,
    method: "sendTransaction",
    params: [
      rawTransaction,
      {
        encoding: "base64"
      }
    ]
  };
  return handleSingleRpcRequest(request, client, config);
}
