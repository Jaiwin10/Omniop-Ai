import { z } from 'zod';

/** The only error shape the API returns. `message` is safe to show users; internals never leak. */
export const ApiErrorBody = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    requestId: z.string().min(1),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
