import { Client, Connection, type ClientOptions } from '@opensearch-project/opensearch';

type RequestArguments = Parameters<Connection['request']>;

/**
 * The OpenSearch client stops applying `requestTimeout` once response headers
 * arrive, so a body that stalls would leave the request pending forever. Apply
 * the same limit to each gap between body chunks. This is an idle limit, not a
 * total one: a large or slow body can take as long as it keeps arriving.
 *
 * The timer is per request. It is deliberately not `response.setTimeout()`,
 * which Bun does not reset when data arrives.
 */
class BodyTimeoutConnection extends Connection {
  override request(
    params: RequestArguments[0],
    callback: RequestArguments[1],
  ): ReturnType<Connection['request']> {
    const request = super.request(params, (error, response) => {
      // The transport attaches its own body listeners synchronously in here.
      callback(error, response);

      // A caller that asked for the raw stream controls when it is read.
      if (!response || !params.timeout || params.asStream) return;

      const timer = setTimeout(() => {
        // Otherwise the transport reports a generic abort and hides the cause.
        response.removeAllListeners('aborted');
        // Node also raises this on the request, which nothing listens to any more.
        request.on('error', () => {});
        response.destroy(
          new Error(`Response body stalled: no data received for ${params.timeout}ms`),
        );
      }, params.timeout);
      response.on('data', () => timer.refresh());
      response.once('close', () => clearTimeout(timer));
    });
    return request;
  }
}

/** Create the OpenSearch client used by Sentris, with every response bounded. */
export function createOpenSearchClient(options: ClientOptions): Client {
  return new Client({ ...options, Connection: BodyTimeoutConnection });
}
