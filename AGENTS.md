# Z Nutą Trufli / With a Truffle Note

PWA dla behawiorystki zwierzęcej (trenerki psów). PL jest językiem domyślnym; UI musi mieć przełącznik PL/EN.

## Stack
- Monorepo: npm workspaces
- `apps/web`: React 18 + Vite + TypeScript + Tailwind CSS + React Router + TanStack Query + Zustand + vite-plugin-pwa
- `apps/api`: Cloudflare Worker + Hono + Drizzle ORM + D1 (SQLite) + Workers KV for uploaded files
- Auth: JWT (jose) w HttpOnly cookie, role `ADMIN` / `CLIENT`
- Deploy target: Cloudflare Workers + Static Assets + D1 + Workers KV, free tier, jedna domena (API pod `/api/*`)

## Kluczowe zasady produktu
- Nazwa produktu: **Z Nutą Trufli** (PL). English display name: **With a Truffle Note**.
- i18n: PL/EN (PL default), przełącznik w UI, wybór zapisywany w localStorage.
- Pierwszy admin: login `admin`, hasło `example` (seed/bootstrap). Wymusza zmianę hasła przy pierwszym logowaniu.
- Bez bramek płatności. Tylko ręczny status rozliczenia zajęć: `PAID` / `UNPAID` / `CANCELLED` (bez kwot).
- Integracje social (Meta FB/IG) opcjonalne: konfiguracja/tokeny w ustawieniach admina, publikacja bloga do social jako best-effort.
- Upload plików (awatary, galeria, zdjęcia bloga) przez Worker do Workers KV.

## Konwencje
- TypeScript strict, bez `any` bez uzasadnienia.
- Walidacja API: Zod.
- Mobile-first UI, dolna nawigacja na mobile.
- Dwa motywy: Noir (dark) i Blond (light), przełącznik + localStorage.
- Nie commitować sekretów. `.env.example` tylko z nazwami zmiennych.

## Komendy
- `npm install`
- `npm run dev` (web + API przez Cloudflare Vite plugin)
- `npm run dev:web` / `npm run dev:api`
- `npm run build`
- `npm run db:generate` / `npm run db:migrate:local`
- `npm run deploy`
