import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import type { Env } from '../../env';
import { hashPassword } from '../../utils/crypto';
import { issueSessionToken, sessionCookieName } from '../../utils/jwt';

type Role = 'ADMIN' | 'CLIENT';
type SlotType = 'INDIVIDUAL' | 'GROUP' | 'WALK';
type SlotStatus = 'OPEN' | 'CLOSED';
type ApptStatus = 'REQUESTED' | 'CONFIRMED' | 'REJECTED' | 'COMPLETED' | 'CANCELLED' | 'WITHDRAWN';
type PaymentStatus = 'PAID' | 'UNPAID' | 'CANCELLED';

type UserRow = { id: string; email: string; password_hash: string; role: Role; name: string; phone: string | null; avatar_key: string | null; must_change_password: number; is_active?: number; created_at: number; updated_at: number };
type DogRow = { id: string; owner_id: string; name: string };
type NoteRow = { id: string; appointment_id: string | null; dog_id: string | null };
type SlotRow = { id: string; admin_id: string; type: SlotType; start_at: number; end_at: number; capacity: number; status: SlotStatus; created_at: number; updated_at: number };
type ApptRow = { id: string; slot_id: string | null; client_id: string; dog_id: string | null; admin_id: string | null; type: SlotType; start_at: number; end_at: number; status: ApptStatus; payment_status: PaymentStatus; reminder_24h_sent_at: number | null; created_at: number; updated_at: number };
type BlogRow = { id: string; author_id: string; title: string; slug: string; excerpt: string | null; content: string; cover_image_key: string | null; status: 'DRAFT' | 'PUBLISHED'; published_at: number | null; fb_post_id: string | null; ig_post_id: string | null; social_error: string | null; created_at: number; updated_at: number };
type IntegrationRow = { id: string; provider: 'META'; enabled: number; page_id: string | null; instagram_user_id: string | null; access_token: string | null; updated_by_user_id: string | null; updated_at: number };

type DbState = { users: UserRow[]; dogs: DogRow[]; notes: NoteRow[]; slots: SlotRow[]; appointments: ApptRow[]; blog: BlogRow[]; integrations: IntegrationRow[] };

function nowSec() { return Math.floor(Date.now() / 1000); }
function norm(v: unknown) { return v instanceof Date ? Math.floor(v.getTime() / 1000) : v; }
function normalize(sql: string) { return sql.replace(/\s+/g, ' ').trim().toLowerCase(); }

function asRow(obj: object): Record<string, unknown> {
  const o = obj as Record<string, unknown>;
  const out: Record<string, unknown> = { ...o };
  for (const [k, v] of Object.entries(o)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    const snake = k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
    if (!(camel in out)) out[camel] = v;
    if (!(snake in out)) out[snake] = v;
  }
  return out;
}

function splitSelectColumns(selectPart: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let depth = 0;
  for (const ch of selectPart) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { cols.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) cols.push(cur.trim());
  return cols;
}

function extractSelectColumns(query: string): string[] | null {
  const m = query.replace(/\s+/g, ' ').match(/select\s+(.+?)\s+from\s/i);
  if (!m) return null;
  return splitSelectColumns(m[1] ?? '').map((col) => {
    const alias = col.match(/\bas\s+"?([a-zA-Z0-9_]+)"?\s*$/i);
    if (alias) return alias[1] ?? '';
    const parts = col.replace(/"/g, '').trim().split('.');
    return (parts[parts.length - 1] ?? '').trim();
  });
}

function pickColumn(row: Record<string, unknown>, col: string): unknown {
  if (col in row) return row[col];
  const snake = col.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
  const camel = col.replace(/_([a-z])/g, (_, x) => x.toUpperCase());
  if (snake in row) return row[snake];
  if (camel in row) return row[camel];
  const lower = col.toLowerCase();
  for (const [k, v] of Object.entries(row)) if (k.toLowerCase() === lower) return v;
  return undefined;
}

function rowsToObjects(query: string, rows: Record<string, unknown>[]): Record<string, unknown>[] {
  const cols = extractSelectColumns(query);
  return rows.map((r) => {
    const out: Record<string, unknown> = { ...asRow(r) };
    if (cols) {
      for (const c of cols) {
        const v = pickColumn(r, c);
        out[c] = v;
        const camel = c.replace(/_([a-z])/g, (_, x) => x.toUpperCase());
        const snake = c.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
        out[camel] = v;
        out[snake] = v;
      }
    }
    return out;
  });
}

function runSelect(query: string, args: unknown[], state: DbState): Record<string, unknown>[] {
  const q = normalize(query);

  if (q.startsWith('insert into appointments') && q.includes('returning id')) {
    const [id, clientId, dogId, slotId, duplicateClientId] = args.map((value) => value ?? null);
    const slot = state.slots.find((item) => item.id === String(slotId));
    if (!slot || slot.status !== 'OPEN') return [];
    const active = state.appointments.filter((item) => item.slot_id === slot.id && item.status !== 'CANCELLED' && item.status !== 'WITHDRAWN' && item.status !== 'REJECTED');
    if (active.length >= slot.capacity || active.some((item) => item.client_id === String(duplicateClientId))) return [];
    state.appointments.push({
      id: String(id),
      slot_id: slot.id,
      client_id: String(clientId),
      dog_id: dogId === null ? null : String(dogId),
      admin_id: slot.admin_id,
      type: slot.type,
      start_at: slot.start_at,
      end_at: slot.end_at,
      status: 'REQUESTED',
      payment_status: 'UNPAID',
      reminder_24h_sent_at: null,
      created_at: nowSec(),
      updated_at: nowSec(),
    });
    return [{ id: String(id) }];
  }

  if (q.includes('from "users"') && q.includes('where "users"."id" = ?')) return state.users.filter((u) => u.id === String(args[0])).map(asRow);
  if (q.includes('from "users"') && q.includes('"email" = ?')) return state.users.filter((u) => u.email === String(args[0])).map(asRow);
  if (q.includes('from "users"') && q.includes('"role" = ?')) return state.users.filter((u) => u.role === String(args[0])).map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, is_active: u.is_active ?? 1 }));
  if (q.includes('from "users"') && q.includes('limit ?')) {
    if (q.includes('"role" = ?')) return state.users.filter((u) => u.role === String(args[0])).slice(0, Number(args[1] ?? 1)).map((u) => ({ id: u.id }));
    return state.users.slice(0, Number(args[args.length - 1] ?? 1)).map(asRow);
  }

  if (q.includes('from "availability_slots"') && q.includes('where "availability_slots"."id" = ?')) return state.slots.filter((s) => s.id === String(args[0])).map(asRow);
  if (q.includes('from "availability_slots"') && q.includes('"availability_slots"."start_at" >= ?')) {
    const from = Number(args[0]); return state.slots.filter((s) => s.start_at >= from).map(asRow);
  }
  if (q.includes('from "availability_slots"')) return state.slots.map(asRow);

  if (q.includes('from "dogs"') && q.includes('"dogs"."id" = ?')) return state.dogs.filter((d) => d.id === String(args[0])).map(asRow);
  if (q.includes('from "dogs"') && q.includes('"owner_id" = ?')) return state.dogs.filter((d) => d.owner_id === String(args[0])).map(asRow);
  if (q.includes('from "consultation_notes"') && q.includes('"appointment_id" = ?')) return state.notes.filter((n) => n.appointment_id === String(args[0])).map(asRow);
  if (q.includes('from "consultation_notes"') && q.includes('"dog_id" = ?')) return state.notes.filter((n) => n.dog_id === String(args[0])).map(asRow);

  if (q.includes('count(') && q.includes('from "appointments"') && q.includes('"slot_id" = ?') && q.includes('"client_id" = ?')) {
    const slotId = String(args[0]); const clientId = String(args[1]);
    const value = state.appointments.filter((a) => a.slot_id === slotId && a.client_id === clientId && a.status !== 'CANCELLED' && a.status !== 'WITHDRAWN' && a.status !== 'REJECTED').length;
    return [{ value, 'count(*)': value }];
  }
  if (q.includes('count(') && q.includes('from "appointments"') && q.includes('"slot_id" = ?')) {
    const slotId = String(args[0]);
    const value = state.appointments.filter((a) => a.slot_id === slotId && a.status !== 'CANCELLED' && a.status !== 'WITHDRAWN' && a.status !== 'REJECTED').length;
    return [{ value, 'count(*)': value }];
  }
  if (q.includes('from "appointments"') && q.includes('"slot_id" = ?') && q.includes('"client_id" = ?') && !q.includes('count(')) {
    const slotId = String(args[0]); const clientId = String(args[1]);
    return state.appointments.filter((a) => a.slot_id === slotId && a.client_id === clientId && a.status !== 'CANCELLED' && a.status !== 'WITHDRAWN' && a.status !== 'REJECTED').map(asRow);
  }
  if (q.includes('from "appointments"') && q.includes('"slot_id" in (')) {
    const ids = args.map(String);
    return state.appointments.filter((a) => a.slot_id && ids.includes(a.slot_id)).map(asRow);
  }
  if (q.includes('from "appointments"') && q.includes('"appointments"."id" = ?')) return state.appointments.filter((a) => a.id === String(args[0])).map(asRow);
  if (q.includes('from "appointments"') && q.includes('"appointments"."client_id" = ?')) {
    const clientId = String(args[0]);
    const from = args.find((a) => typeof a === 'number') as number | undefined;
    return state.appointments.filter((a) => a.client_id === clientId && (from === undefined || a.start_at >= from)).map(asRow);
  }
  if (q.includes('from "appointments"') && q.includes('"appointments"."start_at" >= ?')) {
    const from = Number(args[0]); return state.appointments.filter((a) => a.start_at >= from).map(asRow);
  }
  if (q.includes('from "appointments"')) return state.appointments.map(asRow);

  if (q.includes('from "blog_posts"') && q.includes('where "blog_posts"."id" = ?')) return state.blog.filter((b) => b.id === String(args[0])).map(asRow);
  if (q.includes('from "blog_posts"') && q.includes('where "blog_posts"."slug" = ?')) return state.blog.filter((b) => b.slug === String(args[0])).map(asRow);
  if (q.includes('from "blog_posts"') && q.includes('where "blog_posts"."status" = ?')) return state.blog.filter((b) => b.status === String(args[0])).map(asRow);
  if (q.includes('from "blog_posts"')) return state.blog.map(asRow);

  if (q.includes('from "integration_settings"') && q.includes('"provider" = ?')) return state.integrations.filter((i) => i.provider === String(args[0])).map(asRow);
  if (q.includes('from "integration_settings"')) return state.integrations.map(asRow);

  return [];
}

function parseSetCols(q: string): string[] {
  const m = q.match(/set (.+?) where/);
  if (!m) return [];
  return [...(m[1] ?? '').matchAll(/"([a-z_]+)"\s*=\s*\?/g)].map((x) => x[1] ?? '');
}

function runMutation(query: string, args: unknown[], state: DbState) {
  const q = normalize(query);

  if (q.startsWith('insert into "users"')) {
    const existing = state.users.find((user) => user.email === String(args[1]));
    if (existing) {
      if (q.includes('on conflict')) return;
      throw new Error('UNIQUE constraint failed: users.email');
    }
    const [id, email, password_hash, role, name, must_change_password, is_active] = args;
    state.users.push({
      id: String(id),
      email: String(email),
      password_hash: String(password_hash),
      role: role as Role,
      name: String(name),
      phone: null,
      avatar_key: null,
      must_change_password: Number(must_change_password),
      is_active: Number(is_active),
      created_at: nowSec(),
      updated_at: nowSec(),
    });
    return;
  }

  if (q.startsWith('insert into "availability_slots"')) {
    const [id, admin_id, type, start_at, end_at, capacity, status, created_at, updated_at] = args as any[];
    state.slots.push({ id, admin_id, type, start_at: Number(norm(start_at)), end_at: Number(norm(end_at)), capacity: Number(capacity), status, created_at: Number(norm(created_at)), updated_at: Number(norm(updated_at)) });
    return;
  }
  if (q.startsWith('update "availability_slots" set')) {
    const id = String(args[args.length - 1]);
    const row = state.slots.find((s) => s.id === id);
    if (row) {
      const cols = parseSetCols(q);
      cols.forEach((col, i) => {
        const v = args[i];
        if (col === 'type') row.type = v as SlotType;
        else if (col === 'start_at') row.start_at = Number(norm(v));
        else if (col === 'end_at') row.end_at = Number(norm(v));
        else if (col === 'capacity') row.capacity = Number(v);
        else if (col === 'status') row.status = v as SlotStatus;
        else if (col === 'updated_at') row.updated_at = Number(norm(v));
      });
    }
    return;
  }
  if (q.startsWith('delete from "availability_slots"')) {
    state.slots = state.slots.filter((s) => s.id !== String(args[0]));
    return;
  }

  if (q.startsWith('insert into "appointments"')) {
    const [id, slot_id, client_id, dog_id, admin_id, type, start_at, end_at, status, payment_status, _rem, created_at, updated_at] = args as any[];
    state.appointments.push({ id, slot_id: slot_id ?? null, client_id, dog_id: dog_id ?? null, admin_id: admin_id ?? null, type, start_at: Number(norm(start_at)), end_at: Number(norm(end_at)), status, payment_status, reminder_24h_sent_at: null, created_at: Number(norm(created_at)), updated_at: Number(norm(updated_at)) });
    return;
  }
  if (q.startsWith('update "appointments" set')) {
    const id = String(args[args.length - 1]);
    const row = state.appointments.find((a) => a.id === id);
    if (row) {
      const cols = parseSetCols(q);
      cols.forEach((col, i) => {
        const v = args[i];
        if (col === 'dog_id') row.dog_id = (v as string | null) ?? null;
        else if (col === 'admin_id') row.admin_id = (v as string | null) ?? null;
        else if (col === 'status') row.status = v as ApptStatus;
        else if (col === 'payment_status') row.payment_status = v as PaymentStatus;
        else if (col === 'updated_at') row.updated_at = Number(norm(v));
      });
    }
    return;
  }

  if (q.startsWith('update "users" set')) {
    const id = String(args[args.length - 1]);
    const row = state.users.find((u) => u.id === id);
    if (row) {
      const cols = parseSetCols(q);
      cols.forEach((col, i) => {
        const v = args[i];
        if (col === 'email' || col === 'password_hash') (row as any)[col] = String(v);
        else if (col === 'must_change_password' || col === 'is_active') (row as any)[col] = Number(v);
        else if (col === 'updated_at') row.updated_at = Number(norm(v));
      });
    }
    return;
  }
  if (q.startsWith('delete from "consultation_notes"')) {
    state.notes = state.notes.filter((n) => n.id !== String(args[0]));
    return;
  }
  if (q.startsWith('delete from "appointments"')) {
    state.appointments = state.appointments.filter((a) => a.id !== String(args[0]));
    return;
  }
  if (q.startsWith('delete from "dogs"')) {
    state.dogs = state.dogs.filter((d) => d.id !== String(args[0]));
    return;
  }
  if (q.startsWith('delete from "users"')) {
    state.users = state.users.filter((u) => u.id !== String(args[0]));
    return;
  }
  if (q.startsWith('delete from "note_tasks"') || q.startsWith('delete from "push_subscriptions"')) return;

  if (q.startsWith('insert into "blog_posts"')) {
    const colsMatch = query.match(/\(([^)]+)\)\s*values/i);
    const cols = (colsMatch?.[1] ?? '').split(',').map((c) => c.trim().replace(/"/g, '').toLowerCase());
    const row: any = { id: '', author_id: '', title: '', slug: '', excerpt: null, content: '', cover_image_key: null, status: 'DRAFT', published_at: null, fb_post_id: null, ig_post_id: null, social_error: null, created_at: nowSec(), updated_at: nowSec() };
    cols.forEach((c, i) => { row[c] = norm(args[i]); });
    state.blog.push(row as BlogRow);
    return;
  }
  if (q.startsWith('update "blog_posts" set')) {
    const id = String(args[args.length - 1]);
    const row = state.blog.find((b) => b.id === id);
    if (row) {
      const cols = parseSetCols(q);
      cols.forEach((col, i) => {
        const v = args[i];
        if (col === 'updated_at' || col === 'published_at' || col === 'created_at') (row as any)[col] = v == null ? null : Number(norm(v));
        else if (col === 'title' || col === 'slug' || col === 'content' || col === 'status' || col === 'author_id') (row as any)[col] = String(v);
        else (row as any)[col] = (v as string | null) ?? null;
      });
    }
    return;
  }
  if (q.startsWith('delete from "blog_posts"')) {
    state.blog = state.blog.filter((b) => b.id !== String(args[0]));
    return;
  }

  if (q.startsWith('insert into "integration_settings"')) {
    const [id, provider, enabled, page_id, instagram_user_id, access_token, updated_by_user_id, updated_at] = args as any[];
    state.integrations.push({ id, provider, enabled: Number(enabled), page_id: page_id ?? null, instagram_user_id: instagram_user_id ?? null, access_token: access_token ?? null, updated_by_user_id: updated_by_user_id ?? null, updated_at: Number(norm(updated_at)) });
    return;
  }
  if (q.startsWith('update "integration_settings" set')) {
    const provider = String(args[args.length - 1]);
    const row = state.integrations.find((i) => i.provider === provider);
    if (row) {
      const cols = parseSetCols(q);
      cols.forEach((col, i) => {
        const v = args[i];
        if (col === 'enabled') row.enabled = Number(v);
        else if (col === 'page_id') row.page_id = (v as string | null) ?? null;
        else if (col === 'instagram_user_id') row.instagram_user_id = (v as string | null) ?? null;
        else if (col === 'access_token') row.access_token = (v as string | null) ?? null;
        else if (col === 'updated_by_user_id') row.updated_by_user_id = (v as string | null) ?? null;
        else if (col === 'updated_at') row.updated_at = Number(norm(v));
      });
    }
    return;
  }

  // ignore user inserts (bootstrap) etc.
}

function createFakeD1(state: DbState): D1Database {
  const prepare = (query: string) => {
    let args: unknown[] = [];
    const stmt = {
      sql: query,
      get args() { return args; },
      bind(...values: unknown[]) { args = values; return stmt; },
      async all() { return { results: rowsToObjects(query, runSelect(query, args, state)) }; },
      async first() { const rows = rowsToObjects(query, runSelect(query, args, state)); return rows[0] ?? null; },
      async run() { runMutation(query, args, state); return { success: true, meta: { changes: 1, last_row_id: 0 } }; },
      async raw() {
        const rows = runSelect(query, args, state);
        const cols = extractSelectColumns(query);
        if (!cols) return rows.map((r) => Object.values(r));
        return rows.map((r) => cols.map((c) => pickColumn(r as Record<string, unknown>, c)));
      },
    };
    return stmt as unknown as D1PreparedStatement;
  };
  return {
    prepare,
    dump: async () => new ArrayBuffer(0),
    batch: async (statements: unknown[]) => statements.map((statement) => {
      const bound = statement as { sql?: string; args?: unknown[] };
      if (bound.sql && bound.args) runMutation(bound.sql, bound.args, state);
      return { success: true, results: [] };
    }),
    exec: async () => ({ count: 0, duration: 0 }),
  } as unknown as D1Database;
}

function makeEnv(state: DbState): Env {
  return {
    DB: createFakeD1(state),
    FILES: { put: async () => {}, get: async () => null } as unknown as R2Bucket,
    JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
    APP_NAME_PL: 'Z Nutą Trufli',
    APP_NAME_EN: 'With a Truffle Note',
    META_GRAPH_VERSION: 'v21.0',
  } as unknown as Env;
}

function seedState(): DbState {
  const t = nowSec();
  return {
    users: [
      { id: 'admin-1', email: 'admin', password_hash: 'x', role: 'ADMIN', name: 'Admin', phone: null, avatar_key: null, must_change_password: 0, is_active: 1, created_at: t, updated_at: t },
      { id: 'client-1', email: 'client@example.com', password_hash: 'x', role: 'CLIENT', name: 'Kasia', phone: '500000000', avatar_key: null, must_change_password: 0, is_active: 1, created_at: t, updated_at: t },
    ],
    dogs: [],
    notes: [],
    slots: [],
    appointments: [],
    blog: [],
    integrations: [],
  };
}

async function authHeaders(env: Env, state: DbState, role: Role) {
  const user = state.users.find((u) => u.role === role)!;
  const token = await issueSessionToken(env, user.id, true);
  return { Cookie: `${sessionCookieName}=${token}`, 'Content-Type': 'application/json' };
}

describe('Admin pages API (slots/appointments/clients/blog/integrations)', () => {
  it('creates the bootstrap admin once when first API requests arrive concurrently', async () => {
    const state = seedState();
    state.users = state.users.filter((user) => user.role !== 'ADMIN');
    const env = makeEnv(state);
    const app = createApp();

    const responses = await Promise.all([
      app.fetch(new Request('http://localhost/api/health'), env),
      app.fetch(new Request('http://localhost/api/health'), env),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(state.users.filter((user) => user.email === 'admin@z-nuta-trufli.pl')).toHaveLength(1);
  });

  it('admin can create, list, patch and delete a slot', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const headers = await authHeaders(env, state, 'ADMIN');

    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();

    const createRes = await app.fetch(new Request('http://localhost/api/slots', {
      method: 'POST', headers, body: JSON.stringify({ type: 'INDIVIDUAL', startAt: start, endAt: end, capacity: 2, status: 'OPEN' }),
    }), env);
    expect(createRes.status).toBe(201);
    const created = await createRes.json<any>();
    expect(created.slot.type).toBe('INDIVIDUAL');
    expect(created.slot.capacity).toBe(2);

    const listRes = await app.fetch(new Request('http://localhost/api/slots', { headers }), env);
    const list = await listRes.json<any>();
    expect(list.slots).toHaveLength(1);

    const slotId = created.slot.id;
    const patchRes = await app.fetch(new Request(`http://localhost/api/slots/${slotId}`, {
      method: 'PATCH', headers, body: JSON.stringify({ capacity: 3, status: 'CLOSED' }),
    }), env);
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json<any>();
    expect(patched.slot.capacity).toBe(3);
    expect(patched.slot.status).toBe('CLOSED');

    const delRes = await app.fetch(new Request(`http://localhost/api/slots/${slotId}`, { method: 'DELETE', headers }), env);
    expect(delRes.status).toBe(200);
    expect(state.slots).toHaveLength(0);
  });

  it('rejects slot create with invalid range', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const headers = await authHeaders(env, state, 'ADMIN');
    const start = new Date(Date.now() + 7200_000).toISOString();
    const end = new Date(Date.now() + 3600_000).toISOString();
    const res = await app.fetch(new Request('http://localhost/api/slots', { method: 'POST', headers, body: JSON.stringify({ type: 'INDIVIDUAL', startAt: start, endAt: end, capacity: 1, status: 'OPEN' }) }), env);
    expect(res.status).toBe(400);
  });

  it('client can book an open slot and admin can update appointment status/payment', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const clientHeaders = await authHeaders(env, state, 'CLIENT');

    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();
    const slotRes = await app.fetch(new Request('http://localhost/api/slots', { method: 'POST', headers: adminHeaders, body: JSON.stringify({ type: 'GROUP', startAt: start, endAt: end, capacity: 2, status: 'OPEN' }) }), env);
    const slot = (await slotRes.json<any>()).slot;

    const bookRes = await app.fetch(new Request('http://localhost/api/appointments', { method: 'POST', headers: clientHeaders, body: JSON.stringify({ slotId: slot.id }) }), env);
    expect(bookRes.status).toBe(201);
    const booked = await bookRes.json<any>();
    expect(booked.appointment.status).toBe('REQUESTED');
    expect(booked.appointment.paymentStatus).toBe('UNPAID');

    const patchRes = await app.fetch(new Request(`http://localhost/api/admin/appointments/${booked.appointment.id}`, {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'COMPLETED', paymentStatus: 'PAID' }),
    }), env);
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json<any>();
    expect(patched.appointment.status).toBe('COMPLETED');
    expect(patched.appointment.paymentStatus).toBe('PAID');

    const listRes = await app.fetch(new Request('http://localhost/api/admin/appointments', { headers: adminHeaders }), env);
    const list = await listRes.json<any>();
    expect(list.appointments).toHaveLength(1);
  });

  it('admin appointments cannot be assigned a dog owned by another client', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const firstClientId = 'c0c44cc7-324a-4b2b-a8c0-20bbf4441111';
    const secondClientId = 'd1d55dd8-435b-4c3c-b9d1-31cc05552222';
    const dogId = 'e2e66ee9-546c-4d4d-80e2-42dd16663333';
    state.users.push(
      { ...state.users[1]!, id: firstClientId, email: 'first@example.com' },
      { ...state.users[1]!, id: secondClientId, email: 'second@example.com' },
    );
    state.dogs.push({ id: dogId, owner_id: secondClientId, name: 'Rex' });

    const startAt = new Date(Date.now() + 3600_000).toISOString();
    const endAt = new Date(Date.now() + 7200_000).toISOString();
    const createResponse = await app.fetch(new Request('http://localhost/api/admin/appointments', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ clientId: firstClientId, dogId, startAt, endAt }),
    }), env);
    expect(createResponse.status).toBe(404);
    expect(state.appointments).toHaveLength(0);

    state.appointments.push({
      id: 'appointment-1', slot_id: null, client_id: firstClientId, dog_id: null, admin_id: 'admin-1',
      type: 'INDIVIDUAL', start_at: nowSec() + 3600, end_at: nowSec() + 7200,
      status: 'CONFIRMED', payment_status: 'UNPAID', reminder_24h_sent_at: null,
      created_at: nowSec(), updated_at: nowSec(),
    });
    const updateResponse = await app.fetch(new Request('http://localhost/api/admin/appointments/appointment-1', {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ dogId }),
    }), env);
    expect(updateResponse.status).toBe(404);
    expect(state.appointments[0]!.dog_id).toBeNull();
  });

  it('admin clients endpoint returns only clients', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const headers = await authHeaders(env, state, 'ADMIN');
    const res = await app.fetch(new Request('http://localhost/api/admin/clients', { headers }), env);
    expect(res.status).toBe(200);
    const body = await res.json<any>();
    expect(body.users).toHaveLength(1);
    expect(body.users[0].name).toBe('Kasia');
    expect(body.users[0].email).toBe('client@example.com');
  });

  it('admin can create, update, publish and delete blog post', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const headers = await authHeaders(env, state, 'ADMIN');

    const createRes = await app.fetch(new Request('http://localhost/api/admin/blog', {
      method: 'POST', headers, body: JSON.stringify({ title: 'Mój wpis', excerpt: 'Krótko', content: 'Treść wpisu', coverImageKey: null }),
    }), env);
    expect(createRes.status).toBe(201);
    const created = await createRes.json<any>();
    expect(created.post.slug).toBe('moj-wpis');
    expect(created.post.status).toBe('DRAFT');

    const patchRes = await app.fetch(new Request(`http://localhost/api/admin/blog/${created.post.id}`, {
      method: 'PATCH', headers, body: JSON.stringify({ title: 'Nowy tytuł', excerpt: 'Nowa zajawka' }),
    }), env);
    expect(patchRes.status).toBe(200);
    const patched = await patchRes.json<any>();
    expect(patched.post.title).toBe('Nowy tytuł');
    expect(patched.post.slug).toBe('nowy-tytul');

    const publishRes = await app.fetch(new Request(`http://localhost/api/admin/blog/${created.post.id}/publish`, {
      method: 'POST', headers,
    }), env);
    expect(publishRes.status).toBe(200);
    const published = await publishRes.json<any>();
    expect(published.post.status).toBe('PUBLISHED');
    expect(state.blog[0]!.status).toBe('PUBLISHED');
    expect(state.blog[0]!.published_at == null).toBe(false);

    const listRes = await app.fetch(new Request('http://localhost/api/admin/blog', { headers }), env);
    const list = await listRes.json<any>();
    expect(list.posts).toHaveLength(1);

    const delRes = await app.fetch(new Request(`http://localhost/api/admin/blog/${created.post.id}`, { method: 'DELETE', headers }), env);
    expect(delRes.status).toBe(200);
    expect(state.blog).toHaveLength(0);
  });

  it('admin can read and update meta integration settings', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const headers = await authHeaders(env, state, 'ADMIN');

    const initialRes = await app.fetch(new Request('http://localhost/api/admin/integrations', { headers }), env);
    expect(initialRes.status).toBe(200);
    const initial = await initialRes.json<any>();
    expect(initial.meta.enabled).toBe(false);
    expect(initial.meta.hasAccessToken).toBe(false);

    const putRes = await app.fetch(new Request('http://localhost/api/admin/integrations/meta', {
      method: 'PUT', headers, body: JSON.stringify({ enabled: true, pageId: '123', instagramUserId: '456', accessToken: 'secret-token-xyz' }),
    }), env);
    expect(putRes.status).toBe(200);

    const afterRes = await app.fetch(new Request('http://localhost/api/admin/integrations', { headers }), env);
    const after = await afterRes.json<any>();
    expect(after.meta.enabled).toBe(true);
    expect(after.meta.pageId).toBe('123');
    expect(after.meta.instagramUserId).toBe('456');
    expect(after.meta.hasAccessToken).toBe(true);
    expect(after.meta.tokenTail).toBe('-xyz');
    expect(JSON.stringify(after)).not.toContain('secret-token-xyz');

    const put2 = await app.fetch(new Request('http://localhost/api/admin/integrations/meta', {
      method: 'PUT', headers, body: JSON.stringify({ enabled: false, pageId: '999', instagramUserId: null }),
    }), env);
    expect(put2.status).toBe(200);
    const after2 = await put2.json<any>();
    expect(after2.meta.enabled).toBe(false);
    expect(after2.meta.pageId).toBe('999');
    expect(after2.meta.hasAccessToken).toBe(true); // token preserved
  });

  it('client cannot access admin endpoints', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const headers = await authHeaders(env, state, 'CLIENT');

    const res1 = await app.fetch(new Request('http://localhost/api/admin/clients', { headers }), env);
    expect(res1.status).toBe(403);
    const res2 = await app.fetch(new Request('http://localhost/api/admin/blog', { headers }), env);
    expect(res2.status).toBe(403);
    const res3 = await app.fetch(new Request('http://localhost/api/admin/integrations', { headers }), env);
    expect(res3.status).toBe(403);
  });

  it('rejection frees a place and lets another client book the slot', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const firstClientHeaders = await authHeaders(env, state, 'CLIENT');
    const secondClient = { ...state.users[1]!, id: 'client-2', email: 'second@example.com', name: 'Druga' };
    state.users.push(secondClient);
    const secondToken = await issueSessionToken(env, secondClient.id, true);
    const secondClientHeaders = { Cookie: `${sessionCookieName}=${secondToken}`, 'Content-Type': 'application/json' };

    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();
    const slotResponse = await app.fetch(new Request('http://localhost/api/slots', {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ startAt: start, endAt: end, capacity: 1 }),
    }), env);
    const slot = (await slotResponse.json<any>()).slot;
    const firstBooking = await app.fetch(new Request('http://localhost/api/appointments', {
      method: 'POST', headers: firstClientHeaders, body: JSON.stringify({ slotId: slot.id }),
    }), env);
    const appointmentId = (await firstBooking.json<any>()).appointment.id as string;

    const rejectResponse = await app.fetch(new Request(`http://localhost/api/admin/appointments/${appointmentId}`, {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'REJECTED' }),
    }), env);
    expect(rejectResponse.status).toBe(200);
    expect((await rejectResponse.json<any>()).appointment.status).toBe('REJECTED');

    const secondBooking = await app.fetch(new Request('http://localhost/api/appointments', {
      method: 'POST', headers: secondClientHeaders, body: JSON.stringify({ slotId: slot.id }),
    }), env);
    expect(secondBooking.status).toBe(201);

    const slotResponseAfter = await app.fetch(new Request('http://localhost/api/slots', { headers: adminHeaders }), env);
    const updatedSlot = (await slotResponseAfter.json<any>()).slots[0];
    expect(updatedSlot.bookedCount).toBe(1);
    expect(updatedSlot.available).toBe(0);
    expect(updatedSlot.participants.map((participant: { status: string }) => participant.status)).toEqual(['REJECTED', 'REQUESTED']);
  });

  it('does not exceed slot capacity for concurrent booking attempts', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const firstClientHeaders = await authHeaders(env, state, 'CLIENT');
    const secondClient = { ...state.users[1]!, id: 'client-2', email: 'second@example.com', name: 'Druga' };
    state.users.push(secondClient);
    const secondToken = await issueSessionToken(env, secondClient.id, true);
    const secondClientHeaders = { Cookie: `${sessionCookieName}=${secondToken}`, 'Content-Type': 'application/json' };

    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();
    const slotResponse = await app.fetch(new Request('http://localhost/api/slots', {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ startAt: start, endAt: end, capacity: 1 }),
    }), env);
    const slot = (await slotResponse.json<any>()).slot;

    const book = (headers: Record<string, string>) => app.fetch(new Request('http://localhost/api/appointments', {
      method: 'POST', headers, body: JSON.stringify({ slotId: slot.id }),
    }), env);
    const responses = await Promise.all([book(firstClientHeaders), book(secondClientHeaders)]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(state.appointments.filter((appointment) => appointment.slot_id === slot.id)).toHaveLength(1);
  });

  it('allows booking a slot that has already started', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const clientHeaders = await authHeaders(env, state, 'CLIENT');
    const start = new Date(Date.now() - 30 * 60_000).toISOString();
    const end = new Date(Date.now() + 30 * 60_000).toISOString();

    const slotRes = await app.fetch(new Request('http://localhost/api/slots', {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ startAt: start, endAt: end, capacity: 1 }),
    }), env);
    expect(slotRes.status).toBe(201);
    const slot = (await slotRes.json<any>()).slot;
    const bookRes = await app.fetch(new Request('http://localhost/api/appointments', {
      method: 'POST', headers: clientHeaders, body: JSON.stringify({ slotId: slot.id }),
    }), env);
    expect(bookRes.status).toBe(201);
    expect((await bookRes.json<any>()).appointment.status).toBe('REQUESTED');
  });

  it('withdrawal frees a place and is reflected in slot occupancy', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const clientHeaders = await authHeaders(env, state, 'CLIENT');
    const second = { ...state.users[1]!, id: 'client-2', email: 'second@example.com', name: 'Druga' };
    state.users.push(second);
    const secondToken = await issueSessionToken(env, second.id, true);
    const secondHeaders = { Cookie: `${sessionCookieName}=${secondToken}`, 'Content-Type': 'application/json' };

    const start = new Date(Date.now() + 3600_000).toISOString();
    const end = new Date(Date.now() + 7200_000).toISOString();
    const slotRes = await app.fetch(new Request('http://localhost/api/slots', {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ startAt: start, endAt: end, capacity: 1 }),
    }), env);
    const slot = (await slotRes.json<any>()).slot;
    const book = (headers: Record<string, string>) => app.fetch(new Request('http://localhost/api/appointments', {
      method: 'POST', headers, body: JSON.stringify({ slotId: slot.id }),
    }), env);

    const first = await book(clientHeaders);
    expect(first.status).toBe(201);
    const appointmentId = (await first.json<any>()).appointment.id as string;
    expect((await book(secondHeaders)).status).toBe(409);

    const withdrawRes = await app.fetch(new Request(`http://localhost/api/appointments/${appointmentId}/withdraw`, {
      method: 'PATCH', headers: clientHeaders,
    }), env);
    expect(withdrawRes.status).toBe(200);
    expect((await book(secondHeaders)).status).toBe(201);
    expect((await app.fetch(new Request(`http://localhost/api/appointments/${appointmentId}/withdraw`, {
      method: 'PATCH', headers: clientHeaders,
    }), env)).status).toBe(409);

    const adminSlots = await app.fetch(new Request('http://localhost/api/slots', { headers: adminHeaders }), env);
    const adminSlot = (await adminSlots.json<any>()).slots[0];
    expect(adminSlot.bookedCount).toBe(1);
    expect(adminSlot.available).toBe(0);
    expect(adminSlot.participants).toEqual([
      { clientId: 'client-1', status: 'WITHDRAWN' },
      { clientId: second.id, status: 'REQUESTED' },
    ]);

    const clientSlots = await app.fetch(new Request('http://localhost/api/slots', { headers: clientHeaders }), env);
    const clientSlot = (await clientSlots.json<any>()).slots[0];
    expect(clientSlot.mineStatus).toBe('WITHDRAWN');
    expect(clientSlot.participants).toBeUndefined();
  });

  it('rejects inactive users on login and enforces the password policy', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const password = 'OldPass1';
    state.users[1]!.password_hash = await hashPassword(password);
    const login = () => app.fetch(new Request('http://localhost/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'client@example.com', password }),
    }), env);

    expect((await login()).status).toBe(200);
    const clientHeaders = await authHeaders(env, state, 'CLIENT');
    state.users[1]!.is_active = 0;
    expect((await login()).status).toBe(401);
    expect((await app.fetch(new Request('http://localhost/api/auth/me', { headers: clientHeaders }), env)).status).toBe(401);
    state.users[1]!.is_active = 1;

    const change = (newPassword: string) => app.fetch(new Request('http://localhost/api/auth/change-password', {
      method: 'POST', headers: clientHeaders,
      body: JSON.stringify({ currentPassword: password, newPassword }),
    }), env);
    expect((await change('weakpassword')).status).toBe(400);
    expect((await change('nouppercase1')).status).toBe(400);
    expect((await change('NOLOWERCASE')).status).toBe(400);
    expect((await change('StrongPass2')).status).toBe(200);
  });

  it('admin can deactivate, activate and delete a client together with related data', async () => {
    const state = seedState();
    const env = makeEnv(state);
    const app = createApp();
    const adminHeaders = await authHeaders(env, state, 'ADMIN');
    const t = nowSec();
    state.appointments.push({ id: 'appt-1', slot_id: null, client_id: 'client-1', dog_id: null, admin_id: 'admin-1', type: 'INDIVIDUAL', start_at: t, end_at: t + 60, status: 'REQUESTED', payment_status: 'UNPAID', reminder_24h_sent_at: null, created_at: t, updated_at: t });
    state.dogs.push({ id: 'dog-1', owner_id: 'client-1', name: 'Rex' });
    state.notes.push({ id: 'note-1', appointment_id: 'appt-1', dog_id: 'dog-1' });

    const action = (userAction: string) => app.fetch(new Request('http://localhost/api/admin/users/client-1', {
      method: 'PUT', headers: adminHeaders, body: JSON.stringify({ action: userAction }),
    }), env);
    const clients = async () => (await (await app.fetch(new Request('http://localhost/api/admin/clients', { headers: adminHeaders }), env)).json<any>()).users[0];

    expect((await action('deactivate')).status).toBe(200);
    expect((await clients()).isActive).toBe(false);
    expect((await action('activate')).status).toBe(200);
    expect((await clients()).isActive).toBe(true);
    expect((await action('delete')).status).toBe(200);
    expect(state.users.some((u) => u.id === 'client-1')).toBe(false);
    expect(state.appointments).toHaveLength(0);
    expect(state.dogs).toHaveLength(0);
    expect(state.notes).toHaveLength(0);
  });
});
