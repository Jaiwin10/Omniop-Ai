import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import type { ServerEnv } from '@omniop/config';
import type { ExploreQuery, Plans } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { Mailer } from '@omniop/mail';
import type { Logger } from '@omniop/observability';
import { type ModelProvider, providerFor } from '@omniop/providers';
import { exploreModels, latestRates, modelDetail } from '@omniop/registry';
import { createSpendGuard } from '@omniop/spend';
import Fastify from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { registerAccessRoutes } from './modules/access/routes';
import { registerFeedbackRoutes } from './modules/admin/feedback';
import { registerPeopleRoutes } from './modules/admin/people';
import { registerSystemRoutes } from './modules/admin/system';
import { registerAiRoutes } from './modules/ai/routes';
import { createAuth } from './modules/auth/auth';
import { registerAuthRoutes } from './modules/auth/routes';
import { createGuards } from './modules/auth/viewer';
import { registerBlueprintRoutes } from './modules/blueprint/routes';
import { registerChatRoutes } from './modules/chat/routes';
import { registerCodeCheckRoutes } from './modules/code-check/routes';
import { registerCodingToolRoutes } from './modules/coding-tools/routes';
import { registerDraftRoutes } from './modules/drafts/routes';
import { registerEconomicsRoutes } from './modules/economics/routes';
import { registerExplorerRoutes } from './modules/explorer/routes';
import { registerHandoffRoutes } from './modules/handoff/routes';
import { registerMeRoutes } from './modules/me/routes';
import { registerCatalogRefreshRoute } from './modules/ops/catalog-refresh';
import { createQuotas } from './modules/plans/quotas';
import { registerProjectRoutes } from './modules/projects/routes';
import { registerAdviceRoutes } from './modules/prooflab/advice';
import { registerChoiceRoutes } from './modules/prooflab/choice';
import { registerCounterRoutes } from './modules/prooflab/counter';
import { registerJudgeRoutes } from './modules/prooflab/judge';
import { type ByokFactory, registerKeyRoutes, vaultFrom } from './modules/prooflab/keys';
import { createRunner } from './modules/prooflab/runner';
import { registerRunRoutes } from './modules/prooflab/runs';
import { registerSetRoutes } from './modules/prooflab/sets';
import { registerRateRoutes } from './modules/rates/routes';
import { registerRegistryRoutes } from './modules/registry/routes';
import { registerTwinRoutes } from './modules/twin/routes';
import { registerWatchRoutes } from './modules/watch/routes';
import { registerErrorHandling, tooManyRequests } from './plugins/errors';
import { registerMetrics } from './plugins/metrics';
import { rateLimitKey } from './plugins/rate-key';
import { pgRateLimitStore, type RateCounter } from './plugins/rate-store';
import { generateRequestId, registerRequestIdHeader } from './plugins/request-id';
import type { ReadinessCheck } from './readiness';
import { registerHealthRoutes } from './routes/health';

export type AppDeps = {
  env: ServerEnv;
  /** Structured logger; omit in tests for silence. */
  logger?: Logger;
  version: string;
  readinessChecks: Record<string, ReadinessCheck>;
  db: Database;
  mailer: Mailer;
  /** Clock for invite expiry and session freshness; tests may fix it. */
  now?: () => Date;
  /** The model provider for chat; without one, AI features say they are unavailable. */
  provider?: ModelProvider | null;
  /** Adapters for people's own keys (ProofLab); defaults to the real provider SDKs. */
  byokProvider?: ByokFactory;
  /** Plans and their limits; tests pass small ones. */
  plans?: Plans;
  /**
   * How often to look for ProofLab runs whose process went away, and resume them (KI-55). Omitted
   * (tests) means runs execute only where they were started.
   */
  resumeRunsEveryMs?: number;
  /** Shared rate-limit counters (RATE_LIMIT_STORE=postgres); omitted means in-memory per process. */
  rateCounter?: RateCounter;
};

function createInstance(logger: Logger | undefined, trustProxy: false | string[] = false) {
  return (
    Fastify({
      trustProxy,
      ...(logger ? { loggerInstance: logger } : { logger: false }),
      genReqId: generateRequestId,
      requestIdHeader: false,
    })
      .withTypeProvider<ZodTypeProvider>()
      // Guards (sign-in, admin, same origin) run before input validation, so a refused caller
      // learns nothing about what a route accepts. Every route's preHandler is a guard.
      .addHook('onRoute', (route) => {
        if (!route.preHandler) return;
        const asList = <T>(value: T | T[] | undefined) =>
          value === undefined ? [] : Array.isArray(value) ? value : [value];
        route.preValidation = [
          ...asList(route.preValidation),
          ...asList(route.preHandler),
        ] as typeof route.preValidation;
        route.preHandler = undefined;
      })
  );
}

export type App = ReturnType<typeof createInstance>;

/** Assembles the API without listening, so tests can inject requests and add routes. */
export async function buildApp(deps: AppDeps): Promise<App> {
  const app = createInstance(deps.logger, deps.env.trustProxy);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerRequestIdHeader(app);
  registerMetrics(app);
  registerErrorHandling(app, { exposeErrors: deps.env.nodeEnv !== 'production' });

  await app.register(helmet);
  await app.register(rateLimit, {
    max: deps.env.rateLimitMax,
    timeWindow: deps.env.rateLimitWindowMs,
    keyGenerator: rateLimitKey,
    errorResponseBuilder: () => tooManyRequests(),
    // A database outage already fails readiness; limits are not what should take requests down.
    ...(deps.rateCounter ? { store: pgRateLimitStore(deps.rateCounter), skipOnError: true } : {}),
  });
  await app.register(swagger, {
    openapi: { info: { title: 'Omniop API', version: deps.version } },
    transform: jsonSchemaTransform,
  });

  registerHealthRoutes(app, {
    version: deps.version,
    readinessChecks: deps.readinessChecks,
    readinessTimeoutMs: deps.env.readinessTimeoutMs,
    publicDetails: deps.env.nodeEnv !== 'production',
  });
  // The full API description helps attackers more than people; it stays local-only (KI-14).
  if (deps.env.nodeEnv !== 'production') {
    app.get('/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());
  }

  const auth = createAuth({
    db: deps.db,
    env: deps.env,
    mailer: deps.mailer,
    ...(deps.logger ? { logger: deps.logger } : {}),
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.rateCounter ? { rateCounter: deps.rateCounter } : {}),
  });
  const guards = createGuards({ auth, db: deps.db, env: deps.env });
  app.decorateRequest('viewer', null);
  app.decorate('guards', guards);
  registerAuthRoutes(app, { auth, env: deps.env, mailer: deps.mailer, guards });
  const now = deps.now ?? (() => new Date());
  registerAccessRoutes(app, { db: deps.db, env: deps.env, mailer: deps.mailer, now });
  const quotas = createQuotas({ db: deps.db, now, ...(deps.plans ? { plans: deps.plans } : {}) });
  registerPeopleRoutes(app, { db: deps.db, env: deps.env, now });
  registerSystemRoutes(app, {
    db: deps.db,
    env: deps.env,
    now,
    version: deps.version,
    plans: quotas.plans,
    readinessChecks: deps.readinessChecks,
  });
  registerFeedbackRoutes(app, { db: deps.db, now });
  registerMeRoutes(app, { db: deps.db, auth, now });
  registerDraftRoutes(app, { db: deps.db, now });
  registerRateRoutes(app, { db: deps.db });
  registerRegistryRoutes(app, { db: deps.db, now });
  registerExplorerRoutes(app, { db: deps.db, now });
  registerCodeCheckRoutes(app, { webOrigin: deps.env.webOrigin });
  const guard = createSpendGuard({
    db: deps.db,
    limits: {
      monthlyUsd: deps.env.aiMonthlyHardLimitUsd,
      userDailyUsd: deps.env.aiUserDailyLimitUsd,
      dailyCalls: {
        chat: deps.env.aiChatDailyMessages,
        extraction: deps.env.aiExtractionDaily,
        // Drafting ProofLab examples is a call of the same size, so it gets the same daily limit.
        drafting: deps.env.aiExtractionDaily,
      },
    },
    now,
  });
  registerAiRoutes(app, { guard });
  registerBlueprintRoutes(app, { db: deps.db, now, quotas });
  registerEconomicsRoutes(app, { db: deps.db });
  registerTwinRoutes(app, { db: deps.db });
  const vault = vaultFrom(deps.env.keyEncryptionKey, deps.env.keyEncryptionKeysPrevious);
  const byok = deps.byokProvider ?? providerFor;
  registerKeyRoutes(app, { db: deps.db, vault, byok, now });
  registerSetRoutes(app, {
    db: deps.db,
    provider: deps.provider ?? null,
    guard,
    model: deps.env.aiExtractionModel,
  });
  const runner = createRunner({
    db: deps.db,
    vault,
    byok,
    now,
    ...(deps.logger ? { logger: deps.logger } : {}),
  });
  registerRunRoutes(app, { db: deps.db, runner, now, quotas });
  registerAdviceRoutes(app, { db: deps.db, vault, byok, now });
  registerJudgeRoutes(app, { db: deps.db, vault, byok, now });
  registerChoiceRoutes(app, { db: deps.db, now, quotas });
  registerCounterRoutes(app, { db: deps.db, vault, byok, now, quotas });
  registerWatchRoutes(app, { db: deps.db, now });
  registerHandoffRoutes(app, { db: deps.db, now, quotas });
  const { resumeRunsEveryMs } = deps;
  if (resumeRunsEveryMs) {
    app.addHook('onReady', async () => runner.startPolling(resumeRunsEveryMs));
  }
  app.addHook('onClose', async () => runner.shutdown());
  registerProjectRoutes(app, {
    db: deps.db,
    provider: deps.provider ?? null,
    guard,
    model: deps.env.aiExtractionModel,
    quotas,
  });
  const catalog = {
    explore: (query: ExploreQuery) => exploreModels(deps.db, query, now()),
    detail: (provider: string, model: string) => modelDetail(deps.db, provider, model, now()),
    rates: () => latestRates(deps.db),
  };
  registerChatRoutes(app, {
    db: deps.db,
    provider: deps.provider ?? null,
    guard,
    model: deps.env.aiChatModel,
    now,
    catalog,
    quotas,
  });
  registerCodingToolRoutes(app, { db: deps.db, now, catalog, version: deps.version });
  registerCatalogRefreshRoute(app, {
    db: deps.db,
    now,
    ...(deps.env.catalogRefreshToken ? { token: deps.env.catalogRefreshToken } : {}),
  });

  return app;
}
