// Cloud Run entrypoint (added by YWC21 deploy staff; replaces `next start`).
//
// Why: under `next start`, route handlers see request.url as https://localhost:8080/...
// (Next builds it from the bind host + port). This app compares the browser's Origin header
// with new URL(request.url).origin (src/lib/server/request.ts) and builds Stripe success/cancel
// URLs from it, so every POST would 403 with "invalid-origin" and Stripe would redirect to localhost.
// Next's custom-server API lets us give Next the PUBLIC host/port (used only to build request.url)
// while we listen on 0.0.0.0:$PORT ourselves. Set CLOUDRUN_PUBLIC_URL (fnox, plain) to the app's URL.
import { createServer } from 'node:http';
import next from 'next';

const port = Number(process.env.PORT || 8080);
const pub = process.env.CLOUDRUN_PUBLIC_URL ? new URL(process.env.CLOUDRUN_PUBLIC_URL) : null;

const app = next({
  dev: false,
  dir: process.cwd(),
  hostname: pub ? pub.hostname : 'localhost',
  port: pub ? Number(pub.port || (pub.protocol === 'https:' ? 443 : 80)) : port,
});
const handle = app.getRequestHandler();
await app.prepare();

createServer((req, res) => handle(req, res)).listen(port, '0.0.0.0', () => {
  console.log(`> Ready on 0.0.0.0:${port} (public origin: ${pub ? pub.origin : 'not set'})`);
});
