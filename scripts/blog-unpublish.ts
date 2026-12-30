import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env', override: false });

async function main() {
  const slug = (process.argv[2] || '').trim();
  if (!slug) {
    console.error('Usage: npm run blog:unpublish -- <slug>');
    process.exit(1);
  }

  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '').trim();
  if (!url || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }

  const res = await fetch(`${url}/rest/v1/blog_posts?slug=eq.${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) {
    throw new Error(`Delete failed (${res.status}): ${await res.text()}`);
  }

  if (existsSync('seo/topic-queue.json')) {
    const queue = JSON.parse(readFileSync('seo/topic-queue.json', 'utf8'));
    for (const t of queue.topics || []) {
      if (t.slug === slug) {
        t.status = 'archived';
        t.quarantineReasons = ['Unpublished manually via blog:unpublish'];
      }
    }
    writeFileSync('seo/topic-queue.json', JSON.stringify(queue, null, 2) + '\n', 'utf8');
  }

  console.log(
    `[blog:unpublish] Removed /blog/${slug} from Supabase and archived in seo/topic-queue.json. ` +
      'Add a 301 redirect in vercel.json if the URL had external links or search traffic.',
  );
}

main().catch((err) => {
  console.error('[blog:unpublish] Failed:', err);
  process.exit(1);
});
