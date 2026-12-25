import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_STATUSES = new Set([
  'pending',
  'processing',
  'paid',
  'shipped',
  'delivered',
  'canceled',
]);

const ORDER_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function isRealValue(value: string | undefined, kind: 'url' | 'key'): value is string {
  const trimmed = (value || '').trim();
  if (!trimmed) return false;
  if (kind === 'url') {
    if (!/^https?:\/\//i.test(trimmed)) return false;
    if (/your-project|placeholder|example\.com/i.test(trimmed)) return false;
    return true;
  }
  if (/^your-|^placeholder$/i.test(trimmed)) return false;
  return true;
}

function getSupabaseServerConfig() {
  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  const rawAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!isRealValue(rawUrl, 'url') || !isRealValue(rawServiceKey, 'key')) {
    return null;
  }

  return {
    url: rawUrl.replace(/\/+$/, ''),
    serviceRoleKey: rawServiceKey,
    authApiKey: isRealValue(rawAnonKey, 'key') ? rawAnonKey : rawServiceKey,
  };
}

function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || process.env.VITE_ADMIN_EMAILS || 'admin@researchpeptide.co.uk,peptistore3@gmail.com';
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

type VerifiedAdmin = {
  ok: boolean;
  userId?: string;
  email?: string | null;
  status?: number;
  error?: string;
  code?: string;
};

async function verifyAdminRequest(
  req: Request,
  config: NonNullable<ReturnType<typeof getSupabaseServerConfig>>,
): Promise<VerifiedAdmin> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing admin session token' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing admin session token' };
  }

  let authUser: { id?: string; email?: string; email_confirmed_at?: string | null } | null = null;
  try {
    const authRes = await fetch(`${config.url}/auth/v1/user`, {
      headers: {
        apikey: config.authApiKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!authRes.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired session token' };
    }
    authUser = (await authRes.json()) as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
    };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify session with authentication service' };
  }

  if (!authUser?.id) {
    return { ok: false, status: 401, error: 'Invalid session user' };
  }

  // Check role in public.users using service role key
  let isAdminRole = false;
  try {
    const profileRes = await fetch(
      `${config.url}/rest/v1/users?id=eq.${encodeURIComponent(authUser.id)}&select=role&limit=1`,
      {
        headers: {
          apikey: config.serviceRoleKey,
          Authorization: `Bearer ${config.serviceRoleKey}`,
        },
      },
    );
    if (profileRes.ok) {
      const rows = (await profileRes.json()) as Array<{ role?: string | null }>;
      isAdminRole = rows[0]?.role === 'admin';
    }
  } catch {
    // Fall through to verified email check only if configured
  }

  const email = authUser.email ? authUser.email.trim().toLowerCase() : null;
  const isVerifiedAdminEmail =
    Boolean(email) &&
    Boolean(authUser.email_confirmed_at) &&
    getAdminEmails().has(email as string);

  if (!isAdminRole && !isVerifiedAdminEmail) {
    return { ok: false, status: 403, error: 'Admin access required' };
  }

  return { ok: true, userId: authUser.id, email };
}

function sanitizeShippingAddress(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      result[key] = value;
    }
  }
  return result;
}

async function fetchAllOrdersFromSupabase(
  config: NonNullable<ReturnType<typeof getSupabaseServerConfig>>,
) {
  const pageSize = 1000;
  const allRows: Record<string, unknown>[] = [];
  let from = 0;
  let useOrderBy = true;

  while (true) {
    const to = from + pageSize - 1;
    const orderQuery = useOrderBy ? '&order=created_at.desc' : '';
    const res = await fetch(`${config.url}/rest/v1/orders?select=*${orderQuery}`, {
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        Range: `${from}-${to}`,
        'Range-Unit': 'items',
        Prefer: 'count=exact',
      },
    });

    if (!res.ok) {
      if (useOrderBy && res.status === 400 && from === 0) {
        useOrderBy = false;
        continue;
      }
      const errText = await res.text();
      throw new Error(`Supabase orders read failed (${res.status}): ${errText.slice(0, 200)}`);
    }

    const batch = (await res.json()) as Record<string, unknown>[];
    allRows.push(...batch);

    const contentRange = res.headers.get('content-range') || '';
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const total = totalMatch ? Number(totalMatch[1]) : null;

    if (batch.length < pageSize) break;
    if (total !== null && allRows.length >= total) break;
    from += pageSize;
  }

  return allRows;
}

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

    const auth = await verifyAdminRequest(req, config);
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

    const auth = await verifyAdminRequest(req, config);
    if (!auth.ok) {
      return res.status(auth.status ?? 403).json({ error: auth.error ?? 'Admin access required' });
    }

    const orderId = String(req.params.id || '');
    if (!ORDER_ID_RE.test(orderId)) {
      return res.status(400).json({ error: 'Invalid order ID' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};

    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !ALLOWED_STATUSES.has(body.status)) {
        return res.status(400).json({ error: 'Invalid order status' });
      }
      patch.status = body.status;
    }

    if (body.total_amount !== undefined) {
      const total = Number(body.total_amount);
      if (!Number.isFinite(total) || total < 0) {
        return res.status(400).json({ error: 'Invalid total amount' });
      }
      patch.total_amount = total;
    }

    if (body.crypto_tx_hash !== undefined) {
      if (body.crypto_tx_hash === null) {
        patch.crypto_tx_hash = null;
      } else if (typeof body.crypto_tx_hash === 'string') {
        const trimmed = body.crypto_tx_hash.trim();
        if (trimmed.length > 256) {
          return res.status(400).json({ error: 'TXID is too long' });
        }
        patch.crypto_tx_hash = trimmed || null;
      } else {
        return res.status(400).json({ error: 'Invalid crypto_tx_hash' });
      }
    }

    if (body.shipping_address !== undefined) {
      const sanitized = sanitizeShippingAddress(body.shipping_address);
      if (!sanitized) {
        return res.status(400).json({ error: 'Invalid shipping_address' });
      }
      patch.shipping_address = sanitized;
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    try {
      const supaRes = await fetch(
        `${config.url}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`,
        {
          method: 'PATCH',
          headers: {
            apikey: config.serviceRoleKey,
            Authorization: `Bearer ${config.serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify(patch),
        },
      );
      if (!supaRes.ok) {
        const errText = await supaRes.text();
        return res.status(supaRes.status).json({ error: `Order update failed: ${errText.slice(0, 200)}` });
      }
      const rows = (await supaRes.json()) as Record<string, unknown>[];
      return res.status(200).json({ order: rows[0] ?? null });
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

    const auth = await verifyAdminRequest(req, config);
    if (!auth.ok) {
      return res.status(auth.status ?? 403).json({ error: auth.error ?? 'Admin access required' });
    }

    const orderId = String(req.params.id || '');
    if (!ORDER_ID_RE.test(orderId)) {
      return res.status(400).json({ error: 'Invalid order ID' });
    }

    try {
      const supaRes = await fetch(
        `${config.url}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: config.serviceRoleKey,
            Authorization: `Bearer ${config.serviceRoleKey}`,
          },
        },
      );
      if (!supaRes.ok) {
        const errText = await supaRes.text();
        return res.status(supaRes.status).json({ error: `Order delete failed: ${errText.slice(0, 200)}` });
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
