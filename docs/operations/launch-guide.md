# Launch guide: putting Omniop online for ₹0

Plain steps for the founder. About 45 minutes. Never paste keys or passwords into chat, email or the repository: only into the service's own settings page. Never choose a paid plan or turn on billing anywhere.

What you get: a public site at a free address like `https://omniop.onrender.com`. People sign in with GitHub (and Google, if you set it up). Good to know:
- **It sleeps.** After 15 minutes with no visitors, the first visit takes about a minute to wake it up.
- **Free AI plan.** Google may use what people send to the AI to improve its products. Omniop's privacy page and a note next to the chat say so automatically.
- **No email sign-in** until you own a domain (free email services only send to your own inbox).

## 1. Database (Neon, free)
1. Go to **neon.tech** → sign up with GitHub.
2. **Create project**: name `omniop`, region **AWS Asia Pacific (Singapore)**, Free plan.
3. Copy the **connection string** (starts with `postgresql://`).

## 2. AI key (Google AI Studio, free)
1. Go to **aistudio.google.com** → sign in → **Get API key** → **Create API key**.
2. Copy it. Do **not** turn on billing.

## 3. Website (Render, free)
1. Go to **render.com** → sign up with GitHub.
2. **New → Blueprint** → choose **Omniop-Ai**. It should show **one** service, `omniop`, marked **Free**. If it shows a price, stop and tell me.
3. Fill in:

| Setting | What to paste |
|---|---|
| `DATABASE_URL` | the Neon connection string |
| `WEB_ORIGIN` | `https://omniop.onrender.com` (fix in step 5 if Render picks a different address) |
| `ADMIN_EMAILS` | the email address on your GitHub account |
| `GEMINI_API_KEY` | the Google AI Studio key |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | leave blank for now (step 4) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | leave blank (optional, step 6) |
| `CONTACT_EMAIL` | a public contact address (optional) |

4. Click **Deploy Blueprint**. The first deploy takes 10–15 minutes.
5. When it's live, look at the address at the top of the service page. If it isn't `https://omniop.onrender.com`, go to **Environment**, set `WEB_ORIGIN` to the real address, and save.
6. In **Environment**, reveal `KEY_ENCRYPTION_KEY` and save a copy in a password manager.

## 4. "Continue with GitHub" (free)
1. On GitHub: **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. **Application name** `Omniop`. **Homepage URL**: your site address. **Authorization callback URL**: your site address + `/api/v1/auth/callback/github` (for example `https://omniop.onrender.com/api/v1/auth/callback/github`).
3. **Register application** → copy the **Client ID** → **Generate a new client secret** → copy it.
4. In Render: **omniop → Environment** → set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` → **Save, rebuild and deploy**.

## 5. Check it works
1. Open your site (wait up to a minute if it's asleep). Click **Sign in → Continue with GitHub**.
2. Open **Admin → System**: the database should be working and the model catalog loaded.
3. Ask the chat a question and create a project.

## 6. "Continue with Google" (optional, free)
1. At **console.cloud.google.com**: create a project → **APIs & Services → OAuth consent screen** → External → fill in the app name and your email → publish.
2. **Credentials → Create credentials → OAuth client ID → Web application**. **Authorized redirect URI**: your site address + `/api/v1/auth/callback/google`.
3. Copy the client ID and secret into Render (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) and redeploy.

## 7. Share the link
Anyone can sign up (`SIGNUP_MODE=open`). To go back to invite-only, set `SIGNUP_MODE` to `invite`.

## If something goes wrong
- **Deploy failed:** the service page → **Events** → open the failed deploy's logs and send me a screenshot.
- **"Sign-in isn't available":** the GitHub keys aren't set yet (step 4).
- **GitHub says "redirect_uri is not associated":** the callback URL in the GitHub app must match your site address exactly.
- **AI says it's busy or paused:** the free Gemini plan has per-minute and daily limits; try again later.

## Later: the paid setup (always on, email sign-in, private AI)
When you're ready to spend (about USD 21 a month plus a domain): copy `docs/operations/render-paid.yaml` over `render.yaml`, set up Resend with your domain, turn on Gemini billing and set `AI_PROVIDER_TIER=paid` so the privacy copy goes back to "never used to train AI models". Ask me and I'll switch it over.
