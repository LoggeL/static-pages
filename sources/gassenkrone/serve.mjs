// Optionaler, auf den eigenen Rechner begrenzter Server für die fertige Einzeldatei.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const html = readFileSync(process.argv[2] || 'Gassenkrone.html');
const port = Number(process.env.PORT || 5187);
const server = createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method) || !['/', '/index.html', '/Gassenkrone.html'].includes(request.url)) {
    response.writeHead(404);
    response.end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': html.byteLength,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  response.end(request.method === 'HEAD' ? undefined : html);
});
server.listen(port, '127.0.0.1', () => console.log('Gassenkrone auf http://127.0.0.1:' + port + '/'));
