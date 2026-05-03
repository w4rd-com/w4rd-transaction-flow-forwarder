#!/usr/bin/env node
import { normalizeBase64Transaction } from "../src/base64.js";
import { W4RDJrpcClient } from "../src/client.js";
import { loadConfig } from "../src/config.js";

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const health = args.includes("--health");
const txArg = args.find((arg) => !arg.startsWith("--"));

try {
  const config = loadConfig();
  const client = new W4RDJrpcClient(config);

  if (health) {
    const result = await client.health();
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  const rawTransaction = txArg || (await readStdin());
  const normalized = normalizeBase64Transaction(rawTransaction, {
    maxTransactionBytes: config.maxTransactionBytes
  });

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          signature: normalized.signature,
          bytes: normalized.bytes.length,
          base64: normalized.base64
        },
        null,
        2
      )
    );
    process.exit(0);
  }

  const upstream = await client.sendTransaction(normalized.base64);
  const output = {
    signature: normalized.signature,
    upstream
  };
  console.log(JSON.stringify(output, null, 2));
  process.exit(upstream.body?.error ? 1 : 0);
} catch (error) {
  console.error(error.message || error);
  process.exit(1);
}
