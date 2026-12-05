# Run the system in GitHub Codespaces

This folder lets anyone on the team run the whole platform in a free
GitHub Codespaces machine — no laptop Docker setup, no paid VPS — and
open it from a phone or any browser.

## Launch it

1. On GitHub, open the repository and click **Code → Codespaces →
   Create codespace on main**.
2. Choose the **4-core / 16 GB RAM** machine. The stack has 8 Docker
   services (app, worker, nginx, PostgreSQL, MinIO, Meilisearch, Tika,
   ClamAV); a 2-core machine is likely to run out of memory.
3. Wait for the setup to finish. The first run downloads the Docker
   images and the ClamAV virus database, so it can take several
   minutes. The terminal prints the App and API URLs when it is done.
4. In the **Ports** tab, set ports **3000** (App) and **8000** (API)
   to **Public** visibility, otherwise only you (signed in to GitHub)
   can open them. Port 9001 (MinIO console) stays private.
5. Open the App URL and log in with a seeded account — username only,
   password `ChangeMe1` (must change on first login): `admin`
   (System Administrator), `1001` (Knowledge Manager), `1002`
   (Contributor), `1003` (Viewer).

For API testing, point Postman's `base_url` at the forwarded API URL
(the one printed by the setup, ending in `-8000.app.github.dev`),
not at `localhost:8000`.

## What the setup does

`devcontainer.json` starts a base Ubuntu machine with Docker-in-Docker
and Node.js 20. Docker is installed with the feature's `moby: false`
option: the floating `base:ubuntu` image is Ubuntu 26.04 (resolute),
where the Moby packages are not available, so the feature installs
Docker CE instead (this is the fix for the first two Codespaces
failing at container creation with "The 'moby' option is not
supported on ubuntu 'resolute'"). Its `postCreateCommand` runs
`setup.sh` once, which:

- copies `.env.example` to `.env` (if there is none) and generates
  an `APP_KEY` if it is empty;
- points `APP_URL` and `VITE_API_URL` at this Codespace's public
  forwarded URLs (the frontend is built with the API URL baked in,
  and the API client expects it to end in `/api`);
- builds the frontend (`npm ci && npm run build`), so nginx can
  serve it from `frontend/dist`;
- starts the stack with `docker compose up -d --build`, waits for
  `GET /api/health`, runs `php artisan migrate --force --seed`,
  and creates the MinIO files bucket.

`postStartCommand` runs `docker compose up -d` on every start, so
resuming a stopped Codespace brings the stack back up.

The setup is deliberately non-fatal: `setup.sh` never aborts the
Codespace creation. If a step fails, it prints a `WARNING` and the
rest still runs, and the full output is saved to
`/tmp/codespaces-setup.log`. Re-run `bash .devcontainer/setup.sh`
from the terminal to retry the unfinished steps.

## Limits — read this before relying on it

- **Temporary, not hosting.** A Codespace stops after 30 minutes
  idle and a session lasts at most 12 hours. GitHub Free includes
  120 core-hours/month: about 30 hours on a 4-core machine.
  Stop the Codespace when you are done to save hours.
- **Data lives in the Codespace.** Database, files and the search
  index are kept in Docker volumes while the Codespace exists.
  Deleting the Codespace deletes them; create a fresh Codespace
  and the setup seeds the demo accounts again.
- **First run is slow.** ClamAV downloads its virus database on
  first start. Until it is ready, uploaded files stay in the
  `Checking` state — that is expected, not an error.
- **A new Codespace gets a new URL.** Each Codespace has its own
  name, so its public URLs change. The setup rebuilds the frontend
  against the new URL on creation; do not reuse an old Codespace's
  URL with a new one.

## Troubleshooting

- `API did not answer /api/health yet` — run `docker compose ps`
  and `docker compose logs app` in the Codespace terminal; the app
  healthcheck allows a 60-second start period, and a cold first
  build can take longer.
- Postman returns a connection error — check the port is **Public**
  in the Ports tab and that `base_url` is the forwarded API URL,
  not `localhost`.
- Login says the password is wrong — the seeded password is
  `ChangeMe1`, and it must be changed on first login. If a previous
  test already changed it, recreate the Codespace or reset the
  account from the terminal.
- A setup step warned or failed — read `/tmp/codespaces-setup.log`
  in the Codespace terminal, fix what it names, then re-run
  `bash .devcontainer/setup.sh`. If the Codespace ever reports
  recovery mode again, check the creation log, fix the config,
  and run **Rebuild Container** from the Command Palette.
- Container creation fails with "The 'moby' option is not supported
  on ubuntu 'resolute'" — the `moby: false` option in
  `devcontainer.json` is the fix for this. If the base image later
  moves to a newer Ubuntu that Docker CE does not support yet, pin
  `image` to a supported release such as
  `mcr.microsoft.com/devcontainers/base:1-ubuntu-22.04`.
