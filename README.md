# W4RD Transaction Flow Forwarder

Use this repo if your transaction flow already receives, builds, or processes
signed raw Solana transactions and you want to forward them to W4RD without
running a validator or gRPC relayer.

W4RD assigns you a transaction-flow JSON-RPC endpoint. That endpoint accepts
Solana-style `sendTransaction` requests:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sendTransaction",
  "params": ["<base64_signed_transaction>", { "encoding": "base64" }]
}
```

This repo provides:

- a local HTTP forwarder compatible with `sendTransaction`
- a CLI for sending one raw transaction
- zero runtime npm dependencies
- Docker support

## Quick Start

```shell
git clone https://github.com/w4rd-com/w4rd-transaction-flow-forwarder.git
cd w4rd-transaction-flow-forwarder
cp config/transaction-flow.env.example .env
```

Edit `.env` with the endpoint assigned to you during W4RD onboarding:

```shell
W4RD_JRPC_URL=https://<assigned-transaction-flow-host>
```

Load the env file and start the local forwarder:

```shell
set -a
. ./.env
set +a
npm start
```

Send a transaction from your transaction flow through the local forwarder:

```shell
curl -sS http://127.0.0.1:8898 \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"sendTransaction","params":["<base64_signed_transaction>",{"encoding":"base64"}]}'
```

By default, the local forwarder returns the transaction signature after W4RD
accepts your transaction. Set `RESPONSE_MODE=passthrough` to return W4RD's raw
JSON-RPC response to your application.

## Direct CLI

Send one transaction:

```shell
W4RD_JRPC_URL=https://<assigned-transaction-flow-host> \
  ./bin/w4rd-send-transaction.js '<base64_signed_transaction>'
```

Or pipe the base64 transaction on stdin:

```shell
printf '%s' '<base64_signed_transaction>' | \
  W4RD_JRPC_URL=https://<assigned-transaction-flow-host> \
  ./bin/w4rd-send-transaction.js
```

Dry-run validation without forwarding:

```shell
./bin/w4rd-send-transaction.js --dry-run '<base64_signed_transaction>'
```

## Docker

```shell
docker build -t w4rd-transaction-flow-forwarder .
docker run --rm --env-file .env -p 8898:8898 w4rd-transaction-flow-forwarder
```

Or with Docker Compose:

```shell
docker compose up --build
```

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `W4RD_JRPC_URL` | yes | W4RD transaction-flow JSON-RPC endpoint assigned to you. |
| `W4RD_HEALTH_URL` | no | Optional explicit health-check URL. Defaults to `/health` on `W4RD_JRPC_URL` host. |
| `W4RD_AUTH_TOKEN` | no | Optional bearer token if assigned to you by W4RD. |
| `W4RD_API_KEY` | no | Optional `x-api-key` value if assigned to you by W4RD. |
| `LISTEN_HOST` | no | Local bind host. Default: `0.0.0.0`. |
| `PORT` | no | Local bind port. Default: `8898`. |
| `REQUEST_TIMEOUT_MS` | no | Upstream request timeout. Default: `1000`. |
| `RETRY_ATTEMPTS` | no | Retry count for network/5xx/429 failures. Default: `1`. |
| `RETRY_BASE_DELAY_MS` | no | First retry delay. Default: `25`. |
| `RESPONSE_MODE` | no | `signature`, `passthrough`, or `accepted`. Default: `signature`. |
| `MAX_TRANSACTION_BYTES` | no | Reject larger decoded transactions. Default: `1400`. |
| `MAX_HTTP_BODY_BYTES` | no | Reject larger HTTP bodies. Default: `4096`. |
| `W4RD_PARTNER_ID` | no | Optional metadata header for future allowlisting/analytics. |
| `W4RD_SOURCE_NAME` | no | Optional metadata header for future allowlisting/analytics. |

## Response Modes

`signature` is best when your transaction flow expects a Solana-style
transaction signature result. The forwarder waits for W4RD to accept your
transaction, extracts the first signature from the signed transaction bytes, and
returns it as the JSON-RPC result.

`passthrough` returns the exact JSON-RPC body from W4RD. The current
partner-txn-router response is:

```json
{ "jsonrpc": "2.0", "id": 1, "result": "accepted" }
```

`accepted` always returns `"accepted"` after W4RD accepts your transaction.

## Low-Latency Defaults

The forwarder is designed for your transaction hot path:

- no runtime npm dependencies
- persistent upstream HTTP/HTTPS keep-alive connections
- short default upstream timeout: `REQUEST_TIMEOUT_MS=1000`
- one fast retry for network/5xx/429/408 failures
- local base64 and signature validation before forwarding

For the lowest local response overhead, use `RESPONSE_MODE=passthrough` or
`RESPONSE_MODE=accepted`. Keep `RESPONSE_MODE=signature` when your transaction
flow expects a Solana-style transaction signature result.

## Health

```shell
curl -fsS http://127.0.0.1:8898/health
```

The local health endpoint checks the upstream W4RD `/health` endpoint and
returns `ok` only when upstream is ready.

## Partner Notes

- Send your signed raw Solana transactions encoded as standard base64.
- The endpoint only supports `sendTransaction`; it is not a general Solana RPC.
- `skipPreflight` and `maxRetries` may be present in the JSON-RPC params for
  client compatibility, but W4RD only requires `encoding: "base64"`.
- If you already have a custom transaction flow, you can call
  `W4RD_JRPC_URL` directly and skip running this forwarder.

## Repository

GitHub: https://github.com/w4rd-com/w4rd-transaction-flow-forwarder
