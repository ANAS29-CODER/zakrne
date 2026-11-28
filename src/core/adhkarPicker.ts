import type { Dhikr } from './catalog';
import type { PickOrder } from './types';

/**
 * يختار الذكر التالي. الوضع العشوائي يعرض كل الأذكار مرة قبل أن يكرر أي واحد
 * (shuffle bag)، ولا يكرر الذكر نفسه متتالياً عند حدود الجولات.
 */
export class AdhkarPicker {
  private bag: number[] = [];
  private cursor = -1;
  private last = -1;

  constructor(
    private readonly items: readonly Dhikr[],
    private readonly order: PickOrder,
    private readonly rng: () => number = Math.random,
  ) {}

  get size(): number {
    return this.items.length;
  }

  next(): Dhikr | undefined {
    const count = this.items.length;
    if (count === 0) return undefined;

    let index: number;
    if (this.order === 'sequential') {
      this.cursor = (this.cursor + 1) % count;
      index = this.cursor;
    } else {
      if (this.bag.length === 0) this.refill();
      index = this.bag.pop() ?? 0;
    }
    this.last = index;
    return this.items[index];
  }

  private refill(): void {
    const count = this.items.length;
    const bag = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j] as number, bag[i] as number];
    }
    // pop() يأخذ من النهاية: نتجنب أن يكون أول عنصر هو آخر ما عُرض.
    if (count > 1 && bag[count - 1] === this.last) {
      const k = Math.floor(this.rng() * (count - 1));
      [bag[count - 1], bag[k]] = [bag[k] as number, bag[count - 1] as number];
    }
    this.bag = bag;
  }
}
