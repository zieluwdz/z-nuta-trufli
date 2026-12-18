import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['ADMIN', 'CLIENT'] }).notNull().default('CLIENT'),
  name: text('name').notNull(),
  phone: text('phone'),
  avatarKey: text('avatar_key'),
  mustChangePassword: integer('must_change_password', { mode: 'boolean' }).notNull().default(false),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export const dogs = sqliteTable(
  'dogs',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    breed: text('breed'),
    birthDate: text('birth_date'),
    weightKg: real('weight_kg'),
    avatarKey: text('avatar_key'),
    behaviorIssues: text('behavior_issues'),
    tagsJson: text('tags_json').notNull().default('[]'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [index('dogs_owner_idx').on(table.ownerId)],
);

export const surveys = sqliteTable(
  'surveys',
  {
    id: text('id').primaryKey(),
    dogId: text('dog_id')
      .notNull()
      .references(() => dogs.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    answersJson: text('answers_json').notNull().default('{}'),
    completedAt: integer('completed_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [uniqueIndex('surveys_dog_idx').on(table.dogId)],
);

export const availabilitySlots = sqliteTable(
  'availability_slots',
  {
    id: text('id').primaryKey(),
    adminId: text('admin_id')
      .notNull()
      .references(() => users.id),
    type: text('type', { enum: ['INDIVIDUAL', 'GROUP', 'WALK'] }).notNull().default('INDIVIDUAL'),
    startAt: integer('start_at', { mode: 'timestamp' }).notNull(),
    endAt: integer('end_at', { mode: 'timestamp' }).notNull(),
    capacity: integer('capacity').notNull().default(1),
    status: text('status', { enum: ['OPEN', 'CLOSED'] }).notNull().default('OPEN'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [index('slots_start_idx').on(table.startAt)],
);

export const appointments = sqliteTable(
  'appointments',
  {
    id: text('id').primaryKey(),
    slotId: text('slot_id').references(() => availabilitySlots.id, { onDelete: 'set null' }),
    clientId: text('client_id')
      .notNull()
      .references(() => users.id),
    dogId: text('dog_id').references(() => dogs.id, { onDelete: 'set null' }),
    adminId: text('admin_id').references(() => users.id),
    type: text('type', { enum: ['INDIVIDUAL', 'GROUP', 'WALK'] }).notNull().default('INDIVIDUAL'),
    startAt: integer('start_at', { mode: 'timestamp' }).notNull(),
    endAt: integer('end_at', { mode: 'timestamp' }).notNull(),
    status: text('status', { enum: ['REQUESTED', 'CONFIRMED', 'REJECTED', 'COMPLETED', 'CANCELLED', 'WITHDRAWN'] })
      .notNull()
      .default('REQUESTED'),
    paymentStatus: text('payment_status', { enum: ['PAID', 'UNPAID', 'CANCELLED'] })
      .notNull()
      .default('UNPAID'),
    reminder24hSentAt: integer('reminder_24h_sent_at', { mode: 'timestamp' }),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [
    index('appointments_client_start_idx').on(table.clientId, table.startAt),
    index('appointments_start_idx').on(table.startAt),
  ],
);

export const consultationNotes = sqliteTable(
  'consultation_notes',
  {
    id: text('id').primaryKey(),
    appointmentId: text('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    dogId: text('dog_id').references(() => dogs.id, { onDelete: 'cascade' }),
    adminId: text('admin_id')
      .notNull()
      .references(() => users.id),
    summary: text('summary').notNull().default(''),
    recommendations: text('recommendations').notNull().default(''),
    visibleToClient: integer('visible_to_client', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [index('notes_appointment_idx').on(table.appointmentId)],
);

export const noteTasks = sqliteTable(
  'note_tasks',
  {
    id: text('id').primaryKey(),
    noteId: text('note_id')
      .notNull()
      .references(() => consultationNotes.id, { onDelete: 'cascade' }),
    description: text('description').notNull(),
    isDone: integer('is_done', { mode: 'boolean' }).notNull().default(false),
    doneAt: integer('done_at', { mode: 'timestamp' }),
    doneByUserId: text('done_by_user_id').references(() => users.id),
  },
  (table) => [index('tasks_note_idx').on(table.noteId)],
);

export const progressMedia = sqliteTable(
  'progress_media',
  {
    id: text('id').primaryKey(),
    dogId: text('dog_id')
      .notNull()
      .references(() => dogs.id, { onDelete: 'cascade' }),
    uploadedByUserId: text('uploaded_by_user_id')
      .notNull()
      .references(() => users.id),
    storageKey: text('r2_key').notNull(),
    mimeType: text('mime_type').notNull(),
    caption: text('caption'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [index('media_dog_idx').on(table.dogId)],
);

export const blogPosts = sqliteTable(
  'blog_posts',
  {
    id: text('id').primaryKey(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    slug: text('slug').notNull().unique(),
    excerpt: text('excerpt'),
    content: text('content').notNull(),
    coverImageKey: text('cover_image_key'),
    status: text('status', { enum: ['DRAFT', 'PUBLISHED'] }).notNull().default('DRAFT'),
    publishedAt: integer('published_at', { mode: 'timestamp' }),
    fbPostId: text('fb_post_id'),
    igPostId: text('ig_post_id'),
    socialError: text('social_error'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [index('blog_status_idx').on(table.status)],
);

export const pushSubscriptions = sqliteTable(
  'push_subscriptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
    lastSeenAt: integer('last_seen_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
  },
  (table) => [index('push_user_idx').on(table.userId)],
);

export const integrationSettings = sqliteTable('integration_settings', {
  id: text('id').primaryKey(),
  provider: text('provider', { enum: ['META'] }).notNull().unique(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  pageId: text('page_id'),
  instagramUserId: text('instagram_user_id'),
  accessToken: text('access_token'),
  updatedByUserId: text('updated_by_user_id').references(() => users.id),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull().default(sql`(unixepoch())`),
});

export type User = typeof users.$inferSelect;
export type Dog = typeof dogs.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type BlogPost = typeof blogPosts.$inferSelect;
