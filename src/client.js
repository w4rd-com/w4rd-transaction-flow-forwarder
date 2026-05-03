import http from "node:http";
import https from "node:https";

const HTTP_AGENT = new http.Agent({
  keepAlive: true,
  maxFreeSockets: 64,
  maxSockets: 512,
  noDelay: true
});

const HTTPS_AGENT = new https.Agent({
  keepAlive: true,
  maxFreeSockets: 64,
  maxSockets: 512
});

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function shouldRetryHttp(status) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function healthUrlFromJrpcUrl(jrpcUrl) {
  const url = new URL(jrpcUrl);
  url.pathname = "/health";
  url.search = "";
  url.hash = "";
  return url.toString();
}

function agentFor(url) {
  return url.protocol === "https:" ? HTTPS_AGENT : HTTP_AGENT;
}

function requestText(urlString, { method, headers = {}, body, timeoutMs }) {
  const url = new URL(urlString);
  const transport = url.protocol === "https:" ? https : http;
  const requestHeaders = { ...headers };

  if (body !== undefined) {
    requestHeaders["content-length"] = Buffer.byteLength(body);
  }

  return new Promise((resolve, reject) => {
    const request = transport.request(
      url,
      {
        method,
        agent: agentFor(url),
        headers: requestHeaders
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          resolve({
            status: response.statusCode || 0,
            body: Buffer.concat(chunks).toString("utf8")
          });
        });
      }
    );

    request.setTimeout(timeoutMs, () => {
      request.destroy(new Error("upstream request timeout"));
    });
    request.on("error", reject);

    if (body !== undefined) {
      request.end(body);
    } else {
      request.end();
    }
  });
}

export class W4RDJrpcClient {
  constructor(config) {
    this.jrpcUrl = config.jrpcUrl;
    this.healthUrl = config.healthUrl || healthUrlFromJrpcUrl(config.jrpcUrl);
    this.requestTimeoutMs = config.requestTimeoutMs;
    this.retryAttempts = config.retryAttempts;
    this.retryBaseDelayMs = config.retryBaseDelayMs;
    this.headers = config.headers || {};
  }

  async health() {
    const response = await requestText(this.healthUrl, {
      method: "GET",
      headers: this.headers,
      timeoutMs: this.requestTimeoutMs
    });
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      body: response.body
    };
  }

  async sendTransaction(base64Transaction, { id = 1 } = {}) {
    const payload = {
      jsonrpc: "2.0",
      id,
      method: "sendTransaction",
      params: [
        base64Transaction,
        {
          encoding: "base64",
          skipPreflight: true,
          maxRetries: 0
        }
      ]
    };

    return this.#postJsonWithRetry(payload);
  }

  async #postJsonWithRetry(payload) {
    let lastError;

    for (let attempt = 0; attempt <= this.retryAttempts; attempt += 1) {
      try {
        const response = await requestText(this.jrpcUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...this.headers
          },
          body: JSON.stringify(payload),
          timeoutMs: this.requestTimeoutMs
        });

        let json;
        try {
          json = response.body.length > 0 ? JSON.parse(response.body) : null;
        } catch {
          throw new Error(`upstream returned non-JSON response: HTTP ${response.status}`);
        }

        const ok = response.status >= 200 && response.status < 300;
        if (!ok && shouldRetryHttp(response.status) && attempt < this.retryAttempts) {
          lastError = new Error(`upstream HTTP ${response.status}`);
        } else {
          return {
            httpStatus: response.status,
            body: json
          };
        }
      } catch (error) {
        lastError = error;
      }

      if (attempt < this.retryAttempts) {
        await sleep(this.retryBaseDelayMs * 2 ** attempt);
      }
    }

    throw lastError || new Error("upstream request failed");
  }
}
