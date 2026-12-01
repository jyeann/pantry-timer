// One copy source (design.md Rule 38): visible strings and API messages, verbatim from ux.md and design.md.
// Pure: no DOM, no clock. Later tickets add their strings here.

export const SERVER_ERROR = 'Something went wrong on the server. Nothing was changed. Try again.';

/** API error messages by code (design.md API). Generic HTTP errors show the generic server text (API "Generic errors"). */
const ERROR_MESSAGES = Object.freeze({
  server_error: SERVER_ERROR,
  csrf_failed: SERVER_ERROR,
  body_too_large: SERVER_ERROR,
  unsupported_media_type: SERVER_ERROR,
  uri_too_long: SERVER_ERROR,
  bad_json: SERVER_ERROR,
  bad_request: SERVER_ERROR,
  not_found: 'Not found. This item does not exist or is not in your household.',
});

/**
 * @param {string} code
 * @param {object} [_params] used by later message builders
 * @returns {string}
 */
export function errorMessage(code, _params) {
  return Object.hasOwn(ERROR_MESSAGES, code) ? ERROR_MESSAGES[code] : SERVER_ERROR;
}

/** Frame (ux.md "Screens and states", Copy). */
export const FRAME = Object.freeze({
  skipLink: 'Skip to main content',
  wordmark: 'Pantry Timer',
  devBar: 'Dev build: emails go to the Outbox',
  footerTerms: 'Terms (draft)',
  footerPrivacy: 'Privacy (draft)',
  footerBuild: 'Pantry Timer, test build',
  footerTag: 'TEST BUILD',
});

/** Landing and pricing (ux.md J1, Screens table, Copy). */
export const LANDING = Object.freeze({
  h1: 'Know what to eat first, together',
  tagline: 'One shared list of what expires next, on every phone in your home. No install.',
  signUpFree: 'Sign up free',
  signIn: 'Sign in',
  signUp: 'Sign up',
  features: ['One list for the whole household.', 'Reminders before food goes off.', 'Works in any browser.'],
  freeCard: ['$0', '1 member', 'Up to 30 items', 'No email reminders', 'Export any time'],
  householdCard: ['$3 a month (placeholder price)', 'Up to 6 members', 'Unlimited items (fair use 1,000)', 'Daily email reminders', 'Choose your Eat first window'],
  startFree: 'Start free',
  startFreeUpgrade: 'Start free, upgrade later',
});

/** Draft legal banner (ux.md J22). */
export const LEGAL_DRAFT_BANNER = 'Draft, not approved. This text is a placeholder and is not a legal agreement.';

/** Sign-in notice for a signed-out visitor sent from a session page (ux.md J4.2, design.md Rule 62). */
export const SIGNIN_REQUIRED_NOTICE = 'Sign in to see your household list.';
