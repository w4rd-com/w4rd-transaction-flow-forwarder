# Transaction Flow Integration

Use this integration path when your transaction flow already receives, builds,
or processes signed Solana transactions and only needs to forward the raw
transaction bytes to W4RD. You do not need to run a validator or the W4RD gRPC
relayer for this path.

## Accepted JSON-RPC Method

W4RD assigns you a transaction-flow endpoint that accepts HTTP POST requests
containing Solana-style JSON-RPC:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "sendTransaction",
  "params": [
    "<base64_signed_transaction>",
    {
      "encoding": "base64",
      "skipPreflight": true,
      "maxRetries": 0
    }
  ]
}
```

Only `sendTransaction` is accepted. The transaction must be signed and base64
encoded.

## Direct Forwarding

You can send directly to the endpoint assigned to you:

```shell
curl -sS "$W4RD_JRPC_URL" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"sendTransaction","params":["<base64_signed_transaction>",{"encoding":"base64"}]}'
```

The current W4RD router response is:

```json
{ "jsonrpc": "2.0", "id": 1, "result": "accepted" }
```

## Local Forwarder

Run this repo as a local compatibility layer if your existing transaction-flow
application wants to post to a local Solana-style endpoint.

```shell
cp config/transaction-flow.env.example .env
set -a
. ./.env
set +a
npm start
```

Then point your sender or transaction-flow application at:

```text
http://127.0.0.1:8898
```

The local forwarder can return the original transaction signature after W4RD
accepts your transaction, which is friendlier when your application expects a
Solana-style `sendTransaction` result.

## Error Handling

Common JSON-RPC errors:

- `-32601 method not supported`: only `sendTransaction` is accepted.
- `-32602 invalid params`: missing transaction, non-base64 input, unsupported
  encoding, missing signature bytes, or oversized transaction.
- `-32000 upstream request failed`: your assigned W4RD endpoint could not be reached or
  returned an internal error.
- `-32002 upstream is not healthy`: your assigned W4RD endpoint is not ready.

Network errors and 5xx/429/408 upstream responses are retried according to
`RETRY_ATTEMPTS` and `RETRY_BASE_DELAY_MS`.
