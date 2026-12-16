# Z Nutą Trufli / With a Truffle Note

PWA dla behawiorystki zwierzęcej. React + Vite + Hono na Cloudflare Workers: jeden Worker serwuje SPA i API pod `/api/*`, D1 przechowuje dane, a Workers KV pliki.

## Start lokalnie

Wymagany Node.js >= 20 oraz npm.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Aplikacja działa pod `http://localhost:5173`, a API health check pod `http://localhost:5173/api/health`. Vite uruchamia aplikację wraz z Workerem; `npm run dev:api` uruchamia osobny Worker API do izolowanego developmentu.

Po zastosowaniu migracji pierwsze żądanie do API automatycznie tworzy konto administratora:

- e-mail: `admin@z-nuta-trufli.pl`
- hasło testowe: `example`

Logowanie odbywa się wyłącznie po adresie e-mail. Przy pierwszym logowaniu aplikacja wymusza zmianę hasła (min. 8 znaków, wielka litera i cyfra). Jest to testowe konto z publicznie znanym hasłem — używaj go wyłącznie w środowisku testowym. Istniejące konto `admin` jest przy pierwszym żądaniu API migrowane do powyższego adresu e-mail. Rejestracja klienta jest dostępna na ekranie logowania.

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

`db:migrate:local` i `db:migrate:remote` używają konfiguracji głównego Workera z `apps/web/wrangler.jsonc`. Administrator jest tworzony przez bootstrap API, więc osobny seed nie jest potrzebny.

## Deploy na Cloudflare

Główny Worker serwuje SPA i API pod `/api/*`; źródłową konfiguracją wdrożenia jest `apps/web/wrangler.jsonc`. `apps/api/wrangler.toml` służy wyłącznie do izolowanego developmentu — nie wdrażaj go jako osobnego produkcyjnego API.

1. Zainstaluj zależności i zaloguj Wrangler do właściwego konta Cloudflare:
   ```bash
   npm install
   npm run cf:whoami
   ```
2. Dla tego środowiska testowego baza D1 `z-nuta-trufli-db` i KV `z-nuta-trufli-media` zostały utworzone w regionie UE. Ich identyfikatory są zapisane w obu plikach Wrangler. Jeśli zasoby zostaną skasowane, sprawdź najpierw `wrangler d1 list` i `wrangler kv namespace list`; brakujące odtwórz z poziomu repozytorium:
   ```bash
   npm exec --workspace=web -- wrangler d1 create z-nuta-trufli-db --jurisdiction eu --binding DB --update-config
   npm exec --workspace=web -- wrangler kv namespace create z-nuta-trufli-media --jurisdiction eu --binding FILES --update-config
   ```
   Przy odtworzeniu upewnij się, że nowe identyfikatory są obecne także w `apps/api/wrangler.toml`.
3. Zastosuj migracje na zdalnej bazie:
   ```bash
   npm run db:migrate:remote
   ```
4. Zbuduj i wdrażaj Worker:
   ```bash
   npm run deploy:dry-run
   npm run deploy
   ```
5. Ustaw wymagany sekret sesji Workera. Wrangler poprosi o wartość; użyj długiego, losowego sekretu:
   ```bash
   npm exec --workspace=web -- wrangler secret put JWT_SECRET --name z-nuta-trufli
   ```
   Nie zapisuj sekretu w repozytorium. Do funkcji push dodaj sekrety `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` i `VAPID_SUBJECT`; push oraz integracja Meta są opcjonalne.

Workers KV w planie Free ma dzienny limit 1 000 zapisów i 1 GB przechowywania; pojedyncza wartość może mieć do 25 MiB. Upload API ogranicza pliki do 8 MiB. KV jest eventually consistent: odczyt w innej lokalizacji może przez maksymalnie około 60 sekund zwracać poprzedni stan. To kompromis tej tańszej, małoskalowej alternatywy względem R2.

`.env.example` dokumentuje wyłącznie nazwy zmiennych. Lokalne sekrety Wrangler zapisuj w ignorowanym przez git `apps/web/.dev.vars`; nie kopiuj ich do `.env.example` ani do repozytorium. Adres wdrożonego środowiska testowego: https://z-nuta-trufli.zieluwdz.workers.dev

## Stan implementacji

Frontend jest podłączony do API i zawiera widoki klienta oraz administratora. To środowisko służy do testów przepływów; przed użyciem produkcyjnym zmień testowe hasło admina i skonfiguruj wymagane sekrety.
