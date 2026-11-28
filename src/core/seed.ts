import seedJson from '../../resources/seed.json';
import type { Dhikr } from './catalog';

/**
 * مجموعة أذكار أساسية قصيرة تعمل دون إنترنت.
 * النصوص في resources/seed.json، وتُراجَع قبل كل إصدار.
 */
export const SEED_ADHKAR: readonly Dhikr[] = (seedJson as ReadonlyArray<{ text: string }>).map(
  (entry, index) => ({
    id: `seed-${index + 1}`,
    text: entry.text,
    source: 'ذكر مأثور',
  }),
);
