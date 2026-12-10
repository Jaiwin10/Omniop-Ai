# Launch guide: putting Omniop online

Plain steps for the founder. About an hour. Never paste keys or passwords into chat, email or the repository: only into the service's own settings page.

Costs to start: Render about USD 21 a month (three services; confirm on [render.com/pricing](https://render.com/pricing)), up to USD 10 a month of AI (Omniop's hard cap), a domain (paid yearly). Neon and Resend free plans.

## 1. Domain
Buy a domain from any registrar (for example omniop.app). You need it for email and for the site's address.

## 2. Database (Neon, free)
1. Sign up at neon.tech and create a project. Region: **AWS Asia Pacific (Singapore)**, the same region as the Render services.
2. Copy the **connection string** (starts with `postgresql://`). You paste it into Render in step 5.

## 3. Email (Resend, free)
1. Sign up at resend.com → **Domains** → add your domain.
2. Copy the records Resend shows into your domain's **DNS** settings at your registrar. Wait until Resend shows the domain as verified.
3. **API Keys** → create a key with sending access. Copy it for step 5.
4. Decide the sender, for example `Omniop <hello@your-domain>`.

## 4. AI key (Google AI Studio)
1. At aistudio.google.com → **Get API key** → create a key.
2. **Turn on billing** for that key's project. On the free tier Google may use the data to improve its products, which breaks Omniop's privacy promise. Omniop never spends more than its USD 10 monthly cap.

## 5. Hosting (Render)
1. Sign up at render.com, add a card, and connect your GitHub account.
2. **New → Blueprint** → choose the **Omniop-Ai** repository. Render reads `render.yaml` and shows three services: `omniop-web`, `omniop-api`, `omniop-worker`.
3. Fill in the values it asks for:

| Setting | What to paste |
|---|---|
| `DATABASE_URL` | the Neon connection string |
| `WEB_ORIGIN` | `https://omniop-web.onrender.com` for now (step 6 changes it to your domain) |
| `ADMIN_EMAILS` | your email address |
| `GEMINI_API_KEY` | the Google AI Studio key |
| `RESEND_API_KEY` | the Resend key |
| `MAIL_FROM` | the sender, e.g. `Omniop <hello@your-domain>` |
| `CONTACT_EMAIL` | a public contact address for the privacy and terms pages (optional) |

4. Click **Deploy Blueprint**. The first deploy takes about 10–15 minutes. It sets up the database and loads the model catalog by itself.
5. Render creates `BETTER_AUTH_SECRET` and `KEY_ENCRYPTION_KEY` itself. Open **omniop-api → Environment**, reveal `KEY_ENCRYPTION_KEY` and save a copy in a password manager. If it is ever lost, people's saved API keys cannot be opened.
6. If Render gave the web service a different address than `omniop-web.onrender.com`, set `WEB_ORIGIN` on **omniop-api** to that address and click **Save, rebuild and deploy**.

## 6. Your own address
1. **omniop-web → Settings → Custom Domains** → add your domain. Copy the records it shows into your DNS.
2. When Render shows it as verified, set `WEB_ORIGIN` on **omniop-api** to `https://your-domain` and redeploy the API.

## 7. Check it works
1. Open the site, click **Sign in**, enter your email and use the code that arrives.
2. Open **Admin → System**: the database should be working, the catalog ingested, and "People's own API keys: can be stored".
3. Optional technical check (the API is private, so it is checked through the site): `scripts/smoke.sh https://your-domain https://your-domain/api`.

## 8. Open the doors
Share the link. Anyone can sign up with their email (`SIGNUP_MODE=open`). To go back to invite-only, set `SIGNUP_MODE` to `invite` on omniop-api.

## If something goes wrong
- **A deploy fails:** Render keeps the previous version running. Open the service → **Events** → the failed deploy's logs.
- **AI says it's paused:** the monthly AI cap was reached, or an admin paused AI on the Admin page.
- **No sign-in email:** check the domain is verified in Resend and `MAIL_FROM` uses that domain.
