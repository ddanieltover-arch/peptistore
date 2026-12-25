import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { referenceSeedCategories, referenceSeedProducts } from './data/seedCatalog';
import { slugifyProductName } from './lib/productUrl';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

type Row = Record<string, any>;

function createSeededTables(): Record<string, Row[]> {
  const now = new Date().toISOString();
  const products: Row[] = referenceSeedProducts.map((product, index) => {
    const slug = slugifyProductName(product.title);
    const baseTime = new Date(Date.now() - index * 60_000).toISOString();
    return {
      id: `seed-${slug}`,
      slug,
      title: product.title,
      description: product.description,
      price: product.price,
      compare_at_price: product.compareAtPrice ?? null,
      inventory: product.inventory,
      categories: product.categories,
      specifications: product.specifications,
      images: product.image ? [product.image] : [],
      rating: product.rating,
      review_count: product.reviewCount,
      variants: (product.variants || []).map((variant, vIndex) => ({
        variation_id: `${slug}-${vIndex + 1}`,
        display_name: variant.name,
        name: variant.name,
        display_price: variant.price,
        price: variant.price,
        attributes: { Size: variant.name },
      })),
      created_at: baseTime,
    };
  });

  const categories: Row[] = referenceSeedCategories.map((category, index) => ({
    id: `cat-${category.slug}`,
    name: category.name,
    slug: category.slug,
    description: category.description,
    created_at: now,
    sort_order: index,
  }));

  return {
    products,
    categories,
    blog_posts: [],
    reviews: [],
    orders: [],
    wishlist: [],
    users: [],
  };
}

function matchesIlike(value: unknown, pattern: string): boolean {
  const text = String(value ?? '').toLowerCase();
  const needle = String(pattern ?? '').replace(/^%+|%+$/g, '').toLowerCase();
  if (!needle) return true;
  if (pattern.startsWith('%') && pattern.endsWith('%')) return text.includes(needle);
  if (pattern.startsWith('%')) return text.endsWith(needle);
  if (pattern.endsWith('%')) return text.startsWith(needle);
  return text === needle;
}

function createInMemorySupabase(): SupabaseClient {
  const tables = createSeededTables();
  let seq = 1;

  const makeBuilder = (tableName: string) => {
    let op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
    let payload: Row | Row[] | null = null;
    const filters: Array<(row: Row) => boolean> = [];
    let orderBy: { column: string; ascending: boolean } | null = null;
    let limitCount: number | null = null;
    let mode: 'many' | 'single' | 'maybeSingle' = 'many';

    const getTable = (): Row[] => {
      if (!tables[tableName]) tables[tableName] = [];
      return tables[tableName];
    };

    const execute = (): { data: any; error: null } => {
      const table = getTable();
      let result: Row[] = [];

      if (op === 'select') {
        result = table.filter((row) => filters.every((fn) => fn(row)));
      } else if (op === 'insert') {
        const rows = Array.isArray(payload) ? payload : payload ? [payload] : [];
        const inserted = rows.map((row) => ({
          id: row.id ?? `mock-${tableName}-${seq++}`,
          created_at: row.created_at ?? new Date().toISOString(),
          ...row,
        }));
        table.unshift(...inserted);
        result = inserted;
      } else if (op === 'upsert') {
        const rows = Array.isArray(payload) ? payload : payload ? [payload] : [];
        const upserted: Row[] = [];
        for (const raw of rows) {
          const id = raw.id ?? (raw.title ? `seed-${slugifyProductName(String(raw.title))}` : `mock-${tableName}-${seq++}`);
          const idx = table.findIndex((item) => item.id === id);
          const merged = {
            id,
            created_at: raw.created_at ?? new Date().toISOString(),
            ...raw,
          };
          if (idx >= 0) table[idx] = { ...table[idx], ...merged };
          else table.push(merged);
          upserted.push(merged);
        }
        result = upserted;
      } else if (op === 'update') {
        const patch = (payload || {}) as Row;
        for (let i = 0; i < table.length; i++) {
          if (filters.every((fn) => fn(table[i]))) {
            table[i] = { ...table[i], ...patch };
            result.push(table[i]);
          }
        }
      } else if (op === 'delete') {
        const remaining: Row[] = [];
        for (const row of table) {
          if (filters.every((fn) => fn(row))) result.push(row);
          else remaining.push(row);
        }
        tables[tableName] = remaining;
      }

      if (orderBy) {
        const { column, ascending } = orderBy;
        result = [...result].sort((a, b) => {
          const av = a[column];
          const bv = b[column];
          if (av === bv) return 0;
          if (av == null) return 1;
          if (bv == null) return -1;
          return (av < bv ? -1 : 1) * (ascending ? 1 : -1);
        });
      }

      if (limitCount !== null) {
        result = result.slice(0, limitCount);
      }

      if (mode === 'single' || mode === 'maybeSingle') {
        return { data: result[0] ?? null, error: null };
      }

      return { data: result, error: null };
    };

    const builder: any = {
      select(_columns?: string) {
        if (op === 'select') op = 'select';
        return builder;
      },
      insert(values: Row | Row[]) {
        op = 'insert';
        payload = values;
        return builder;
      },
      upsert(values: Row | Row[]) {
        op = 'upsert';
        payload = values;
        return builder;
      },
      update(values: Row) {
        op = 'update';
        payload = values;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push((row) => String(row[column]) === String(value));
        return builder;
      },
      neq(column: string, value: unknown) {
        filters.push((row) => String(row[column]) !== String(value));
        return builder;
      },
      in(column: string, values: unknown[]) {
        const set = new Set((values || []).map((v) => String(v)));
        filters.push((row) => set.has(String(row[column])));
        return builder;
      },
      ilike(column: string, pattern: string) {
        filters.push((row) => matchesIlike(row[column], pattern));
        return builder;
      },
      match(query: Record<string, unknown>) {
        filters.push((row) =>
          Object.entries(query).every(([k, v]) => String(row[k]) === String(v)),
        );
        return builder;
      },
      order(column: string, options?: { ascending?: boolean }) {
        orderBy = { column, ascending: options?.ascending !== false };
        return builder;
      },
      limit(count: number) {
        limitCount = count;
        return builder;
      },
      single() {
        mode = 'single';
        return builder;
      },
      maybeSingle() {
        mode = 'maybeSingle';
        return builder;
      },
      then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
      catch(onrejected?: (reason: any) => any) {
        return Promise.resolve(execute()).catch(onrejected);
      },
    };

    return builder;
  };

  const authError = { message: 'Authentication requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.' };

  return {
    from: (table: string) => makeBuilder(table),
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({ error: null }),
      signUp: async () => ({ data: { user: null, session: null }, error: authError }),
      signInWithPassword: async () => ({ data: { user: null, session: null }, error: authError }),
      signInWithOAuth: async () => ({ data: { provider: null, url: null }, error: authError }),
    },
  } as unknown as SupabaseClient;
}

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[AI Studio] Supabase env vars not configured — using in-memory catalog stub.');
}

export const supabase: SupabaseClient =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: true,
        },
      })
    : createInMemorySupabase();

