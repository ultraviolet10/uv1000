import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, normalize } from "node:path";

const fixturesDir = dirname(fileURLToPath(import.meta.url));

export interface FixtureServer {
  url: string;
  close: () => Promise<void>;
}

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function contentTypeFor(pathname: string): string {
  const dot = pathname.lastIndexOf(".");
  const ext = dot >= 0 ? pathname.slice(dot) : "";
  return contentTypes[ext] ?? "application/octet-stream";
}

export async function startFixtureServer(): Promise<FixtureServer> {
  const server = createServer((req, res) => {
    void (async () => {
      const rawPath = (req.url ?? "/").split("?")[0] ?? "/";

      // Special-case JSON endpoint used by login.html submit button.
      if (rawPath === "/api/data") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      // Map "/" -> login.html; extensionless routes (e.g. "/next") -> "<name>.html".
      let relative = rawPath === "/" ? "login.html" : rawPath.replace(/^\/+/, "");
      if (relative.length > 0 && !relative.includes(".")) {
        relative = `${relative}.html`;
      }
      const filePath = normalize(join(fixturesDir, relative));

      // Prevent path traversal outside fixtures dir.
      if (!filePath.startsWith(fixturesDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }

      try {
        const body = await readFile(filePath);
        res.writeHead(200, { "content-type": contentTypeFor(filePath) });
        res.end(body);
      } catch {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        res.end("Not found");
      }
    })();
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Fixture server failed to bind an ephemeral port");
  }
  const url = `http://127.0.0.1:${address.port}`;

  return {
    url,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
