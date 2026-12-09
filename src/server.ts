import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { validateImport } from "./domain.js";

const port = Number(process.env.PORT ?? 4173);
const maximumBodyBytes = 1_048_576;

class PayloadTooLargeError extends Error {}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > maximumBodyBytes) throw new PayloadTooLargeError("request body exceeds 1 MiB");
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    send(response, 200, { status: "ok", service: "eco-energy-import-validator" });
    return;
  }

  if (request.method !== "POST" || request.url !== "/imports/validate") {
    send(response, 404, { error: "not found" });
    return;
  }

  try {
    const report = validateImport(await readJson(request));
    send(response, report.valid ? 200 : 422, report);
  } catch (error) {
    const status = error instanceof PayloadTooLargeError ? 413 : 400;
    send(response, status, { error: error instanceof Error ? error.message : "invalid request" });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`eco-energy-import-validator listening on http://127.0.0.1:${port}`);
});
