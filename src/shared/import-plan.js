// Import plan for a base-app list (design.md Interfaces importPlan, Rule 79; ux.md J8.3). Pure.
import { sortItems } from '../items.js';
import { PLANS } from './plans.js';

/**
 * The first `fit` local items by sortItems that the plan still has room for.
 * @param {{plan: 'free' | 'household', serverCount: number, localItems: Array<{id: number, name: string, expiry: string}>}} p
 * @returns {{fit: number, items: Array<{id: number, name: string, expiry: string}>}}
 */
export function importPlan({ plan, serverCount, localItems }) {
  const room = Math.max(0, PLANS[plan].items - serverCount);
  const fit = Math.min(localItems.length, room);
  return { fit, items: sortItems(localItems).slice(0, fit) };
}
