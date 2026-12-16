import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { AppEnv } from './env';
import { ensureBootstrapAdmin } from './services/bootstrap';
import { adminUserRoutes } from './routes/admin';
import { adminAppointmentRoutes, appointmentRoutes } from './routes/appointments';
import { authRoutes } from './routes/auth';
import { adminBlogRoutes, blogRoutes } from './routes/blog';
import { dogRoutes } from './routes/dogs';
import { galleryRoutes } from './routes/gallery';
import { integrationRoutes } from './routes/integrations';
import { meRoutes } from './routes/me';
import { noteRoutes } from './routes/notes';
import { pushRoutes } from './routes/push';
import { slotRoutes } from './routes/slots';
import { uploadRoutes } from './routes/uploads';

export function createApp() {
  const app = new Hono<AppEnv>();

  app.onError((error, c) => {
    console.error('[api] unhandled error', error);
    return c.json({ error: 'INTERNAL_ERROR' }, 500);
  });

  app.use('/api/*', cors());
  app.use('/api/*', async (c, next) => {
    await ensureBootstrapAdmin(c.env.DB);
    await next();
  });

  app.get('/api/health', (c) =>
    c.json({
      name: c.env.APP_NAME_PL ?? 'Z Nutą Trufli',
      status: 'ok',
    }),
  );

  app.route('/api/auth', authRoutes);
  app.route('/api/me', meRoutes);
  app.route('/api/dogs', dogRoutes);
  app.route('/api/appointments', appointmentRoutes);
  app.route('/api/admin/appointments', adminAppointmentRoutes);
  app.route('/api/slots', slotRoutes);
  app.route('/api/admin/slots', slotRoutes);
  app.route('/api', noteRoutes);
  app.route('/api', galleryRoutes);
  app.route('/api/uploads', uploadRoutes);
  app.route('/api/blog', blogRoutes);
  app.route('/api/admin/blog', adminBlogRoutes);
  app.route('/api/admin/integrations', integrationRoutes);
  app.route('/api/admin', adminUserRoutes);
  app.route('/api/push', pushRoutes);

  return app;
}

export default createApp();
