import {
  ORDER_ID_RE,
  buildOrderPatch,
  deleteOrderInSupabase,
  fetchAllOrdersFromSupabase,
  getSupabaseServerConfig,
  updateOrderInSupabase,
  verifyAdminToken,
} from '../_lib/adminOrders.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'PATCH' && req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const config = getSupabaseServerConfig();
  if (!config) {
    return res.status(503).json({
      error: 'Server Supabase service role credentials are not configured',
      code: 'NOT_CONFIGURED',
    });
  }

  const auth = await verifyAdminToken(req.headers?.authorization, config);
  if (!auth.ok) {
    return res.status(auth.status ?? 403).json({ error: auth.error ?? 'Admin access required' });
  }

  if (req.method === 'GET') {
    try {
      const orders = await fetchAllOrdersFromSupabase(config);
      return res.status(200).json({ orders, count: orders.length, source: 'server' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to fetch orders';
      console.error('[api/admin/orders GET]', message);
      return res.status(500).json({ error: message });
    }
  }

  const rawId = req.query?.id;
  const orderId = String(Array.isArray(rawId) ? rawId[0] : rawId || '');
  if (!ORDER_ID_RE.test(orderId)) {
    return res.status(400).json({ error: 'Invalid order ID' });
  }

  if (req.method === 'PATCH') {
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
      console.error('[api/admin/orders PATCH]', message);
      return res.status(500).json({ error: message });
    }
  }

  try {
    const result = await deleteOrderInSupabase(config, orderId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete order';
    console.error('[api/admin/orders DELETE]', message);
    return res.status(500).json({ error: message });
  }
}
