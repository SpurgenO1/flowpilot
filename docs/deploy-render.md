# Deploy to Render (free tier demo)

`render.yaml` at the repo root describes everything: web, API (with the worker inside it), AI service, PostgreSQL and Redis.

## 1. Document storage (Cloudflare R2, free)

Render has no object storage, so uploaded documents go to R2.

1. Cloudflare dashboard → R2 → **Create bucket** named `flowpilot-documents`.
2. R2 → **Manage API tokens** → create a token with **Object Read & Write** on that bucket.
3. Keep the **Access Key ID**, **Secret Access Key** and the endpoint `https://<account-id>.r2.cloudflarestorage.com`.

## 2. Create the Blueprint

1. Push this branch to GitHub.
2. Render dashboard → **New → Blueprint** → pick the repo and branch.
3. Render asks for the `sync: false` values:
   - `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`: from step 1.
   - `ANTHROPIC_API_KEY`: optional.
   - `API_PROXY_TARGET`, `WEB_ORIGIN`, `AI_SERVICE_URL`: leave empty for now. The URLs only exist after the first deploy.
4. **Apply**. The first API start runs the migrations and builds the demo data (a minute or two).

## 3. Connect the services

Each service's URL is at the top of its page (`https://<name>-xxxx.onrender.com`).

| Service | Variable | Value |
| --- | --- | --- |
| flowpilot-web | `API_PROXY_TARGET` | the API URL, no trailing slash |
| flowpilot-api | `WEB_ORIGIN` | the web URL |
| flowpilot-api | `AI_SERVICE_URL` | the AI URL |

Then redeploy **flowpilot-web** with **Manual Deploy → Clear build cache & deploy**. The API address is baked into the web build, so a plain restart doesn't pick it up. The API restarts by itself when you save its variables.

Open the web URL and sign in with any demo account from the README.

## Free-tier limits

- Services sleep after 15 minutes idle. The first request takes about a minute, and the web, API and AI services each wake separately. Open the API's `/api/v1/health` before a demo to wake it.
- The hourly deadline scan and the 09:30 digest only run while the API is awake. In a demo, **Admin → Demo clock** runs the scan on demand.
- No SMTP server, so email and SMS deliveries fail and are logged. The in-app notifications still work.
- Free PostgreSQL is deleted 30 days after creation. Upgrade it, or create a new one and redeploy the API, which re-seeds the empty database.
- The API and worker share 512 MB. If the API restarts with out-of-memory errors, move it to the Starter plan.
