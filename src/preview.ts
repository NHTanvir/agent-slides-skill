// A small server for looking at the deck while writing it. It listens on 127.0.0.1 and serves one page.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/** Starts the server. `page` is called for every request, so a browser reload shows the newest deck. */
export function startPreview(page: (theme?: string) => string, port: number): Promise<{ server: Server; url: string }> {
  const server = createServer((request, response) => {
    const send = (status: number, type: string, body: string): void => {
      response.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      response.end(request.method === "HEAD" ? undefined : body);
    };
    const { port: own } = server.address() as AddressInfo;
    // Another website could point its own name at 127.0.0.1. Only answer to our own address.
    if (![`127.0.0.1:${own}`, `localhost:${own}`].includes(request.headers.host ?? "")) return send(403, "text/plain", "wrong host\n");
    if (request.method !== "GET" && request.method !== "HEAD") return send(405, "text/plain", "only GET\n");
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/") return send(404, "text/plain", "not found\n");
    try {
      send(200, "text/html", page(url.searchParams.get("theme") ?? undefined));
    } catch (error) {
      send(500, "text/plain", `${error instanceof Error ? error.message : error}\n\nFix the deck and reload this page.\n`);
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` }));
  });
}
