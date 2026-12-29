import { createServer } from 'node:http';
import worker from './dist/server/index.js';

const port = Number(process.env.PORT || 3001);
const host = '127.0.0.1';
createServer(async (incoming, outgoing) => {
  try {
    const response = await worker.fetch(new Request(`http://${host}:${port}${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers,
    }), process.env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500);
    outgoing.end('Could not load the ledger.');
  }
}).listen(port, host, () => console.log(`Project Ledger is available at http://${host}:${port}`));
