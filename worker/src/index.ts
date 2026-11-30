import { offers } from './routes/offers.js';
import { Hono } from 'hono';
import { randomId } from './lib/crypto.js';
import { strictCors } from './security/middleware.js';
import { arenaRoutes } from './routes/arena.js';
import { consoleRoutes } from './routes/console.js';
import { publicRoutes } from './routes/public.js';
import { societyRoutes } from './routes/society.js';
import { HttpError, type HonoAppEnv, type MemoryStoredObject } from './types.js';

export function createApp(options: { memoryStorage?: Map<string, MemoryStoredObject> } = {}) {
  const app = new Hono<HonoAppEnv>();

  app.use('*', async (c, next) => {
    c.set('requestId', randomId());
    if (options.memoryStorage) {
      c.set('memoryStorage', options.memoryStorage);
    }
    await next();
  });

  app.use('/api/*', strictCors());

  app.route('/api/v1/offers', offers);
  app.route('/api/v1', publicRoutes);
  app.route('/api/v1/society', societyRoutes);
  app.route('/api/v1/arena', arenaRoutes);
  app.route('/api/v1/console', consoleRoutes);

  app.notFound((c) => {
    return c.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: 'API route not found.',
          requestId: c.get('requestId'),
        },
      },
      404
    );
  });

  app.onError((err, c) => {
    const requestId = c.get('requestId');
    if (err instanceof HttpError) {
      return c.json(
        {
          error: {
            code: err.code,
            message: err.message,
            requestId,
          },
        },
        err.status as 400
      );
    }
    // Never leak stack traces, secret keys, or raw database error details to API callers.
    return c.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred.',
          requestId,
        },
      },
      500
    );
  });

  return app;
}

const app = createApp();
export default app;
