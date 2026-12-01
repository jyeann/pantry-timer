// Configuration from the environment (design.md Rules 31, 34, 81, 89, 96, 97, 100).
// Pure apart from crypto randomness for the dev/test webhook secret. Never logs or echoes secret values.
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { parseInstant } from './clock.js';

export const MODES = Object.freeze(['development', 'test', 'production']);
export const MIN_SECRET_LENGTH = 32;

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

function present(v) {
  return typeof v === 'string' && v !== '';
}

function modeOf(env) {
  if (env.NODE_ENV === 'production') return 'production';
  if (!present(env.PT_ENV)) return 'development';
  if (!MODES.includes(env.PT_ENV)) throw new ConfigError('PT_ENV must be development, test or production');
  return env.PT_ENV;
}

function portOf(raw) {
  if (!present(raw)) return 0;
  if (!/^\d{1,5}$/.test(raw) || Number(raw) > 65535) throw new ConfigError('PT_PORT must be an integer from 0 to 65535');
  return Number(raw);
}

/**
 * @param {Record<string, string | undefined>} env usually process.env
 */
export function loadConfig(env) {
  const mode = modeOf(env);

  let now = null;
  if (present(env.PT_NOW)) {
    if (mode !== 'test') throw new ConfigError('PT_NOW is allowed only with PT_ENV=test');
    try {
      parseInstant(env.PT_NOW);
    } catch {
      throw new ConfigError('PT_NOW must be an ISO instant with a time zone');
    }
    now = env.PT_NOW;
  }

  const provider = present(env.PT_BILLING_PROVIDER) ? env.PT_BILLING_PROVIDER : 'stub';
  if (provider !== 'stub') throw new ConfigError('PT_BILLING_PROVIDER must be stub');

  let webhookSecret = env.PT_BILLING_WEBHOOK_SECRET;
  if (mode === 'production') {
    if (!present(webhookSecret) || webhookSecret.length < MIN_SECRET_LENGTH) {
      throw new ConfigError(`PT_BILLING_WEBHOOK_SECRET must be set to ${MIN_SECRET_LENGTH} characters or more in production`);
    }
    if (env.PT_STUBS_ACK !== 'local-only') {
      throw new ConfigError('PT_STUBS_ACK=local-only is required in production (stub payments and outbox only)');
    }
  } else if (!present(webhookSecret)) {
    webhookSecret = randomBytes(32).toString('base64url');
  }

  const scheduler = mode === 'test' ? env.PT_SCHEDULER === 'on' : env.PT_SCHEDULER !== 'off';

  return {
    mode,
    port: portOf(env.PT_PORT),
    dbPath: present(env.PT_DB_PATH) ? env.PT_DB_PATH : path.join('.data', 'pantry-timer.db'),
    outboxPath: present(env.PT_OUTBOX_PATH) ? env.PT_OUTBOX_PATH : path.join('.data', 'outbox.jsonl'),
    now,
    webhookSecret,
    scheduler,
    billingProvider: provider,
    devRoutes: mode !== 'production',
    testRoutes: mode === 'test',
  };
}
