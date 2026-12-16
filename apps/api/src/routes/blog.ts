import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { blogPosts } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { publishPostToMeta } from '../services/meta';
import { newId } from '../utils/crypto';
import { slugify } from '../utils/slug';

const createSchema = z.object({
  title: z.string().min(1).max(200),
  excerpt: z.string().max(500).nullable().optional(),
  content: z.string().min(1),
  coverImageKey: z.string().max(512).nullable().optional(),
});

const updateSchema = createSchema.partial().strict();

export const blogRoutes = new Hono<AppEnv>();
export const adminBlogRoutes = new Hono<AppEnv>();

blogRoutes.get('/', async (c) => {
  const posts = await createDb(c.env.DB)
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.status, 'PUBLISHED'))
    .orderBy(desc(blogPosts.publishedAt))
    .all();
  return c.json({ posts });
});

blogRoutes.get('/:slug', async (c) => {
  const [post] = await createDb(c.env.DB)
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.slug, c.req.param('slug')))
    .limit(1);
  if (!post || post.status !== 'PUBLISHED') return c.json({ error: 'NOT_FOUND' }, 404);
  return c.json({ post });
});

adminBlogRoutes.use('/*', requireAuth, requireAdmin);

adminBlogRoutes.get('/', async (c) => {
  const posts = await createDb(c.env.DB).select().from(blogPosts).orderBy(desc(blogPosts.createdAt)).all();
  return c.json({ posts });
});

adminBlogRoutes.post('/', async (c) => {
  const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const id = newId();
  await createDb(c.env.DB).insert(blogPosts).values({
    id,
    authorId: c.get('user').id,
    title: parsed.data.title,
    slug: slugify(parsed.data.title),
    excerpt: parsed.data.excerpt?.trim() ?? null,
    content: parsed.data.content,
    coverImageKey: parsed.data.coverImageKey ?? null,
    status: 'DRAFT',
  });

  const [post] = await createDb(c.env.DB).select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
  return c.json({ post }, 201);
});

adminBlogRoutes.patch('/:id', async (c) => {
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [existing] = await db.select().from(blogPosts).where(eq(blogPosts.id, c.req.param('id'))).limit(1);
  if (!existing) return c.json({ error: 'NOT_FOUND' }, 404);

  const set: Partial<typeof blogPosts.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.title !== undefined) {
    set.title = parsed.data.title;
    set.slug = slugify(parsed.data.title);
  }
  if (parsed.data.excerpt !== undefined) set.excerpt = parsed.data.excerpt?.trim() ?? null;
  if (parsed.data.content !== undefined) set.content = parsed.data.content;
  if (parsed.data.coverImageKey !== undefined) set.coverImageKey = parsed.data.coverImageKey;

  await db.update(blogPosts).set(set).where(eq(blogPosts.id, existing.id));
  const [updated] = await db.select().from(blogPosts).where(eq(blogPosts.id, existing.id)).limit(1);
  return c.json({ post: updated });
});

adminBlogRoutes.post('/:id/publish', async (c) => {
  const db = createDb(c.env.DB);
  const [post] = await db.select().from(blogPosts).where(eq(blogPosts.id, c.req.param('id'))).limit(1);
  if (!post) return c.json({ error: 'NOT_FOUND' }, 404);

  const publishedAt = post.publishedAt ?? new Date();
  await db
    .update(blogPosts)
    .set({ status: 'PUBLISHED', publishedAt, updatedAt: new Date() })
    .where(eq(blogPosts.id, post.id));

  const [updated] = await db.select().from(blogPosts).where(eq(blogPosts.id, post.id)).limit(1);
  const meta = await publishPostToMeta(c.env, new URL(c.req.url).origin, updated!);

  if (meta.attempted) {
    await db
      .update(blogPosts)
      .set({
        fbPostId: meta.fbPostId ?? null,
        igPostId: meta.igPostId ?? null,
        socialError: meta.error ?? null,
      })
      .where(eq(blogPosts.id, post.id));
  }

  const [final] = await db.select().from(blogPosts).where(eq(blogPosts.id, post.id)).limit(1);
  return c.json({ post: final, social: meta });
});

adminBlogRoutes.delete('/:id', async (c) => {
  const db = createDb(c.env.DB);
  const [existing] = await db.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.id, c.req.param('id'))).limit(1);
  if (!existing) return c.json({ error: 'NOT_FOUND' }, 404);
  await db.delete(blogPosts).where(eq(blogPosts.id, existing.id));
  return c.json({ ok: true });
});
