import { z } from 'zod';

/** The fixed vocabulary of capabilities a project can need. The model may only choose from it. */
export const CAPABILITY_IDS = [
  'user_accounts',
  'payments',
  'data_storage',
  'structured_search',
  'notifications',
  'file_upload',
  'document_parsing',
  'ocr',
  'semantic_search',
  'summarization',
  'text_generation',
  'chat_assistant',
  'classification',
  'extraction',
  'translation',
  'speech_to_text',
  'text_to_speech',
  'image_understanding',
  'image_generation',
  'recommendations',
  'moderation',
  'analytics',
  'scheduling',
  'code_generation',
] as const;
export const CapabilityId = z.enum(CAPABILITY_IDS);
export type CapabilityId = z.infer<typeof CapabilityId>;

/** Where a fact came from: said in the description, assumed, answered to a question, or edited. */
export const Origin = z.enum(['stated', 'assumed', 'answered', 'edited']);
export type Origin = z.infer<typeof Origin>;

const fact = <T extends z.ZodType>(value: T) =>
  z.object({ value, origin: Origin, quote: z.string().max(300).optional() });

export const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP'] as const;

export const QuestionId = z.enum([
  'monthlyUsers',
  'budget',
  'sensitiveData',
  'languages',
  'latency',
]);
export type QuestionId = z.infer<typeof QuestionId>;

export const ProjectBrief = z.object({
  summary: z.string().trim().min(1).max(500),
  productType: fact(z.string().trim().min(1).max(120)).optional(),
  capabilities: z
    .array(z.object({ id: CapabilityId, origin: Origin, quote: z.string().max(300).optional() }))
    .max(24)
    .default([]),
  monthlyUsers: fact(z.number().int().min(1).max(1_000_000_000)).optional(),
  requestsPerUserPerMonth: fact(z.number().min(0).max(1_000_000)).optional(),
  budget: fact(
    z.object({ amount: z.number().min(0).max(1_000_000_000), currency: z.enum(CURRENCIES) }),
  ).optional(),
  languages: fact(z.array(z.string().trim().min(1).max(40)).min(1).max(20)).optional(),
  sensitiveData: fact(z.boolean()).optional(),
  dataResidency: fact(z.string().trim().min(1).max(80)).optional(),
  latency: fact(z.enum(['interactive', 'batch'])).optional(),
  integrations: z
    .array(fact(z.string().trim().min(1).max(120)))
    .max(20)
    .default([]),
  constraints: z
    .array(fact(z.string().trim().min(1).max(300)))
    .max(20)
    .default([]),
  /** Questions the person chose to skip, so they are not asked again. */
  skippedQuestions: z.array(QuestionId).max(5).default([]),
});
export type ProjectBrief = z.infer<typeof ProjectBrief>;

export const Verdict = z.enum(['no_ai', 'ai_optional', 'ai_needed']);
export type Verdict = z.infer<typeof Verdict>;

export const Component = z.object({
  id: z.string(),
  capability: CapabilityId,
  name: z.string(),
  purpose: z.string(),
  verdict: Verdict,
  reason: z.string(),
  nonAiOption: z.string(),
  aiOption: z.string().nullable(),
  costDrivers: z.array(z.string()),
  risks: z.array(z.string()),
});
export type Component = z.infer<typeof Component>;

export const Question = z.object({
  id: QuestionId,
  prompt: z.string(),
  kind: z.enum(['number', 'money', 'yes_no', 'languages', 'choice']),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  defaultLabel: z.string(),
});
export type Question = z.infer<typeof Question>;

export const Answer = z.object({
  id: QuestionId,
  /** Typed per question: a number, { amount, currency }, a boolean, a list of languages or a choice. */
  value: z.unknown().optional(),
  skip: z.literal(true).optional(),
});
export type Answer = z.infer<typeof Answer>;

export const CreateProjectRequest = z.object({ description: z.string().trim().min(1).max(20_000) });
export const UpdateBriefRequest = z.object({ brief: ProjectBrief });
export const AnswersRequest = z.object({ answers: z.array(Answer).max(5) });

export const ProjectSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(['draft', 'confirmed']),
  updatedAt: z.iso.datetime(),
});
export const ProjectList = z.object({ projects: z.array(ProjectSummary) });

/** A project as the intake screen shows it: the latest brief, open questions and components. */
export const ProjectView = z.object({
  project: z.object({
    id: z.uuid(),
    title: z.string(),
    description: z.string(),
    status: z.enum(['draft', 'confirmed']),
    version: z.number().int(),
    source: z.enum(['extracted', 'answered', 'edited']),
    conversationId: z.uuid().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  }),
  brief: ProjectBrief,
  questions: z.array(Question),
  components: z.array(Component),
});
export type ProjectView = z.infer<typeof ProjectView>;
