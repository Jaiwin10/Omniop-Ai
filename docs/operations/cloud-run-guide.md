# Launch guide: Omniop on Google Cloud Run (free tier)

Plain steps for the founders. About an hour the first time. Never paste keys or passwords into chat, email or the repository. Type them only where these steps say.

**What you get:** a public site at an address like `https://omniop-123456789.asia-southeast1.run.app`. It sleeps when nobody is using it and wakes in a few seconds. People sign in with GitHub or Google.

**What it costs:** nothing while usage stays inside Google's free allowances (checked 2026-12-12):

| Part | Free allowance |
|---|---|
| Cloud Run | 2 million requests a month, plus CPU and memory time ([pricing](https://cloud.google.com/run/pricing)) |
| Cloud Build | 2,500 build-minutes a month ([pricing](https://cloud.google.com/build/pricing)) |
| Cloud Scheduler | 3 jobs per billing account; Omniop uses 1 ([pricing](https://cloud.google.com/scheduler/pricing)) |
| Artifact Registry | 0.5 GB of image storage ([pricing](https://cloud.google.com/artifact-registry/pricing)) |

Omniop runs in Singapore, next to the Neon database. Google prices Singapore as a "Tier 2" region and applies the free allowance at Tier 1 prices, so in Singapore it covers somewhat less CPU and memory time ([locations](https://docs.cloud.google.com/run/docs/locations)). That is still far more than a small launch needs. The image is larger than 0.5 GB, so storage may cost **a few cents a month**. The script keeps only the two newest images. Google needs a card on file, and it charges only above these allowances. Step 3 sets an email alert.

**The database (Neon) and the AI (Google AI Studio) stay on their free plans.** The free AI plan has per-minute and daily limits, and Google may use what people send to improve its products. Omniop's privacy page says so automatically.

## 1. Database (Neon, free)
1. Go to **neon.tech** and sign up with GitHub.
2. **Create project**: name it `omniop`, choose region **AWS Asia Pacific (Singapore)**, Free plan.
3. Copy the **connection string** (it starts with `postgresql://`). Keep it for step 5.

## 2. AI key (Google AI Studio, free): keep it in its own project
1. Go to **aistudio.google.com**, sign in, then **Get API key → Create API key → Create API key in new project**.
2. Copy the key. Keep it for step 5.

**Important:** the AI key's project must **not** have billing turned on. A key from a project with billing is charged for every AI call. Cloud Run needs billing (step 3), so the two must be **separate projects**. Don't create the key inside the Cloud Run project.

## 3. Google Cloud project with an alert
1. Go to **console.cloud.google.com**. At the top, open the project list and choose **New project**. Name it `omniop-app`.
2. Open **Billing** and link a billing account. Adding a card is required; nothing is charged inside the free allowances.
3. **Billing → Budgets & alerts → Create budget**: amount **₹100 (or USD 1)**, with alerts at 50 %, 90 % and 100 %. Google emails you if anything starts costing money. A budget only sends alerts; it doesn't stop the service.

## 4. Open Cloud Shell
1. In the console, make sure **omniop-app** is selected at the top.
2. Click the **Cloud Shell** button (a `>_` icon at the top right). A terminal opens at the bottom of the page. It is free.
3. Paste these lines one at a time and press Enter:

```bash
git clone https://github.com/Jaiwin10/Omniop-Ai.git
```

```bash
cd Omniop-Ai
```

## 5. Put Omniop online
Paste:

```bash
bash deploy/cloud-run.sh
```

If Google asks to **Authorize** Cloud Shell, click Authorize. The script asks for:
- the **Neon connection string** (step 1; the typing stays hidden)
- the **AI Studio key** (step 2; hidden)
- **your email address**, which becomes the admin
- optional sign-in apps: press **Enter** to skip them for now (step 6)

It then turns on the services, builds Omniop (about 10 minutes) and puts it online. At the end it prints your address. **Copy that address.**

## 6. "Continue with GitHub" (free)
1. On GitHub: **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. **Application name**: `Omniop`. **Homepage URL**: your address from step 5. **Authorization callback URL**: your address + `/api/v1/auth/callback/github`. The script printed it in full.
3. Click **Register application**, copy the **Client ID**, then **Generate a new client secret** and copy it.
4. In Cloud Shell:

```bash
bash deploy/cloud-run.sh settings
```

Press Enter to skip everything except the GitHub client ID and secret.

**Google sign-in (optional):** at console.cloud.google.com → **APIs & Services → OAuth consent screen** (External, publish it) → **Credentials → Create credentials → OAuth client ID → Web application**. Set the **Authorized redirect URI** to your address + `/api/v1/auth/callback/google`, then add the ID and secret with the same `settings` command.

## 7. Check it works
1. Open your address. The first visit after a quiet spell takes a few seconds.
2. **Sign in → Continue with GitHub**.
3. Open **Admin → System**. The database should be working, and the model catalogue should be loaded (the first download finishes a few minutes after step 5).
4. Ask the chat a question, then plan a project from the home page.

## Updating to the latest code
After new code is merged into `main`, in Cloud Shell:

```bash
cd ~/Omniop-Ai && git checkout main && git pull --ff-only origin main && bash deploy/cloud-run.sh
```

Settings are kept. Only the code changes.

## How it runs (for reference)
- One container runs the website and the API together (`deploy/free.Dockerfile`, `scripts/start-free.sh`).
- At most 2 copies run at once, each with 1 CPU and 1 GB of memory. Each handles up to 80 requests at a time.
- The CPU runs only while answering a request, so nothing is used when nobody visits.
- Every morning at 03:17 India time, Cloud Scheduler calls `/api/v1/internal/catalog-refresh` with a secret token. That refreshes model prices if they are over 20 hours old and re-checks watched options (Stack Watch).
- Settings live as the Cloud Run service's environment variables, which only people on the Google Cloud project can see. `KEY_ENCRYPTION_KEY` is generated once. Copy it from **Cloud Run → omniop → Edit & deploy new revision → Variables & Secrets** into a password manager, then click **Cancel**. Losing it means people must re-add their own ProofLab keys.

## If something goes wrong
- **The site is down, or signing in and planning stopped working:** in Cloud Shell run `cd ~/Omniop-Ai && bash deploy/cloud-run.sh check`. It says what is wrong and what to do. GitHub also emails when its `uptime` check, four times a day, finds the site down.
- **The build failed:** scroll up in Cloud Shell to the first red error, take a screenshot and send it.
- **"Sign-in isn't available":** the GitHub keys aren't set yet (step 6).
- **GitHub says "redirect_uri is not associated":** the callback URL must match your address exactly.
- **The AI says it's busy or paused:** the free AI plan's per-minute or daily limit was reached; try again later.
- **A budget email arrived:** tell us before doing anything else, and we'll find what is costing money.
