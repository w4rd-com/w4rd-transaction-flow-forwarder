import assert from "node:assert/strict";
import http from "node:http";
import { test } from "node:test";
import { normalizeBase64Transaction } from "../src/base64.js";
import { W4RDJrpcClient } from "../src/client.js";
import { createForwarderServer } from "../src/server.js";

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve(server.address());
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

function sampleTransactionBase64() {
  const bytes = Buffer.alloc(128);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = (i + 1) % 255;
  }
  return bytes.toString("base64");
}

test("normalizes base64 and extracts the first signature", () => {
  const tx = sampleTransactionBase64();
  const normalized = normalizeBase64Transaction(tx);

  assert.equal(normalized.base64, tx);
  assert.equal(normalized.bytes.length, 128);
  assert.equal(typeof normalized.signature, "string");
  assert.ok(normalized.signature.length > 40);
});

test("rejects invalid transaction payloads", () => {
  assert.throws(() => normalizeBase64Transaction("not base64!!!"), /not valid base64/);
  assert.throws(() => normalizeBase64Transaction(Buffer.alloc(10).toString("base64")), /missing signature/);
});

test("forwards sendTransaction and returns signature by default", async () => {
  const upstreamRequests = [];
  const upstream = http.createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("ok");
      return;
    }

    upstreamRequests.push(JSON.parse(await readBody(request)));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ jsonrpc: "2.0", id: 7, result: "accepted" }));
  });
  const upstreamAddr = await listen(upstream);

  const config = {
    jrpcUrl: `http://127.0.0.1:${upstreamAddr.port}`,
    healthUrl: `http://127.0.0.1:${upstreamAddr.port}/health`,
    requestTimeoutMs: 1000,
    retryAttempts: 0,
    retryBaseDelayMs: 1,
    maxTransactionBytes: 1400,
    maxHttpBodyBytes: 4096,
    responseMode: "signature",
    headers: {}
  };
  const forwarder = createForwarderServer(config, new W4RDJrpcClient(config));
  const forwarderAddr = await listen(forwarder);

  const tx = sampleTransactionBase64();
  const expected = normalizeBase64Transaction(tx).signature;
  const response = await fetch(`http://127.0.0.1:${forwarderAddr.port}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 7,
      method: "sendTransaction",
      params: [tx, { encoding: "base64" }]
    })
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.result, expected);
  assert.equal(upstreamRequests.length, 1);
  assert.equal(upstreamRequests[0].method, "sendTransaction");
  assert.equal(upstreamRequests[0].params[0], tx);
  assert.equal(upstreamRequests[0].params[1].encoding, "base64");

  await close(forwarder);
  await close(upstream);
});
