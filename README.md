# Eclipse · الكسوف

Eclipse runs a Discord bot and a private server dashboard in a single Python 3.12 process. One service, one public HTTPS domain and one persistent disk are enough. Your PC can be off after deployment.

**Recommended first deployment** — use one always-on Railway service with a volume mounted at `/data`. The steps below also cover Render and a Linux VPS. A free trial or credit may cover some usage. A sleeping instance cannot receive Discord gateway events, and pings cannot guarantee uptime or override provider limits. Check [Railway pricing](https://railway.com/pricing) or [Render pricing](https://render.com/pricing) before creating resources. The included Render blueprint uses paid compute and disk.

## 1. Create the Discord application

1. Visit the [Discord Developer Portal](https://discord.com/developers/applications), choose **New Application**, and name it **Eclipse**. Use a dedicated application. On startup the bot syncs its global command list, replacing other global commands on that application.
2. Under **General Information**, copy **Application ID** as `CLIENT_ID`. Under **OAuth2**, copy or reset **Client Secret** as `CLIENT_SECRET`.
3. Under **Bot**, create the bot if needed and use **Reset Token** to obtain `DISCORD_TOKEN`. Copy only the token, without a `Bot ` prefix. Keep both secrets in the host's secret manager. Never include them in a Git commit, screenshot, chat or client-side JS.
4. Under **Bot → Privileged Gateway Intents**, enable **Server Members Intent** and **Message Content Intent**. Save. Eclipse uses them for member joins, current permissions, XP and transcript content. Verified applications may need Discord approval.
5. Under **Installation**, enable Guild Install. Choose `bot` and `applications.commands` scopes. Give Eclipse **View Channels**, **Send Messages**, **Embed Links**, **Attach Files**, **Read Message History**, **Manage Channels**, **Manage Roles**, **Connect** and **Speak**. The permissions integer is `271698960`. Use the installation link to add it to your server. The dashboard's server picker also has an invite link.
6. In Discord's server role settings, move Eclipse above every role it will grant. Keep staff and privileged roles separate from member rewards. The bot does not need Administrator.
7. Return to OAuth2 to add the live redirect after obtaining the host's domain in step 2.

## 2. Host the service

### Railway with a volume

1. Unzip the project. Put the **contents** of the `Eclipse` directory at the root of a private GitHub repository, including the dotfiles. You can use GitHub's browser upload. Check that `Dockerfile`, `railway.json`, `requirements.txt` and `main.py` are at that root. Do not upload `.env` or any database.
2. In [Railway](https://railway.com/), create a new project and deploy from that repository. Railway uses the included Dockerfile and `railway.json`. A first attempt without the secrets will exit with a missing variable error. Complete the settings before starting the final deployment.
3. In the service's networking settings generate a public domain. Route it to port `8000` if prompted, and set `PORT=8000` if you choose a fixed target. Otherwise use the provider-injected `PORT`. Copy the HTTPS origin, for example `https://eclipse-production.up.railway.app`. Substitute your actual domain everywhere below.
4. Add a **volume** to this same service, mounted at `/data`. Use exactly one replica. Disable serverless sleep, scale-to-zero and overlapping deployments. Do not launch a separate web worker or a second bot.
5. In service variables add `DISCORD_TOKEN`, `CLIENT_ID`, `CLIENT_SECRET`, `DB_PATH=/data/eclipse.sqlite3` and `REDIRECT_URI=https://eclipse-production.up.railway.app/auth/callback`. Use the real domain and no surrounding quotes. Keep Docker's default start command. The launcher prepares the volume and drops to UID 10001 before loading Eclipse.
6. Complete step 3 below. Deploy the staged settings and watch for **Eclipse online** in the logs. Health checks target `/health` with a five-minute deployment window. Enable restart on failure and review usage limits and billing alerts. [Railway volume documentation](https://docs.railway.com/guides/volumes).

### Render blueprint

1. Connect the private repository under **New → Blueprint** and select `render.yaml`. Review the paid Starter service and 1 GB disk before approving. The blueprint sets the mount to `/data` and the health check to `/health`.
2. Supply the three credentials and the redirect URI for your service domain. If the final domain differs from the service name, update both the Render variable and the Discord redirect once the domain is allocated. Redeploy.
3. Leave the Docker start command unchanged. Keep one instance, with a writable persistent disk. [Render disk documentation](https://render.com/docs/disks).

### Linux VPS with Docker

Point DNS at the VPS, install Docker Engine with BuildKit, and use a TLS reverse proxy such as Caddy. Open inbound TCP 80 and 443 for the proxy and restrict SSH. Keep the app port private. In the extracted project directory run the following.

```sh
cp .env.example .env
chmod 600 .env
```

Edit `.env` with your credentials, your public HTTPS callback, `PORT=8000` and `DB_PATH=/data/eclipse.sqlite3`. Then run the following.

```sh
docker build -t eclipse:local .
docker volume create eclipse-data
docker run -d --name eclipse --restart unless-stopped \
  --env-file .env --mount source=eclipse-data,target=/data \
  -p 127.0.0.1:8000:8000 eclipse:local
docker logs --tail 100 eclipse
```

For Caddy on the host, use your real hostname in `/etc/caddy/Caddyfile` and reload Caddy.

```caddy
eclipse.example.org {
    reverse_proxy 127.0.0.1:8000
}
```

For upgrades, back up first, build the replacement image, stop and remove the old container, then repeat the run command with **the same volume**. Keep the volume. Docker restart policies handle exited processes. A Docker health check alone does not restart an unhealthy process.

## 3. Register the exact OAuth2 redirect

1. Open **Developer Portal → Eclipse → OAuth2 → Redirects → Add Redirect**.
2. Paste the exact value of `REDIRECT_URI`. For the Railway example this is `https://eclipse-production.up.railway.app/auth/callback`. Save changes. The scheme, hostname, port if present, path and trailing slash must match. Use no trailing slash.
3. Open the same origin in your browser and click **Continue with Discord**. Authorize `identify` and `guilds`. Use a Discord account with **Administrator** or **Manage Server**. You can manage only servers where Eclipse is installed and you have permission. If the application was added after sign-in, sign out and back in to refresh the server list.
4. To use a custom domain, change both locations and redeploy. A separate `http://localhost:8000/auth/callback` entry can coexist for local testing. Never mix `localhost` with `127.0.0.1` in one login flow.

## 4. Configure the server in the dashboard

Choose a server using the upper-left selector. Open a module, save its configuration and turn on its switch. Changes are stored per guild. An enabled switch takes effect immediately. Stale updates receive a conflict message, so refresh after another manager saves.

- **Welcome** — choose a text channel, an optional auto-role and a message. Insert `{user}`, `{server}` and `{count}` from the editor. Only the joining member can be pinged. Bot joins are skipped.
- **Tickets** — create a public panel channel and a separate private log channel. Deny View Channel to @everyone on the log and allow only trusted staff and Eclipse. Check every other role overwrite for unintended visibility. Choose a normal support role and one or more of General Support, Report and VIP. Save, enable, then click **Deploy Ticket Panel** once. Each deployment posts a new panel. Remove obsolete posts from Discord after changes. VIP is a category label, with the same access rules as other categories.
- **Ticket workflow** — one active private text channel per member and server. The opener, support role, Eclipse and Discord administrators can access it. Staff can claim or privately export HTML. The opener or staff can confirm closure. Eclipse uploads the transcript to the log before deleting the ticket channel. Failed uploads leave the channel open. A retry can duplicate an already uploaded part. The archive includes available history, author IDs, timestamps, text, embed titles/descriptions and attachment links. Discord links may expire. Deleted messages, edit history and attachment binaries are not archived. Ask participants to stop posting before closure. Close open tickets before replacing the support role. Disabling tickets blocks new requests and leaves existing controls available.
- **Levels** — choose the announcement channel or None, 1–100 XP per message, a 5–86,400 second cooldown and up to 25 role rewards. A member reaches level `n` at `100 × n²` lifetime XP. Roles stack at level-up and are retained if rules change. XP is per server and persists across departures. Bots, webhooks and system messages earn no XP. Ties favor the smaller Discord user ID.
- Automatic roles require Manage Roles for the bot and the configuring manager, except the server owner. Both must outrank the role. Moderator roles, managed roles and the configured support role are excluded. Only use roles intended for all recipients. Check channel-specific permissions before making a role automatic.
- The only slash commands are `/dashboard`, `/rank [member]` and `/leaderboard`. The overview polls every 30 seconds while visible. Seven-day activity covers today and the previous six UTC dates. Member count includes bots. Join activity counts human joins from installation onward.

### Music requests

Music runs under the existing bot and token. Use one text channel named `music` or select a request channel under **Dashboard → Music**. Automatic mode is enabled by default, including on upgrades. If a server already uses `#music` for conversation, disable the module or select another channel before using it. Automatic mode ignores missing and duplicate names. Private ticket logs are excluded. The bot sends song requests to YouTube, so keep the channel dedicated to requests.

1. Give Eclipse View Channel, Send Messages and Embed Links in the request channel. Allow View Channel, Connect and Speak in the voice room. Existing installs can change the role or channel overrides without reinviting. Keep Message Content Intent enabled.
2. Join a regular voice channel, then send a title in any language or one public YouTube video URL to the request channel. No command or API key is required. Title searches play the first result. Play only material you have permission to share.
3. The bot joins your voice room and posts Arabic controls for pause/resume, skip, queue and stop. Only participants in that room can use them. Requests in that channel earn no XP. One session per server, up to 20 queued requests, five seconds between requests from one member during a session. Live streams, whole playlists and tracks over an hour are excluded.
4. Requests are resolved just before playback. Leaving the voice room skips your pending requests. Playback ends when everyone leaves, on a stop, or when music settings change. The bot leaves after 75 seconds with nothing queued. Queues are held in memory and reset on restart.

**Wispbyte** — keep `main.py`, Python 3.12 and `requirements.txt`. The first install downloads FFmpeg and Deno, so allow several hundred MB of free storage. No additional inbound port or local PC is needed. The host must allow outbound voice UDP, Discord voice encryption, HTTPS and child processes. The pinned packages include DAVE, PyNaCl, the YouTube extractor and JavaScript runtime. Some cloud IPs receive YouTube restrictions. If YouTube rejects a request, try another public video and check host network rules. If extraction changes upstream, update yt-dlp and its compatible dependencies, test, then redeploy. Do not paste login cookies or tokens into Discord.

## 5. Verify and monitor

1. Request `https://YOUR-HOST/health`. A healthy service returns HTTP 200 and `{"status":"ok","discord":true,"database":true}`. Expect 503 while Discord connects or SQLite is unavailable. No secrets are exposed.
2. In [UptimeRobot](https://uptimerobot.com/) create an HTTPS monitor for that URL. Select a five-minute interval if available, set an alert destination and test notifications. Follow your host's usage rules. Monitoring detects downtime. It cannot preserve storage, prevent all sleep or guarantee continuous service.
3. In a test server, join with a second account, confirm the GIF and role, send messages and verify `/rank` and `/leaderboard`. Test ticket visibility from an unrelated account. Claim a ticket and export the HTML.
4. Restart the service with the volume attached. Sign in again and confirm XP and settings persisted. Use the existing ticket buttons, close the ticket and verify the private log. Switch off a module and check that new events stop.
5. Check Discord's permissions, the developer intents, outbound HTTPS/WebSocket connectivity and available disk space if the bot does not become ready. The host must allow Discord's API, CDN and gateway. Music playback also requires outbound UDP to Discord voice servers and HTTPS to YouTube and its media CDN.

## Operations and security

- Use **one process and one replica**. SQLite uses WAL and serialized transactions. Place the entire database directory, including WAL and SHM files, on a writable local persistent filesystem. A relative path on ephemeral storage will lose state on redeploy. Never share a single SQLite database across replicas.
- Use provider volume backups or SQLite's online backup API. With the above Docker deployment, take a consistent backup using the following commands. Store the resulting file encrypted off-host and periodically test a restore.
  
```sh
docker exec -u 10001 eclipse python -c "import os,sqlite3; src=sqlite3.connect(os.environ['DB_PATH']); dst=sqlite3.connect('/tmp/eclipse-backup.sqlite3'); src.backup(dst); dst.close(); src.close()"
docker cp eclipse:/tmp/eclipse-backup.sqlite3 ./eclipse-backup.sqlite3
docker exec -u 10001 eclipse rm /tmp/eclipse-backup.sqlite3
```

- To restore, stop Eclipse, preserve the old data directory, then place the backup in a fresh writable volume at the configured path, owned by UID 10001. Don't mix old WAL files with a restored database.
- Login uses one-use state and opaque HTTP-only session cookies. Sessions expire after eight hours or on restart. OAuth tokens are used only during sign-in. Every write requires the configured origin, a CSRF token and a fresh Discord member check. Use HTTPS and keep OAuth query strings out of proxy logs. Rate-limit public login and API paths at the reverse proxy as appropriate.
- Server settings, XP, account IDs, ticket ownership, claims and daily counters live in SQLite. Transcripts are posted to Discord. Establish access, deletion, retention and backup rules for your community. Deleting a ticket manually bypasses its transcript.
- Runtime GIFs stay in memory. Two render jobs can run concurrently. Each GIF has 32 frames at 720 × 240, with a hard limit of 4,000,000 bytes. Bundled DejaVu fonts cover Latin and Arabic. Some emoji and scripts may render as missing glyphs.
- Plan for a short reconnect during upgrades. Discord events missed during downtime may not be replayed. Large deployments should load-test member caches, XP throughput and image rendering before increasing traffic.

## Local development and tests

Python 3.12 is the tested runtime. The dashboard includes compiled Tailwind CSS and self-hosted assets. No Node runtime is needed in production.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Fill in `.env`, enable the intents, register the localhost redirect, then run `python main.py`. The public port defaults to 8000. For a credentials-free UI preview, run `python preview.py` and open `http://localhost:3000/?demo`. This preview serves sample data in the browser and cannot authenticate or send messages. The production dashboard also offers the isolated demo through **Explore demo**.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python -m pytest -q
ruff check .
```

The browser tests use a local Chromium executable when available. Discord tests use simulated service responses. To rebuild the checked-in frontend assets after editing, install Node.js 22+ and run `npm ci` then `npm run build`. Commit both the source and the generated CSS and icon sprite.

## Project tree

```text
Eclipse/
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── Procfile
├── README.md
├── bot.py
├── container_start.py
├── index.html
├── main.py
├── music.py
├── music_source.py
├── package-lock.json
├── package.json
├── permissions.py
├── preview.py
├── pyproject.toml
├── railway.json
├── render.yaml
├── requirements-dev.txt
├── requirements.txt
├── settings.py
├── storage.py
├── tickets.py
├── web.py
├── licenses/
│   ├── dejavu.txt
│   ├── lucide.txt
│   ├── manrope.txt
│   ├── space-grotesk.txt
│   └── tailwind.txt
├── static/
│   ├── DejaVuSans-Bold.ttf
│   ├── DejaVuSans.ttf
│   ├── app.css
│   ├── app.js
│   ├── body.woff2
│   ├── demo.js
│   ├── eclipse.png
│   ├── icons.svg
│   ├── mark.svg
│   └── title.woff2
├── tests/
│   ├── test_browser.py
│   ├── test_music.py
│   └── test_system.py
├── ui/
│   ├── icons.cjs
│   └── style.css
└── utils/
    ├── __init__.py
    └── gif_engine.py
```
