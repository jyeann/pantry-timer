// BillingProvider interface (design.md Rule 81). Services call only these methods; the stub is the only
// implementation (PT_BILLING_PROVIDER=stub). A real provider adapter is an owner decision (Deliberately stubbed 1).
import { createStubProvider } from './stub-provider.js';

/**
 * @typedef {object} BillingProvider
 * @property {(p: {householdId: number, plan: 'household', idempotencyKey: string, userId: number}) => {sessionId: string, url: string}} createCheckoutSession
 * @property {(subscriptionId: string) => void} cancelAtPeriodEnd
 * @property {(subscriptionId: string) => void} resume
 * @property {(subscriptionId: string) => void} cancelImmediately
 * @property {(now: Date) => number} tick renewals and plan ends due at `now` (Rule 85); returns events emitted
 * @property {(sessionId: string) => {emitted: boolean}} [confirmTestCheckout] stub only
 */

export const PROVIDER_METHODS = Object.freeze(['createCheckoutSession', 'cancelAtPeriodEnd', 'resume', 'cancelImmediately', 'tick']);

/**
 * @template T
 * @param {T} provider
 * @returns {T & BillingProvider}
 */
export function assertProvider(provider) {
  if (!provider || typeof provider !== 'object') throw new TypeError('a billing provider must be an object');
  for (const m of PROVIDER_METHODS) {
    if (typeof provider[m] !== 'function') throw new TypeError(`billing provider is missing ${m}()`);
  }
  return provider;
}

/**
 * @param {string} name PT_BILLING_PROVIDER (config already refuses anything but 'stub')
 * @param {Parameters<typeof createStubProvider>[0]} deps
 * @returns {BillingProvider}
 */
export function createProvider(name, deps) {
  if (name !== 'stub') throw new Error('PT_BILLING_PROVIDER must be stub');
  return assertProvider(createStubProvider(deps));
}
