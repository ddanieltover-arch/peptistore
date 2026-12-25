export const ALLOWED_ORDER_STATUSES = new Set([
  'pending',
  'processing',
  'paid',
  'shipped',
  'delivered',
  'canceled',
]);

export const ORDER_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export type SupabaseServerConfig = {
  url: string;
  serviceRoleKey: string;
  authApiKey: string;
};

export type VerifiedAdmin = {
  ok: boolean;
  userId?: string;
  email?: string | null;
  status?: number;
  error?: string;
};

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

export function getSupabaseServerConfig(): SupabaseServerConfig | null {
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
  const raw =
    process.env.ADMIN_EMAILS ||
    process.env.VITE_ADMIN_EMAILS ||
    'admin@researchpeptide.co.uk,peptistore3@gmail.com';
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function verifyAdminToken(
  authorizationHeader: string | string[] | undefined,
  config: SupabaseServerConfig,
): Promise<VerifiedAdmin> {
  const header = Array.isArray(authorizationHeader)
    ? authorizationHeader[0] || ''
    : authorizationHeader || '';
  if (!header.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing admin session token' };
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing admin session token' };
  }

  let authUser: {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    confirmed_at?: string | null;
  } | null = null;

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
      confirmed_at?: string | null;
    };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify session with authentication service' };
  }

  if (!authUser?.id) {
    return { ok: false, status: 401, error: 'Invalid session user' };
  }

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
      isAdminRole = String(rows[0]?.role || '').trim().toLowerCase() === 'admin';
    }
  } catch {
    // Fall through to verified email allowlist check
  }

  const email = authUser.email ? authUser.email.trim().toLowerCase() : null;
  const isVerifiedAdminEmail =
    Boolean(email) &&
    Boolean(authUser.email_confirmed_at || authUser.confirmed_at) &&
    getAdminEmails().has(email as string);

  if (!isAdminRole && !isVerifiedAdminEmail) {
    return { ok: false, status: 403, error: 'Admin access required' };
  }

  return { ok: true, userId: authUser.id, email };
}

export function sanitizeShippingAddress(raw: unknown): Record<string, unknown> | null {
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

export function buildOrderPatch(
  rawBody: unknown,
): { patch?: Record<string, unknown>; error?: string } {
  const body = (rawBody || {}) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !ALLOWED_ORDER_STATUSES.has(body.status)) {
      return { error: 'Invalid order status' };
    }
    patch.status = body.status;
  }

  if (body.total_amount !== undefined) {
    const total = Number(body.total_amount);
    if (!Number.isFinite(total) || total < 0) {
      return { error: 'Invalid total amount' };
    }
    patch.total_amount = total;
  }

  if (body.crypto_tx_hash !== undefined) {
    if (body.crypto_tx_hash === null) {
      patch.crypto_tx_hash = null;
    } else if (typeof body.crypto_tx_hash === 'string') {
      const trimmed = body.crypto_tx_hash.trim();
      if (trimmed.length > 256) {
        return { error: 'TXID is too long' };
      }
      patch.crypto_tx_hash = trimmed || null;
    } else {
      return { error: 'Invalid crypto_tx_hash' };
    }
  }

  if (body.shipping_address !== undefined) {
    const sanitized = sanitizeShippingAddress(body.shipping_address);
    if (!sanitized) {
      return { error: 'Invalid shipping_address' };
    }
    patch.shipping_address = sanitized;
  }

  if (Object.keys(patch).length === 0) {
    return { error: 'No valid fields to update' };
  }

  return { patch };
}

export async function fetchAllOrdersFromSupabase(config: SupabaseServerConfig) {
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

export async function updateOrderInSupabase(
  config: SupabaseServerConfig,
  orderId: string,
  patch: Record<string, unknown>,
) {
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
    return {
      ok: false as const,
      status: supaRes.status,
      error: `Order update failed: ${errText.slice(0, 200)}`,
    };
  }
  const rows = (await supaRes.json()) as Record<string, unknown>[];
  return { ok: true as const, order: rows[0] ?? null };
}

export async function deleteOrderInSupabase(
  config: SupabaseServerConfig,
  orderId: string,
) {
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
    return {
      ok: false as const,
      status: supaRes.status,
      error: `Order delete failed: ${errText.slice(0, 200)}`,
    };
  }
  return { ok: true as const };
}
