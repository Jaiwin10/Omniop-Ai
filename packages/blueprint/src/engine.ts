import type {
  Assumption,
  Blueprint,
  BlueprintOption,
  Choice,
  Component,
  GraphEdge,
  GraphNode,
  Profile,
  ProjectBrief,
} from '@omniop/contracts';
import type { Candidate, Needs } from '@omniop/registry';
import { costNano, fromNano, toNano } from '@omniop/spend';

/** Tokens per call by capability: documented assumptions, shown to people and editable later. */
export const TOKENS: Partial<Record<Component['capability'], { in: number; out: number }>> = {
  summarization: { in: 2000, out: 300 },
  text_generation: { in: 500, out: 500 },
  chat_assistant: { in: 1500, out: 400 },
  classification: { in: 300, out: 20 },
  extraction: { in: 1500, out: 200 },
  translation: { in: 500, out: 600 },
  moderation: { in: 300, out: 10 },
  recommendations: { in: 500, out: 100 },
  document_parsing: { in: 3000, out: 1000 },
  ocr: { in: 1000, out: 500 },
  image_understanding: { in: 1000, out: 200 },
  code_generation: { in: 3000, out: 1500 },
  speech_to_text: { in: 1000, out: 300 },
  text_to_speech: { in: 300, out: 1000 },
  image_generation: { in: 100, out: 1300 },
};

type Requirement = { needs: Needs; text?: true } | { gap: string } | null;

/** Language work: the model must read and write text (KI-97: an image model once won "cheapest"). */
const TEXT_IN_OUT: Needs = { inputModalities: ['text'], outputModalities: ['text'] };

/**
 * Special-purpose models that read and write text but are not general language models: safety
 * filters, embedding and reranking models. Chosen only for the job they are built for (KI-97).
 */
const SAFETY_FILTER = /\b(guard|shield|safeguard|moderation)\b/i;
const NOT_GENERATIVE = /\b(embed|embedding|rerank|reranker)\b/i;

/** The name people see: a provider path such as accounts/x/models/name becomes its last part. */
export function readableName(candidate: Candidate): string {
  return candidate.displayName.split('/').pop() || candidate.modelKey;
}

/** Whether a candidate can do every one of these jobs, from its registry facts and its name. */
function suits(
  candidate: Candidate,
  jobs: Component[],
  requirement: (c: Component) => Requirement,
) {
  const name = `${candidate.displayName} ${candidate.modelKey}`;
  if (NOT_GENERATIVE.test(name)) return false;
  if (SAFETY_FILTER.test(name) && !jobs.every((j) => j.capability === 'moderation')) return false;
  return jobs.every((job) => {
    const req = requirement(job);
    if (!req || !('needs' in req)) return false;
    const { needs } = req;
    const t = TOKENS[job.capability] ?? { in: 500, out: 500 };
    return (
      (needs.inputModalities ?? []).every((m) => candidate.inputModalities.includes(m)) &&
      (needs.outputModalities ?? []).every((m) => candidate.outputModalities.includes(m)) &&
      (!needs.toolCall || candidate.toolCall) &&
      // One call's text must fit; an unknown context window is not held against a model.
      (candidate.contextWindow === undefined || candidate.contextWindow >= t.in + t.out)
    );
  });
}

/** What a model must do for this component; null for conventional software. */
function requirementFor(component: Component, brief: ProjectBrief): Requirement {
  if (component.verdict === 'no_ai') return null;
  switch (component.capability) {
    case 'ocr':
    case 'image_understanding':
      return { needs: { inputModalities: ['image'], outputModalities: ['text'] } };
    case 'document_parsing':
      return { needs: { inputModalities: ['pdf'], outputModalities: ['text'] } };
    case 'speech_to_text':
      return { needs: { inputModalities: ['audio'], outputModalities: ['text'] } };
    case 'image_generation':
      return { needs: { outputModalities: ['image'] } };
    case 'text_to_speech':
      return { needs: { inputModalities: ['text'], outputModalities: ['audio'] } };
    case 'semantic_search':
      return {
        gap: 'Embedding models are not yet in Omniop’s registry, so retrieval cannot be priced yet.',
      };
    case 'chat_assistant':
      return {
        needs: brief.integrations.length > 0 ? { ...TEXT_IN_OUT, toolCall: true } : TEXT_IN_OUT,
        text: true,
      };
    default:
      return { needs: TEXT_IN_OUT, text: true };
  }
}

const PROFILES: { id: Profile; title: string; criterion: string }[] = [
  {
    id: 'cheapest',
    title: 'Cheapest working',
    criterion: 'Lowest estimated monthly cost among models that meet every requirement.',
  },
  {
    id: 'balanced',
    title: 'Balanced',
    criterion:
      'Cheapest model that also has a reasoning mode, a context window of at least 128,000 tokens and a release in the last 18 months.',
  },
  {
    id: 'capable',
    title: 'Most capable on paper',
    criterion:
      'Largest context window, then a reasoning mode, then the most recent release, among models costing at most 10 times the cheapest one for the same work; price only breaks ties. Not a quality ranking.',
  },
  {
    id: 'private',
    title: 'Privacy-first',
    criterion: 'Cheapest model with open weights, which you can host yourself.',
  },
];

const MONTHS_18 = 18 * 30.44 * 86_400_000;
/** "Most capable on paper" considers models costing at most this many times the cheapest. */
export const CAPABLE_MAX_TIMES = 10n;

function order(
  profile: Profile,
  list: Candidate[],
  cost: (c: Candidate) => bigint,
  now: Date,
): Candidate[] {
  const byCost = (a: Candidate, b: Candidate) =>
    cost(a) < cost(b) ? -1 : cost(a) > cost(b) ? 1 : 0;
  switch (profile) {
    case 'balanced':
      return list
        .filter(
          (c) =>
            c.reasoning &&
            (c.contextWindow ?? 0) >= 128_000 &&
            c.releaseDate !== undefined &&
            now.getTime() - Date.parse(c.releaseDate) <= MONTHS_18,
        )
        .sort(byCost);
    case 'capable': {
      // At most 10x the cheapest for the same work, so "capable" never means a frontier model
      // at a hundred times the price for a small job (KI-102, founder decision 2026-12-12).
      const costs = list.map(cost).filter((c) => c > 0n);
      const cheapest = costs.length ? costs.reduce((a, b) => (b < a ? b : a)) : 0n;
      const affordable =
        cheapest > 0n ? list.filter((c) => cost(c) <= cheapest * CAPABLE_MAX_TIMES) : list;
      return affordable.sort(
        (a, b) =>
          (b.contextWindow ?? 0) - (a.contextWindow ?? 0) ||
          Number(b.reasoning) - Number(a.reasoning) ||
          (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') ||
          byCost(a, b),
      );
    }
    default:
      return [...list].sort(byCost);
  }
}

/** A model the person chose after testing it on their own examples (ProofLab), with what it scored. */
export type Preferred = { providerId: string; modelKey: string; evidence: string };

type Input = {
  brief: ProjectBrief;
  components: Component[];
  candidates: (needs: Needs) => Candidate[];
  now: Date;
  preferred?: Preferred | null;
};

const TESTED_TITLE = 'Tested on your examples';
const testedCriterion = (name: string, evidence: string) =>
  `The model you chose after testing it on your own examples in ProofLab: ${name} (${evidence}). Parts it cannot do use the cheapest working model.`;

/**
 * Architecture options from registry facts and stated rules (no model call, no quality claims).
 * Language components share one model when one fits all of them; a need no priced model meets
 * is reported as a gap.
 */
export function buildBlueprint({
  brief,
  components,
  candidates,
  now,
  preferred,
}: Input): Blueprint {
  const users = brief.monthlyUsers ?? { value: 1000, origin: 'assumed' as const };
  const uses = brief.requestsPerUserPerMonth ?? { value: 20, origin: 'assumed' as const };
  const calls = Math.round(users.value * uses.value);
  const origin = (o: string) =>
    o === 'stated' || o === 'answered' || o === 'edited' ? o : 'assumed';
  const assumptions: Assumption[] = [
    {
      id: 'monthlyUsers',
      label: 'People per month',
      value: String(users.value),
      origin: origin(users.origin),
    },
    {
      id: 'requestsPerUserPerMonth',
      label: 'Uses per person per month (one call per AI part per use)',
      value: String(uses.value),
      origin: origin(uses.origin),
    },
  ];
  const requirements = new Map(components.map((c) => [c.id, requirementFor(c, brief)]));
  for (const c of components) {
    const tokens = TOKENS[c.capability];
    const req = requirements.get(c.id);
    if (tokens && req && 'needs' in req) {
      assumptions.push({
        id: `tokens:${c.capability}`,
        label: `Tokens per call for ${c.name.toLowerCase()} (in / out)`,
        value: `${tokens.in} / ${tokens.out}`,
        origin: 'assumed',
      });
    }
  }

  const costOf = (candidate: Candidate, component: Component) => {
    const t = TOKENS[component.capability] ?? { in: 500, out: 500 };
    return costNano(
      { inputPerM: candidate.inputPerM, outputPerM: candidate.outputPerM },
      { inputTokens: calls * t.in, outputTokens: calls * t.out, cachedInputTokens: 0 },
    );
  };
  const language = components.filter((c) => {
    const req = requirements.get(c.id);
    return Boolean(req && 'needs' in req && req.text);
  });
  const requirementOf = (c: Component) => requirements.get(c.id) ?? null;
  const sensitive = brief.sensitiveData?.value === true || brief.dataResidency !== undefined;

  const isPreferred = (c: Candidate) =>
    preferred !== undefined &&
    preferred !== null &&
    c.providerId === preferred.providerId &&
    c.modelKey === preferred.modelKey;
  // The tested option comes first, so a person who chose a model sees it at the top.
  const profiles = preferred
    ? [{ id: 'tested' as const, title: TESTED_TITLE, criterion: '' }, ...PROFILES]
    : PROFILES;
  const options: BlueprintOption[] = [];
  for (const profile of profiles) {
    if (profile.id === 'private' && !sensitive) continue;
    const extra: Needs = profile.id === 'private' ? { openWeights: true } : {};
    let usedPreferred: Candidate | undefined;
    const pick = (needs: Needs, forComponents: Component[]) => {
      const fit = candidates({ ...needs, ...extra }).filter((c) =>
        suits(c, forComponents, requirementOf),
      );
      if (profile.id === 'tested') {
        const chosen = fit.find(isPreferred);
        if (chosen) {
          usedPreferred = chosen;
          return chosen;
        }
      }
      return order(
        profile.id === 'tested' ? 'cheapest' : profile.id,
        fit,
        (c) => forComponents.reduce((sum, comp) => sum + costOf(c, comp), 0n),
        now,
      )[0];
    };
    // One model for all language work when one fits.
    const shared = language.length
      ? pick(
          {
            ...TEXT_IN_OUT,
            toolCall:
              language.some((c) => {
                const req = requirements.get(c.id);
                return Boolean(req && 'needs' in req && req.needs.toolCall);
              }) || undefined,
          },
          language,
        )
      : undefined;
    const choices: Choice[] = components.map((component) => {
      const base = {
        componentId: component.id,
        capability: component.capability,
        componentName: component.name,
        verdict: component.verdict,
        callsPerMonth: calls,
        tokensInPerCall: TOKENS[component.capability]?.in ?? 0,
        tokensOutPerCall: TOKENS[component.capability]?.out ?? 0,
      };
      const req = requirements.get(component.id);
      if (!req) {
        return {
          ...base,
          kind: 'conventional',
          model: null,
          why: `${component.reason} ${component.nonAiOption}`,
          monthlyUsd: null,
          callsPerMonth: 0,
          tokensInPerCall: 0,
          tokensOutPerCall: 0,
        };
      }
      if ('gap' in req)
        return { ...base, kind: 'gap', model: null, why: req.gap, monthlyUsd: null };
      const chosen = language.includes(component) ? shared : pick(req.needs, [component]);
      if (!chosen) {
        return {
          ...base,
          kind: 'gap',
          model: null,
          why: 'No priced model in the registry meets this need under this option’s criteria.',
          monthlyUsd: null,
        };
      }
      const simpler =
        component.verdict === 'ai_optional'
          ? ` A simpler option may be enough: ${component.nonAiOption}`
          : '';
      return {
        ...base,
        kind: 'model',
        model: {
          offeringId: chosen.offeringId,
          providerId: chosen.providerId,
          modelKey: chosen.modelKey,
          displayName: readableName(chosen),
          inputPerM: chosen.inputPerM,
          outputPerM: chosen.outputPerM,
          ...(chosen.cachedInputPerM ? { cachedInputPerM: chosen.cachedInputPerM } : {}),
          stale: chosen.stale,
        },
        why: `${readableName(chosen)} from ${chosen.providerId}: USD ${chosen.inputPerM} per million input tokens and USD ${chosen.outputPerM} per million output tokens.${simpler}`,
        monthlyUsd: fromNano(costOf(chosen, component)),
      };
    });
    // A tested option that could not use the tested model anywhere says nothing new.
    if (profile.id === 'tested' && !usedPreferred) continue;
    const criterion =
      profile.id === 'tested' && usedPreferred && preferred
        ? testedCriterion(readableName(usedPreferred), preferred.evidence)
        : profile.criterion;
    const total = choices.reduce((sum, c) => sum + (c.monthlyUsd ? toNano(c.monthlyUsd) : 0n), 0n);
    const notes: string[] = [];
    if (profile.id === 'private')
      notes.push('Open-weight models can be self-hosted; hosting cost not included.');
    if (choices.some((c) => c.model?.stale))
      notes.push('Some prices have not been re-confirmed for over a week.');
    if (
      choices.some(
        (c) =>
          ['image_generation', 'text_to_speech', 'speech_to_text'].includes(c.capability) &&
          c.kind === 'model',
      )
    ) {
      notes.push(
        'Image and audio models are often priced per image or minute; this estimate uses token prices only.',
      );
    }
    const signature = choices
      .map((c) => `${c.componentId}:${c.model?.offeringId ?? c.kind}`)
      .join('|');
    const same = options.find(
      (o) =>
        o.choices.map((c) => `${c.componentId}:${c.model?.offeringId ?? c.kind}`).join('|') ===
        signature,
    );
    if (same) {
      same.profiles.push(profile.id);
      continue;
    }
    options.push({
      profiles: [profile.id],
      title: profile.title,
      criterion,
      choices,
      monthlyUsd: fromNano(total),
      rangeUsd: { low: fromNano(total / 2n), high: fromNano(total * 2n) },
      notes,
      graph: buildGraph(choices),
    });
  }
  for (const o of options) {
    if (o.profiles.length > 1) {
      const tested = o.profiles[0] === 'tested' ? o.criterion : undefined;
      o.title = o.profiles
        .map((p) => (p === 'tested' ? TESTED_TITLE : PROFILES.find((x) => x.id === p)?.title))
        .join(' · ');
      o.criterion = `The same models win under every rule here: ${o.profiles
        .map((p) => (p === 'tested' ? tested : PROFILES.find((x) => x.id === p)?.criterion))
        .join(' ')}`;
    }
  }
  return { options, assumptions };
}

/** The option as a graph: your application → its parts → the models they call → who bills for them. */
export function buildGraph(choices: Choice[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = new Map<string, GraphNode>([
    ['app', { key: 'app', kind: 'app', label: 'Your application', monthlyUsd: null }],
  ]);
  const edges: GraphEdge[] = [];
  const add = (node: GraphNode) => {
    const existing = nodes.get(node.key);
    if (existing?.monthlyUsd && node.monthlyUsd) {
      existing.monthlyUsd = fromNano(toNano(existing.monthlyUsd) + toNano(node.monthlyUsd));
    } else if (!existing) nodes.set(node.key, node);
  };
  for (const c of choices) {
    const component = `component:${c.componentId}`;
    add({ key: component, kind: 'component', label: c.componentName, monthlyUsd: c.monthlyUsd });
    edges.push({ from: 'app', to: component, kind: 'depends_on' });
    if (!c.model) continue;
    const model = `model:${c.model.providerId}/${c.model.modelKey}`;
    const provider = `provider:${c.model.providerId}`;
    add({ key: model, kind: 'model', label: c.model.displayName, monthlyUsd: c.monthlyUsd });
    add({ key: provider, kind: 'provider', label: c.model.providerId, monthlyUsd: null });
    edges.push({ from: component, to: model, kind: 'calls' });
    if (!edges.some((e) => e.from === model && e.to === provider)) {
      edges.push({ from: model, to: provider, kind: 'costs_through' });
    }
  }
  return { nodes: [...nodes.values()], edges };
}

/** Every USD amount in a text must be one of the evidence values; returns the ones that are not. */
export function checkGrounding(text: string, evidence: readonly string[]): string[] {
  const allowed = new Set(evidence);
  return [...text.matchAll(/USD\s+(\d[\d,]*(?:\.\d+)?)/g)]
    .map((m) => m[1] ?? '')
    .filter((value) => !allowed.has(value));
}
