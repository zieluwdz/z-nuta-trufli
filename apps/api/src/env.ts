import type { User } from './db/schema';

export interface Env {
  DB: D1Database;
  FILES: KVNamespace;
  JWT_SECRET?: string;
  APP_NAME_PL?: string;
  APP_NAME_EN?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  META_PAGE_ID?: string;
  META_IG_USER_ID?: string;
  META_ACCESS_TOKEN?: string;
  META_GRAPH_VERSION?: string;
}

export interface AppVariables {
  user: User;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
