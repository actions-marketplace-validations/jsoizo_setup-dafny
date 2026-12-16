import { appendFileSync, readFileSync } from 'node:fs';

const routes = JSON.parse(process.env.MOCK_ROUTES);
const calls = {};

globalThis.fetch = async (url, { headers = {} } = {}) => {
  appendFileSync(process.env.MOCK_LOG, `${JSON.stringify({ url, headers })}\n`);
  const responses = [routes[url] ?? { status: 404 }].flat();
  calls[url] = (calls[url] ?? 0) + 1;
  const response = responses[Math.min(calls[url], responses.length) - 1];
  if (response.status) return new Response('', { status: response.status });
  if (response.cutOff) return new Response(new ReadableStream({ start: (stream) => stream.error(new Error('terminated')) }));
  if (response.json) return Response.json(response.json);
  return new Response(readFileSync(response.file));
};
