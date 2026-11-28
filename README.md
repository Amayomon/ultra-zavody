# Ultra závody

Sdílený seznam ultra trailových závodů a vlastních tras party. Je chráněný jedním společným heslem a každý si po přihlášení vybere své jméno.

- Karty závodů seřazené podle data: vzdálenost, D+, limit, startovné, registrace, ITRA/UTMB, poznámky, odkazy na web a mapu.
- Nahraná GPX trasa se vykreslí včetně výškového profilu a jde ji stáhnout zpátky.
- U každého závodu si každý označí účast: zvažuju / přihlášen / odběhnuto.
- **Naše trasy**: vlastní (nezávodní) trasy s nepovinným plánovaným termínem a stavy chci jít / jdu / proběhnuto. Filtr nahoře přepíná závody, trasy, nebo obojí.

## Nasazení na Vercel

1. **Import projektu.** Ve Vercelu klikni na *Add New → Project* a vyber repo `ultra-zavody`. Framework Preset nech na **Other** a nic dalšího nenastavuj.
2. **Databáze.** V projektu otevři *Storage → Create Database → Upstash for Redis* (free plán) a připoj ji k projektu. Vercel tím sám doplní proměnné `KV_REST_API_URL` a `KV_REST_API_TOKEN`.
3. **Heslo.** V *Settings → Environment Variables* přidej:
   - `SITE_PASSWORD` – společné heslo pro partu,
   - `AUTH_SECRET` – libovolný dlouhý náhodný řetězec. Je volitelný, ale doporučený. Když ho změníš, všechny odhlásí.
4. **Redeploy.** Proměnné se projeví až po novém nasazení (*Deployments → … → Redeploy*).

Při prvním otevření se do databáze automaticky nahraje 5 závodů z původní stránky (soubor `api/_seed.js`).

Změna hesla: přepiš `SITE_PASSWORD` a dej Redeploy. Kdo už je přihlášený, zůstane přihlášený, dokud nezměníš i `AUTH_SECRET`.

## Struktura

- `index.html`, `app.js` – stránka
- `api/` – serverless funkce (přihlášení, data, závody, účast, GPX). Soubory s podtržítkem nejsou veřejné endpointy.
- Data jsou v Redisu pod klíči `uz:races`, `uz:ucast`, `uz:people` a `uz:gpx`.

Žádné závislosti se neinstalují, s Redisem se mluví přes jeho REST API.
