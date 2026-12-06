import { z } from 'zod';
import { ISLANDS, type Concept, type Lesson, type Question } from '../../src/content/types.ts';

const text = z
  .string()
  .min(1, 'empty text')
  .refine((s) => s === s.trim(), 'starts or ends with a space')
  .refine((s) => !/[<>]/.test(s), 'must not contain < or >');
const conceptId = z.string().regex(/^[a-z]+\.[a-z]+(-[a-z]+)*$/);
const review = z.enum(['ok', 'coach']);

export const concepts = z.array(
  z.strictObject({
    id: conceptId,
    island: z.enum(ISLANDS),
    goal: text,
    prerequisites: z.array(conceptId),
    reviewedBy: z.array(z.enum(['sailor', 'coach'])),
  }) satisfies z.ZodType<Concept>,
);

const lesson = z.strictObject({ conceptId, title: text, text, review }) satisfies z.ZodType<Lesson>;
const question = z.strictObject({
  id: z.string().regex(/^[A-Z][0-9]+[a-z]$/),
  conceptId,
  text,
  right: text,
  wrong: z.array(z.strictObject({ text, why: text })).min(1),
  review,
}) satisfies z.ZodType<Question>;

export const bandFile = z.strictObject({ lessons: z.array(lesson), questions: z.array(question) });
export const uiFile = z.record(z.string(), text);
