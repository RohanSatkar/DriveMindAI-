import http from 'node:http';
import { z } from 'zod';
import { createProblemDetails } from './errors.js';
import { createLogger } from './logger.js';

const logger = createLogger('template-node');

export const HealthCheckQuerySchema = z.object({
  vehicle_id: z.string().uuid().optional(),
});

/**
 * Creates the base HTTP server with /healthz and RFC 7807 validation handling.
 */
export function createAppServer() {
  return http.createServer((req, res) => {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/healthz') {
      const parsed = HealthCheckQuerySchema.safeParse({
        vehicle_id: url.searchParams.get('vehicle_id') ?? undefined,
      });

      if (!parsed.success) {
        const problem = createProblemDetails(
          400,
          'Validation Error',
          'Query parameters failed schema validation',
          'https://drivemind.ai/errors/validation',
          parsed.error.flatten().fieldErrors,
        );
        res.writeHead(400, { 'Content-Type': 'application/problem+json', 'X-Trace-Id': traceId });
        res.end(JSON.stringify(problem));
        return;
      }

      logger.info('Health check OK', { trace_id: traceId });
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Trace-Id': traceId });
      res.end(JSON.stringify({ status: 'ok', service: 'template-node', trace_id: traceId }));
      return;
    }

    const notFound = createProblemDetails(404, 'Not Found', `Route ${url.pathname} not found`);
    res.writeHead(404, { 'Content-Type': 'application/problem+json', 'X-Trace-Id': traceId });
    res.end(JSON.stringify(notFound));
  });
}

