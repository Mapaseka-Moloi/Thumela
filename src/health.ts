/**
 * Minimal health endpoint.
 *
 * The bot talks to Telegram over long polling, so it never needs to listen on a
 * port. Hosts like Render, however, only keep a *web service* alive when
 * something answers HTTP requests. When PORT is set (i.e. we are deployed on a
 * web host) we expose /health so the platform can verify the bot is up.
 *
 * Locally PORT is unset and this module does nothing.
 */
import http from "http";

const port = Number(process.env.PORT);

if (Number.isInteger(port) && port > 0) {
  const startedAt = Date.now();

  const server = http.createServer((req, res) => {
    if (req.url === "/health" || req.url === "/") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          service: "thumela-bot",
          uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        })
      );
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  });

  server.on("error", (err) => console.error("Health server error:", err));
  server.listen(port, () => console.log(`Health server listening on port ${port}`));

  // Render sets RENDER_EXTERNAL_URL. A free instance sleeps after 15 minutes
  // without inbound traffic, so ping ourselves to stay awake for demos.
  const selfUrl = process.env.RENDER_EXTERNAL_URL?.replace(/\/$/, "");
  if (selfUrl && process.env.KEEP_ALIVE !== "0") {
    setInterval(() => {
      fetch(`${selfUrl}/health`).catch(() => {
        /* transient network blip — next tick retries */
      });
    }, 10 * 60 * 1000).unref();
    console.log(`Keep-alive enabled for ${selfUrl}/health (every 10 min)`);
  }
}
