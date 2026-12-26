import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  ORDER_ID_RE,
  buildOrderPatch,
  deleteOrderInSupabase,
  fetchAllOrdersFromSupabase,
  getSupabaseServerConfig,
  updateOrderInSupabase,
  verifyAdminToken,
} from './api/_lib/adminOrders.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/admin/orders', async (req: Request, res: Response) => {
    const config = getSupabaseServerConfig();
    if (!config) {
      return res.status(503).json({
        error: 'Server Supabase service role credentials are not configured',
        code: 'NOT_CONFIGURED',
      });
    }

    const auth = await verifyAdminToken(req.headers.authorization, config);
    if (!auth.ok) {
      return res.status(auth.status ?? 403).json({ error: auth.error ?? 'Admin access required' });
    }

    try {
      const orders = await fetchAllOrdersFromSupabase(config);
      return res.status(200).json({ orders, count: orders.length, source: 'server' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch orders';
      console.error('[admin/orders GET]', message);
      return res.status(500).json({ error: message });
    }
  });

  app.patch('/api/admin/orders/:id', async (req: Request, res: Response) => {
    const config = getSupabaseServerConfig();
    if (!config) {
      return res.status(503).json({
        error: 'Server Supabase service role credentials are not configured',
        code: 'NOT_CONFIGURED',
      });
    }

    const auth = await verifyAdminToken(req.headers.authorization, config);
    if (!auth.ok) {
      return res.status(auth.status ?? 403).json({ error: auth.error ?? 'Admin access required' });
    }

    const orderId = String(req.params.id || '');
    if (!ORDER_ID_RE.test(orderId)) {
      return res.status(400).json({ error: 'Invalid order ID' });
    }

    const { patch, error: patchError } = buildOrderPatch(req.body);
    if (patchError || !patch) {
      return res.status(400).json({ error: patchError || 'Invalid update payload' });
    }

    try {
      const result = await updateOrderInSupabase(config, orderId, patch);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(200).json({ order: result.order });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update order';
      console.error('[admin/orders PATCH]', message);
      return res.status(500).json({ error: message });
    }
  });

  app.delete('/api/admin/orders/:id', async (req: Request, res: Response) => {
    const config = getSupabaseServerConfig();
    if (!config) {
      return res.status(503).json({
        error: 'Server Supabase service role credentials are not configured',
        code: 'NOT_CONFIGURED',
      });
    }

    const auth = await verifyAdminToken(req.headers.authorization, config);
    if (!auth.ok) {
      return res.status(auth.status ?? 403).json({ error: auth.error ?? 'Admin access required' });
    }

    const orderId = String(req.params.id || '');
    if (!ORDER_ID_RE.test(orderId)) {
      return res.status(400).json({ error: 'Invalid order ID' });
    }

    try {
      const result = await deleteOrderInSupabase(config, orderId);
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(200).json({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete order';
      console.error('[admin/orders DELETE]', message);
      return res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found' });
      }
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
