#!/usr/bin/env node
import { loadConfig } from "../src/config.js";
import { startForwarderServer } from "../src/server.js";

try {
  const config = loadConfig();
  await startForwarderServer(config);
  console.log(
    `W4RD transaction flow forwarder listening on ${config.listenHost}:${config.port}`
  );
  console.log(`Forwarding sendTransaction requests to ${config.jrpcUrl}`);
} catch (error) {
  console.error(error.message || error);
  process.exit(1);
}
