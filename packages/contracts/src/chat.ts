import { z } from 'zod';

const timestamp = z.iso.datetime();

export const MESSAGE_MAX_LENGTH = 20_000;

export const MessageStatus = z.enum(['complete', 'streaming', 'stopped', 'failed', 'refused']);
export type MessageStatus = z.infer<typeof MessageStatus>;

export const Feedback = z.object({
  rating: z.enum(['up', 'down']),
  comment: z.string().trim().max(1000).nullable(),
});

export const ChatMessage = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  status: MessageStatus,
  /** Why a reply did not complete, e.g. `provider_failed` or `interrupted`. */
  errorCode: z.string().nullable(),
  /** `provider/model` for replies. */
  model: z.string().nullable(),
  createdAt: timestamp,
  feedback: Feedback.nullable(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

export const ConversationSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type ConversationSummary = z.infer<typeof ConversationSummary>;

export const ConversationList = z.object({
  conversations: z.array(ConversationSummary),
  nextCursor: z.string().nullable(),
});

export const ConversationQuery = z.object({
  q: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(200).optional(),
});

/** The project a conversation plans, when it belongs to one. */
export const ConversationProject = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(['draft', 'confirmed']),
});
export type ConversationProject = z.infer<typeof ConversationProject>;

export const ConversationDetail = z.object({
  conversation: ConversationSummary,
  messages: z.array(ChatMessage),
  project: ConversationProject.nullable().optional(),
});
export type ConversationDetail = z.infer<typeof ConversationDetail>;

const MessageText = z.string().trim().min(1).max(MESSAGE_MAX_LENGTH);

export const CreateConversationRequest = z.object({ text: MessageText.optional() });
export const SendMessageRequest = z.object({ text: MessageText });
export const EditMessageRequest = z.object({ text: MessageText });
export const RenameConversationRequest = z.object({ title: z.string().trim().min(1).max(120) });
export const FeedbackRequest = z.object({
  rating: z.enum(['up', 'down']),
  comment: z.string().trim().max(1000).optional(),
});
