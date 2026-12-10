import type { HandoffSnapshot } from '@omniop/contracts';

const OFFERING = '6f1c2d1e-0000-4000-8000-000000000001';

/** A realistic approved option for tests: support assistant with summaries, chat and payments. */
export function fixtureSnapshot(overrides: Partial<HandoffSnapshot> = {}): HandoffSnapshot {
  return {
    version: 1,
    approvedAt: '2026-12-10T09:00:00.000Z',
    approvedBy: 'Ana Founder',
    project: {
      id: '6f1c2d1e-0000-4000-8000-0000000000f1',
      title: 'Support assistant',
      description:
        'A support assistant for 1,000 users that summarises tickets, chats with customers and takes payments.',
      briefVersion: 3,
    },
    brief: {
      summary:
        'A support assistant that summarises tickets, chats with customers and takes payments.',
      capabilities: [
        { id: 'summarization', origin: 'stated', quote: 'summarises tickets' },
        { id: 'chat_assistant', origin: 'stated', quote: 'chats with customers' },
        { id: 'payments', origin: 'stated', quote: 'takes payments' },
      ],
      monthlyUsers: { value: 1000, origin: 'stated', quote: '1,000 users' },
      sensitiveData: { value: true, origin: 'answered' },
      latency: { value: 'interactive', origin: 'assumed' },
      integrations: [{ value: 'Zendesk', origin: 'stated', quote: 'Zendesk' }],
      constraints: [{ value: 'Must work in English and Spanish', origin: 'edited' }],
      skippedQuestions: ['budget'],
    },
    components: [
      {
        id: 'summarization',
        capability: 'summarization',
        name: 'Summaries',
        purpose: 'Shortening long text into the points that matter.',
        verdict: 'ai_needed',
        reason: 'Writing a faithful summary of free text needs a language model.',
        nonAiOption: 'Showing the first paragraphs or highlights.',
        aiOption: 'A language model.',
        costDrivers: ['Length of each ticket'],
        risks: ['A summary can leave out something important'],
      },
      {
        id: 'chat_assistant',
        capability: 'chat_assistant',
        name: 'Conversational assistant',
        purpose: 'An assistant people talk to in natural language.',
        verdict: 'ai_needed',
        reason: 'Open-ended conversation needs a language model.',
        nonAiOption: 'Guided menus or FAQs.',
        aiOption: 'A language model with retrieval over your content.',
        costDrivers: ['Messages per conversation'],
        risks: ['It can answer confidently and wrongly'],
      },
      {
        id: 'payments',
        capability: 'payments',
        name: 'Payments',
        purpose: 'Charging customers.',
        verdict: 'no_ai',
        reason: 'Money calculations must be exact and auditable.',
        nonAiOption: 'A payment provider and deterministic billing code.',
        aiOption: null,
        costDrivers: [],
        risks: [],
      },
    ],
    design: {
      generation: 2,
      option: {
        profiles: ['cheapest'],
        title: 'Cheapest working',
        criterion: 'Lowest estimated monthly cost among models that meet every requirement.',
        choices: [
          {
            componentId: 'summarization',
            capability: 'summarization',
            componentName: 'Summaries',
            verdict: 'ai_needed',
            kind: 'model',
            model: {
              offeringId: OFFERING,
              providerId: 'anthropic',
              modelKey: 'claude-haiku-4-5',
              displayName: 'Claude Haiku 4.5',
              inputPerM: '1',
              outputPerM: '5',
              stale: false,
            },
            why: 'Claude Haiku 4.5 from anthropic: USD 1 per million input tokens and USD 5 per million output tokens.',
            callsPerMonth: 20000,
            tokensInPerCall: 2000,
            tokensOutPerCall: 300,
            monthlyUsd: '70.000000000',
          },
          {
            componentId: 'chat_assistant',
            capability: 'chat_assistant',
            componentName: 'Conversational assistant',
            verdict: 'ai_needed',
            kind: 'model',
            model: {
              offeringId: OFFERING,
              providerId: 'anthropic',
              modelKey: 'claude-haiku-4-5',
              displayName: 'Claude Haiku 4.5',
              inputPerM: '1',
              outputPerM: '5',
              stale: false,
            },
            why: 'The same model serves every language part.',
            callsPerMonth: 20000,
            tokensInPerCall: 1500,
            tokensOutPerCall: 400,
            monthlyUsd: '70.000000000',
          },
          {
            componentId: 'payments',
            capability: 'payments',
            componentName: 'Payments',
            verdict: 'no_ai',
            kind: 'conventional',
            model: null,
            why: 'A payment provider and deterministic billing code.',
            callsPerMonth: 0,
            tokensInPerCall: 0,
            tokensOutPerCall: 0,
            monthlyUsd: null,
          },
        ],
        monthlyUsd: '140.000000000',
        rangeUsd: { low: '70.000000000', high: '280.000000000' },
        notes: ['Prices are catalog list prices; free tiers are not counted.'],
        graph: {
          nodes: [
            { key: 'app', kind: 'app', label: 'Your application', monthlyUsd: null },
            {
              key: 'component:summarization',
              kind: 'component',
              label: 'Summaries',
              monthlyUsd: '70.000000000',
            },
            {
              key: 'component:chat_assistant',
              kind: 'component',
              label: 'Conversational assistant',
              monthlyUsd: '70.000000000',
            },
            { key: 'component:payments', kind: 'component', label: 'Payments', monthlyUsd: null },
            {
              key: 'model:anthropic/claude-haiku-4-5',
              kind: 'model',
              label: 'Claude Haiku 4.5',
              monthlyUsd: null,
            },
            { key: 'provider:anthropic', kind: 'provider', label: 'anthropic', monthlyUsd: null },
          ],
          edges: [
            { from: 'app', to: 'component:summarization', kind: 'depends_on' },
            { from: 'app', to: 'component:chat_assistant', kind: 'depends_on' },
            { from: 'app', to: 'component:payments', kind: 'depends_on' },
            {
              from: 'component:summarization',
              to: 'model:anthropic/claude-haiku-4-5',
              kind: 'calls',
            },
            {
              from: 'component:chat_assistant',
              to: 'model:anthropic/claude-haiku-4-5',
              kind: 'calls',
            },
            {
              from: 'model:anthropic/claude-haiku-4-5',
              to: 'provider:anthropic',
              kind: 'costs_through',
            },
          ],
        },
      },
      assumptions: [
        { id: 'monthlyUsers', label: 'People a month', value: '1,000', origin: 'stated' },
        {
          id: 'requestsPerUserPerMonth',
          label: 'Uses per person per month',
          value: '20',
          origin: 'assumed',
        },
      ],
    },
    evidence: [
      {
        providerId: 'anthropic',
        modelKey: 'claude-haiku-4-5',
        displayName: 'Claude Haiku 4.5',
        fields: {
          input_price: {
            value: '1',
            status: 'single-source',
            sources: [
              {
                sourceName: 'LiteLLM model prices',
                value: '1',
                lastConfirmedAt: '2026-12-09T03:00:00.000Z',
              },
            ],
          },
          output_price: {
            value: '5',
            status: 'single-source',
            sources: [
              {
                sourceName: 'LiteLLM model prices',
                value: '5',
                lastConfirmedAt: '2026-12-09T03:00:00.000Z',
              },
            ],
          },
        },
      },
    ],
    economics: null,
    proof: null,
    watch: null,
    ...overrides,
  };
}
