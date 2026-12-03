import type { RefusalReason } from '@omniop/spend';

/** How a spend-guard refusal is answered, the same way by every AI feature. */
export const REFUSALS: Record<RefusalReason, { status: number; code: string; message: string }> = {
  paused: { status: 503, code: 'ai_paused', message: 'AI is paused by an administrator.' },
  monthly_cap: {
    status: 429,
    code: 'ai_budget_reached',
    message: "Omniop has reached this month's AI budget.",
  },
  user_daily: {
    status: 429,
    code: 'ai_quota_reached',
    message: "You've reached today's AI limit.",
  },
  workflow_daily: {
    status: 429,
    code: 'ai_quota_reached',
    message: "You've reached today's limit for this feature.",
  },
  unpriced: { status: 503, code: 'ai_unavailable', message: 'AI is not available right now.' },
};
