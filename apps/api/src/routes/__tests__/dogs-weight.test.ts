import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import type { Env } from '../../env';
import { issueSessionToken, sessionCookieName } from '../../utils/jwt';

type UserRow = Record<string, unknown>;
type DogRow = Record<string, unknown>;
type State = { users: UserRow[]; dogs: DogRow[] };

function normalize(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim().toLowerCase();
}

function withAliases(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const [key, value] of Object.entries(row)) {
    const camel = key.replace(/_([a-z])/g, (_, c) => (c ?? '').toUpperCase());
    const snake = key.replace(/[A-Z]/g, (m) => `_${(m ?? '').toLowerCase()}`);
    if (!(camel in out)) out[camel] = value;
    if (!(snake in out)) out[snake] = value;
  }
  return out;
}

function selectColumns(query: string): string[] | null {
  const match = query.replace(/\s+/g, ' ').match(/select\s+(.+?)\s+from\s/i);
  if (!match || (match[1] ?? '').includes('(')) return null;
  return (match[1] ?? '').split(',').map((col) => col.replace(/"/g, '').trim().split('.').pop() ?? '');
}

function pick(row: Record<string, unknown>, col: string): unknown {
  return withAliases(row)[col];
}

function queryRows(query: string, args: unknown[], state: State): Record<string, unknown>[] {
  const q = normalize(query);
  if (q.includes('from "users"') && q.includes('"email" = ?')) {
    return state.users.filter((u) => u.email === String(args[0]));
  }
  if (q.includes('from "users"') && q.includes('"id" = ?')) {
    return state.users.filter((u) => u.id === String(args[0]));
  }
  if (q.includes('from "dogs"') && q.includes('"id" = ?')) {
    const ownerId = args.find((a) => typeof a === 'string' && a.startsWith('client-'));
    return state.dogs.filter(
      (d) => d.id === String(args[0]) && (!ownerId || d.owner_id === ownerId),
    );
  }
  if (q.includes('from "dogs"')) return state.dogs;
  return [];
}

function parseInsertColumns(query: string): string[] {
  const match = query.match(/\(([^)]+)\)\s*values/i);
  return (match?.[1] ?? '').split(',').map((c) => c.replace(/"/g, '').trim().toLowerCase());
}

function parseUpdateColumns(query: string): string[] {
  const match = query.match(/set\s+(.+?)\s+where/i);
  if (!match) return [];
  return [...(match[1] ?? '').matchAll(/"([a-z_]+)"\s*=\s*\?/g)].map((m) => m[1] ?? '');
}

function toStored(value: unknown, col: string): unknown {
  if (['created_at', 'updated_at', 'birth_date'].includes(col)) return value;
  if (col.endsWith('_at')) return value instanceof Date ? Math.floor(value.getTime() / 1000) : value;
  return value;
}

function runMutation(query: string, args: unknown[], state: State): void {
  const q = normalize(query);
  if (q.startsWith('insert into "dogs"')) {
    const row: Record<string, unknown> = {};
    parseInsertColumns(query).forEach((col, i) => {
      row[col] = toStored(args[i], col);
    });
    state.dogs.push(row);
  }
  if (q.startsWith('update "dogs"')) {
    const id = String(args[args.length - 1]);
    const row = state.dogs.find((d) => d.id === id);
    if (row) parseUpdateColumns(query).forEach((col, i) => { row[col] = toStored(args[i], col); });
  }
}

function createFakeD1(state: State): D1Database {
  const prepare = (query: string) => {
    let args: unknown[] = [];
    const rows = () => queryRows(query, args, state).map(withAliases);
    const stmt = {
      bind(...values: unknown[]) { args = values; return stmt; },
      async all() { return { results: rows() }; },
      async first() { return rows()[0] ?? null; },
      async run() { runMutation(query, args, state); return { success: true, meta: { changes: 1 } }; },
      async raw() {
        const cols = selectColumns(query);
        return rows().map((row) => (cols ?? Object.keys(row)).map((col) => pick(row, col)));
      },
    };
    return stmt as unknown as D1PreparedStatement;
  };
  return {
    prepare,
    dump: async () => new ArrayBuffer(0),
    batch: async () => [],
    exec: async () => ({ count: 0, duration: 0 }),
  } as unknown as D1Database;
}

function seed(): State {
  const t = Math.floor(Date.now() / 1000);
  return {
    users: [{
      id: 'client-1', email: 'client@example.com', password_hash: 'x', role: 'CLIENT',
      name: 'Kasia', phone: null, avatar_key: null, must_change_password: 0, is_active: 1,
      created_at: t, updated_at: t,
    }],
    dogs: [],
  };
}

async function makeEnv(state: State): Promise<Env> {
  const env = {
    DB: createFakeD1(state),
    FILES: {},
    JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
    APP_NAME_PL: 'Z Nutą Trufli',
    APP_NAME_EN: 'With a Truffle Note',
  } as unknown as Env;
  return env;
}

async function headers(env: Env): Promise<Record<string, string>> {
  const token = await issueSessionToken(env, 'client-1', true);
  return { Cookie: `${sessionCookieName}=${token}`, 'Content-Type': 'application/json' };
}

async function createDog(app: ReturnType<typeof createApp>, env: Env, h: Record<string, string>, weightKg: unknown) {
  return app.fetch(new Request('http://localhost/api/dogs', {
    method: 'POST',
    headers: h,
    body: JSON.stringify({ name: 'Trufla', weightKg }),
  }), env);
}

describe('dog weight validation', () => {
  it('accepts a decimal weight of 11.5 on create and stores it', async () => {
    const state = seed();
    const env = await makeEnv(state);
    const app = createApp();
    const h = await headers(env);

    const res = await createDog(app, env, h, 11.5);
    expect(res.status).toBe(201);
    const body = await res.json<{ dog: { weightKg: number } }>();
    expect(body.dog.weightKg).toBe(11.5);
    expect(state.dogs[0]!.weight_kg).toBe(11.5);
  });

  it('accepts a decimal weight of 11.5 on update', async () => {
    const state = seed();
    const env = await makeEnv(state);
    const app = createApp();
    const h = await headers(env);

    const created = await createDog(app, env, h, null);
    const { dog } = await created.json<{ dog: { id: string } }>();
    const res = await app.fetch(new Request(`http://localhost/api/dogs/${dog.id}`, {
      method: 'PATCH', headers: h, body: JSON.stringify({ weightKg: 11.5 }),
    }), env);
    expect(res.status).toBe(200);
    const body = await res.json<{ dog: { weightKg: number } }>();
    expect(body.dog.weightKg).toBe(11.5);
  });

  it('rejects integer-only enforcement regressions and invalid weights', async () => {
    const state = seed();
    const env = await makeEnv(state);
    const app = createApp();
    const h = await headers(env);

    expect((await createDog(app, env, h, 200.001)).status).toBe(400);
    expect((await createDog(app, env, h, -1)).status).toBe(400);
    expect((await createDog(app, env, h, '11.5')).status).toBe(400);
    expect(state.dogs).toHaveLength(0);
  });
});
