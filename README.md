# Streamr Demo

Streamr Demo is a PHP and vanilla JavaScript catalog app powered by TMDB data. The frontend lives in `public`, and the PHP backend lives in `streamr-app` so private config, cache files, and dependencies stay outside the public web root.

## Project Structure

```text
Streamr-demo/
├── .htaccess                  # Sends web traffic to public and blocks backend access
├── public/                    # The browser-facing app
│   ├── index.html             # JavaScript SPA shell
│   ├── api.php                # Public API gateway
│   ├── .htaccess              # API and SPA route handling
│   └── assets/
└── streamr-app/               # Protected PHP backend
    ├── api.php
    ├── lib/
    ├── cache/
    ├── vendor/
    ├── .env
    └── .htaccess              # Denies direct HTTP access
```

## Requirements

- PHP 8.1 or newer
- Composer
- Apache with `mod_rewrite`
- `.htaccess` overrides enabled
- A TMDB API key or TMDB read access token

## Setup

1. Copy the environment example:

   ```bash
   cp streamr-app/.env.example streamr-app/.env
   ```

2. Add your TMDB credential to `streamr-app/.env`.

   ```env
   TMDB_KEY=
   READ_ACCESS_TOKEN=
   ```

   You only need one credential. The app also supports `TMDB_API_KEY` and `TMDB_BEARER_TOKEN` if your server already uses those names.

3. Install PHP dependencies from the backend directory:

   ```bash
   cd streamr-app
   composer install
   ```

4. Open the app from your local Apache URL, for example:

   ```text
   http://localhost/Streamr-demo/
   ```

## Routes

- `/` - Home
- `/movies` - Movies
- `/series` - Series
- `/anime` - Japanese anime catalog
- `/search` - Live catalog search
- `/library` - Continue Watching and Finished
- `/watch?id={tmdb_id}&type={movie|tv}` - Catalog artwork and metadata view. Playback is not yet implemented.
- `/api/health` - Public API health check

## Deployment Notes

- Point the domain or virtual host at the project root, or directly at `public`.
- Keep `streamr-app/.env`, `streamr-app/vendor`, and cache files out of Git.
- Run `composer install --no-dev --optimize-autoloader` on the server.
- Make sure Apache can read both `.htaccess` files.
- If the server points directly to `public`, keep `streamr-app` outside the public web root or protect it with server rules.

Direct HTTP access to `streamr-app`, `.env`, Composer files, cache files, and backend source is denied by the included Apache rules.

## License

Proprietary. Copyright (c) 2026 Railey Dela Peña. See [LICENSE](LICENSE).
