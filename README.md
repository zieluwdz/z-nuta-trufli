# Z Nutą Trufli / With a Truffle Note

PWA dla behawiorystki zwierzęcej. React + Vite + Hono na Cloudflare Workers: jeden Worker serwuje SPA i API pod `/api/*`, D1 przechowuje dane, a Workers KV pliki.

## Start lokalnie

Wymagany Node.js >= 20 oraz npm.

```bash
npm install
npm run dev
```

Aplikacja działa pod `http://localhost:5173`, a API health check pod `http://localhost:5173/api/health`. Vite uruchamia aplikację wraz z Workerem; `npm run dev:api` uruchamia osobny Worker API do izolowanego developmentu.

Pierwsze konto administratora jest tworzone automatycznie przy pierwszym requeście do API, po zastosowaniu migracji:

- login: `admin`
- hasło początkowe: `example`
- pierwsze logowanie wymusza zmianę hasła.

Nie używaj hasła początkowego poza bootstrapem. Po utworzeniu konta zaloguj się i natychmiast ustaw własne hasło.

## Komendy

```bash
npm run typecheck
npm run build
npm run deploy:dry-run
npm run db:generate
npm run db:migrate:local
npm run db:migrate:remote
npm run push:keys
```

`db:migrate:local` i `db:migrate:remote` używają konfiguracji głównego Workera z `apps/web/wrangler.jsonc`. `db:seed:local` nie jest potrzebne — administrator jest tworzony przez bootstrap API.

## Deploy na Cloudflare

Produkcja używa konfiguracji Workera z `apps/web/wrangler.jsonc`; nie wdrażaj `apps/api/wrangler.toml` jako drugiego produkcyjnego API. Osobny config API jest do izolowanego developmentu.

1. Zainstaluj zależności i zaloguj Wrangler do właściwego konta Cloudflare:
   ```bash
   npm install
   npm run cf:whoami
   ```
2. Utwórz bazę D1 o nazwie `z-nuta-trufli-db` w jurysdykcji UE i skopiuj jej ID do `apps/web/wrangler.jsonc`, zastępując `local-only-placeholder`. Jurysdykcję D1 wybiera się przy tworzeniu i nie można jej później zmienić.
3. Namespace KV `z-nuta-trufli-media` jest już utworzony w jurysdykcji UE i skonfigurowany jako binding `FILES` w obu plikach Wrangler. Nie twórz drugiego namespace’u o tej nazwie.
4. Zastosuj migracje na zdalnej bazie:
   ```bash
   npm run db:migrate:remote
   ```
5. Ustaw sekrety produkcyjnego Workera (polecenia poproszą o wartości; nie dodawaj ich do repozytorium):
   ```bash
   npm exec --workspace=web -- wrangler secret put JWT_SECRET
   npm exec --workspace=web -- wrangler secret put VAPID_PUBLIC_KEY
   npm exec --workspace=web -- wrangler secret put VAPID_PRIVATE_KEY
   npm exec --workspace=web -- wrangler secret put VAPID_SUBJECT
   ```
   `JWT_SECRET` powinien być losową, długą wartością. Klucze VAPID wygeneruj przez `npm run push:keys`. Integracja Meta jest opcjonalna.
6. Sprawdź build i paczkę wdrożeniową, a następnie wdrażaj:
   ```bash
   npm run deploy:dry-run
   npm run deploy
   ```

Workers KV w planie Free ma dzienny limit 1 000 zapisów i 1 GB przechowywania; pojedyncza wartość może mieć do 25 MiB. Upload API ogranicza pliki do 8 MiB. KV jest eventually consistent: odczyt w innej lokalizacji może przez maksymalnie około 60 sekund zwracać poprzedni stan. To kompromis tej tańszej, małoskalowej alternatywy względem R2.

`.env.example` dokumentuje wyłącznie nazwy zmiennych. Lokalne sekrety Wrangler zapisuj w ignorowanym przez git `apps/web/.dev.vars`; nie kopiuj ich do `.env.example` ani do repozytorium. Migracje zdalne i deploy wymagają właściwego konta, istniejących zasobów oraz praw Cloudflare — sam dry-run ich nie tworzy ani nie potwierdza działania produkcyjnego.

## Stan implementacji

Backend zawiera m.in. uwierzytelnianie, D1, uploady plików do Workers KV, blog, rezerwacje i statusy rozliczeń. Frontend ma już część widoków w `apps/web/src/pages`, ale główny ekran `apps/web/src/app/App.tsx` pozostaje widokiem demonstracyjnym i nie podłącza tych stron przez routing. Projekt można przygotować i zbudować dla Cloudflare po uzupełnieniu zasobów, ale kompletna aplikacja produktowa wymaga jeszcze podłączenia ekranów i przepływów UI.
