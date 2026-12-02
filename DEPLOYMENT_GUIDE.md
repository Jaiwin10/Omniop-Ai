# Deployment guide

## Local development
_Completed during Slice 0; commands are verified before they are listed here._

## Environments
| Environment | Purpose | Status |
|---|---|---|
| Local | Development and tests | Slice 0 |
| CI | Automated checks on every push | Slice 0 |
| Staging | Pre-release validation on managed hosting | Slice 13 (cost approval required first) |
| Production | Private beta for invited users | After staging validation and founder approval |

## Managed hosting plan (not yet provisioned)
- **Web:** Vercel.
- **API and worker:** a managed container host: Render, Railway or Fly, chosen on value.
- **Database:** Neon PostgreSQL (with pgvector).

**No paid service is provisioned without an itemized monthly cost estimate approved by the founder.** The estimate will be added here before staging is created.

## Secrets
- Secrets are never committed. `.env.example` lists variable names and descriptions only.
- Production secrets live in each host's secret manager. Provider keys stored by users are encrypted at rest (envelope encryption) and never returned to clients.

## Backups and rollback
To be defined with the production database choice (Neon point-in-time restore, migration rollback procedure) before staging.
