import { afterEach, describe, expect, it } from 'bun:test';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { createOpenSearchClient } from '../opensearch-client.js';

const REQUEST_TIMEOUT_MS = 300;
const BODY = JSON.stringify({ took: 1, hits: { hits: [] } });

describe('createOpenSearchClient', () => {
  let server: Server | undefined;

  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  async function clientFor(listener: RequestListener) {
    server = createServer(listener);
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    return createOpenSearchClient({
      node: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      requestTimeout: REQUEST_TIMEOUT_MS,
      maxRetries: 0,
    });
  }

  it('rejects when the response body stalls after the headers', async () => {
    const client = await clientFor((_request, response) => {
      response.writeHead(200, {
        'content-type': 'application/json',
        'content-length': BODY.length,
      });
      response.write(BODY.slice(0, 10));
    });

    await expect(Promise.resolve(client.search({ body: {} }))).rejects.toThrow(
      `Response body stalled: no data received for ${REQUEST_TIMEOUT_MS}ms`,
    );
  });

  it('accepts a body that takes longer than the limit but keeps arriving', async () => {
    const client = await clientFor(async (_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      for (let start = 0; start < BODY.length; start += 5) {
        response.write(BODY.slice(start, start + 5));
        await new Promise((resolve) => setTimeout(resolve, REQUEST_TIMEOUT_MS / 3));
      }
      response.end();
    });

    const startedAt = Date.now();
    const { body } = await client.search({ body: {} });

    expect(body).toEqual(JSON.parse(BODY));
    expect(Date.now() - startedAt).toBeGreaterThan(REQUEST_TIMEOUT_MS);
  });
});
