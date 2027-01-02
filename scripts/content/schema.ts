import { z } from 'zod';
import {
  EXERCISES,
  ISLANDS,
  PICTURES,
  type Concept,
  type ExerciseId,
  type GameText,
  type Lesson,
  type LessonStep,
  type Question,
} from '../../src/content/types.ts';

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

const words = { task: text, explain: z.array(text).min(1).max(3), safety: z.array(text).min(1).max(2).optional() };
const step = z
  .strictObject({
    exercise: z.enum(Object.keys(EXERCISES) as ExerciseId[]),
    ...words,
    live: z.record(z.string(), text),
    found: text.optional(),
    brief: z.strictObject(words).optional(),
  })
  .superRefine((s, ctx) => {
    for (const key of Object.keys(s.live))
      if (!(EXERCISES[s.exercise] as readonly string[]).includes(key))
        ctx.addIssue({ code: 'custom', path: ['live', key], message: `${s.exercise} has no such state` });
  }) satisfies z.ZodType<LessonStep>;
const lesson = z.strictObject({
  conceptId,
  title: text,
  text,
  why: text.optional(),
  steps: z.array(step).min(1).max(3).optional(),
  can: text.optional(),
  review,
}) satisfies z.ZodType<Lesson>;
const question = z.strictObject({
  id: z.string().regex(/^[A-Z][0-9]+[a-z]$/),
  conceptId,
  text,
  right: text,
  rightWhy: text.optional(),
  wrong: z.array(z.strictObject({ text, why: text })).min(1),
  image: z.strictObject({ ask: z.enum(PICTURES), show: z.enum(PICTURES).optional() }).optional(),
  review,
}) satisfies z.ZodType<Question>;

const game = z.strictObject({
  review,
  texts: z.record(z.string(), text),
  brief: z.record(z.string(), text).optional(),
}) satisfies z.ZodType<GameText>;

export const bandFile = z.strictObject({
  lessons: z.array(lesson),
  questions: z.array(question),
  game: game.optional(),
});
export const uiFile = z.record(z.string(), text);
