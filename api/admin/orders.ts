import {
  fetchAllOrdersFromSupabase,
  getSupabaseServerConfig,
  verifyAdminToken,
} from '../lib/adminOrders.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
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

  try {
    const orders = await fetchAllOrdersFromSupabase(config);
    return res.status(200).json({ orders, count: orders.length, source: 'server' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch orders';
    console.error('[api/admin/orders GET]', message);
    return res.status(500).json({ error: message });
  }
}
