import http from "node:http";
import { W4RDJrpcClient } from "./client.js";
import { handleRawSendRequest, handleRpcRequest, rpcError } from "./json-rpc.js";

function readRequestBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;

    request.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        reject(new Error("request body too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json"
  });
  response.end(JSON.stringify(body));
}

function sendText(response, status, body) {
  response.writeHead(status, {
    "content-type": "text/plain; charset=utf-8"
  });
  response.end(body);
}

export function createForwarderServer(config, client = new W4RDJrpcClient(config)) {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url || "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/health") {
      try {
        const health = await client.health();
        sendText(response, health.ok ? 200 : 503, health.ok ? "ok" : "unhealthy");
      } catch {
        sendText(response, 503, "unhealthy");
      }
      return;
    }

    if (request.method !== "POST") {
      sendJson(response, 405, rpcError(1, -32601, "method not supported"));
      return;
    }

    if (url.pathname !== "/" && url.pathname !== "/send") {
      sendJson(response, 404, rpcError(1, -32601, "method not supported"));
      return;
    }

    let parsed;
    try {
      const body = await readRequestBody(request, config.maxHttpBodyBytes);
      parsed = JSON.parse(body);
    } catch (error) {
      const message = error.message === "request body too large" ? error.message : "parse error";
      sendJson(response, 200, rpcError(null, -32700, message));
      return;
    }

    const result =
      url.pathname === "/send"
        ? await handleRawSendRequest(parsed, client, config)
        : await handleRpcRequest(parsed, client, config);

    sendJson(response, 200, result);
  });
}

export function startForwarderServer(config, client) {
  const server = createForwarderServer(config, client);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, config.listenHost, () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}
