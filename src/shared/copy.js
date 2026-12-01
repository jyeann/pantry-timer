// One copy source (design.md Rule 38): visible strings and API messages, verbatim from ux.md and design.md.
// Pure: no DOM, no clock. Later tickets add their strings here.

import { NAME_ERROR, DATE_ERROR } from '../items.js';

export const SERVER_ERROR = 'Something went wrong on the server. Nothing was changed. Try again.';

const CHECKOUT_FAILED = 'Test checkout could not finish. Nothing was charged. Try again.';
// NEW copy (design.md Open question 10), needs a human.
const OWNER_ONLY = 'Only the owner can change the plan.';
// NEW copy (design.md Open question 10, dev only), needs a human.
const NO_PLAN_END = 'No plan end to advance to.';
const SIGNIN_RATE_LIMITED = 'Too many sign-in attempts. Wait 1 minute and try again.';
const RESET_LINK_INVALID = 'This reset link has already been used or has expired. Ask for a new one.';
// Change 2 lookup texts (ux.md rows 23 and 24), shared by the API messages and SCAN.
const LOOKUP_FAILED = (digits) => `Could not look up ${digits} just now. Type the name, then enter the expiry date.`;
const LOOKUP_RATE_LIMITED = 'Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.';
const tooShort = (params) => `Password must be at least 8 characters. Yours has ${params && Number.isInteger(params.length) ? params.length : 0}.`;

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
  session_ended: 'Your session ended. Sign in again to continue.',
  email_taken: 'An account with this email already exists. Sign in instead, or reset your password.',
  bad_credentials: 'Email or password is not right. Check both, or reset your password.',
  // NEW copy (design.md Open question 10: 429 text outside sign-in), needs a human.
  rate_limited: 'Too many attempts. Wait a few minutes and try again.',
  token_invalid: RESET_LINK_INVALID,
  password_mismatch: 'The two passwords do not match.',
  too_short: tooShort,
  // NEW copy (design.md Rule 49 rejects over 1,024 code points; ux.md has no text), needs a human.
  too_long: 'Password must be 1,024 characters or fewer.',
  invalid: 'Enter an email address like name@example.com.',
  required: 'Tick the box to agree to the draft Terms and Privacy notice.',
  item_removed: 'This item was removed by another member. Your changes were not saved.',
  limit_items: 'Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items.',
  limit_fair_use: 'Your household has reached 1,000 items, the fair-use limit. Remove some to add more.',
  read_only: 'You can view this list. Only the owner can add while the household is on Free.',
  checkout_failed: CHECKOUT_FAILED,
  owner_only: OWNER_ONLY,
  no_household: (params) => `You are no longer a member of ${params && typeof params.name === 'string' ? params.name : 'your household'}.`,
  // Households and invites (design.md API "Household, invites, members"; ux.md J10, J11, J13.3).
  plan_required: 'Inviting members needs the Household plan.',
  already_member: (params) => `${param(params, 'email')} is already in this household.`,
  household_full: (params) => (params && typeof params.household === 'string'
    ? `${params.household} already has 6 members, the most the Household plan allows.`
    : 'Household is full.'),
  invite_invalid: (params) => (params && typeof params.ownerLabel === 'string'
    ? `This invite is no longer valid. Ask ${params.ownerLabel} for a new one.`
    // NEW copy (design.md Open question 10: unknown invite code, no owner to name), needs a human.
    : 'This invite link is not valid. Check the link, or ask the person who invited you for a new one.'),
  already_in_household: (params) => `You are already in ${param(params, 'current')}. Joining ${param(params, 'target')} means leaving ${param(params, 'current')}. Your items stay in ${param(params, 'current')}.`,
  confirm_mismatch: (params) => (params && typeof params.email === 'string'
    ? `The email you typed does not match ${params.email}.`
    : `The name you typed does not match ${param(params, 'household')}.`),
  owner_must_transfer: 'Make another member owner before leaving.',
  only_member: 'Delete account to remove this household.',
  window_range: 'Choose a number from 1 to 7.',
  wrong_password: 'Current password is not right.',
  // NEW copy (design.md API import errors have no text), needs a human.
  invalid_items: 'The list saved in this browser could not be read, so there is nothing to import.',
  // Change 2 (design.md API POST /api/lookup; ux.md row 23): params.barcode = the digits the person sent.
  lookup_failed: (params) => LOOKUP_FAILED(param(params, 'barcode')),
});

function param(params, key) {
  return params && typeof params[key] === 'string' ? params[key] : '';
}

/** Context-specific messages for a shared code (design.md API: sign-in has its own 429 text). */
const CONTEXT_MESSAGES = Object.freeze({
  signin: Object.freeze({ rate_limited: SIGNIN_RATE_LIMITED }),
  dev: Object.freeze({ no_subscription: NO_PLAN_END }),
  // NEW copy (design.md API marks member and invite writes owner-only without text), needs a human.
  household: Object.freeze({ owner_only: 'Only the owner can change members and invites.' }),
  eatWindow: Object.freeze({ plan_required: 'Changing this needs the Household plan.' }),
  reminders: Object.freeze({ plan_required: 'Email reminders need the Household plan.' }),
  // NEW copy (design.md Open question 10: invalid unsubscribe token), needs a human.
  unsubscribe: Object.freeze({ token_invalid: 'This link to turn off reminders is not valid. Turn reminders off in Settings instead.' }),
  // NEW copy (design.md Open question 10: 429 text outside sign-in), needs a human.
  delete: Object.freeze({ rate_limited: 'Too many attempts. Wait 10 minutes and try again.' }),
  // Change 2 (design.md API POST /api/lookup; ux.md row 24).
  lookup: Object.freeze({ rate_limited: LOOKUP_RATE_LIMITED }),
});

/**
 * @param {string} code
 * @param {object} [params] values for message builders
 * @param {string} [context] e.g. 'signin'
 * @returns {string}
 */
export function errorMessage(code, params, context) {
  const byContext = context && Object.hasOwn(CONTEXT_MESSAGES, context) ? CONTEXT_MESSAGES[context] : null;
  const table = byContext && Object.hasOwn(byContext, code) ? byContext : ERROR_MESSAGES;
  if (!Object.hasOwn(table, code)) return SERVER_ERROR;
  const v = table[code];
  return typeof v === 'function' ? v(params) : v;
}

/** Field error text by field and code (design.md API POST /api/users, POST /api/password/reset; ux.md J3, J5.6). */
const FIELD_MESSAGES = Object.freeze({
  email: Object.freeze({ invalid: ERROR_MESSAGES.invalid, too_long: 'Email is too long.', email_taken: ERROR_MESSAGES.email_taken }),
  password: Object.freeze({ too_short: tooShort, too_long: ERROR_MESSAGES.too_long }),
  terms: Object.freeze({ required: ERROR_MESSAGES.required }),
  confirm: Object.freeze({ password_mismatch: ERROR_MESSAGES.password_mismatch }),
  name: Object.freeze({ required: NAME_ERROR }),
  expiry: Object.freeze({ invalid: DATE_ERROR }),
  // Change 2 (design.md Rule 104, API POST /api/lookup; ux.md row 18), N = digits after stripping.
  barcode: Object.freeze({
    required: 'Enter the barcode number.',
    digits: 'Use digits 0 to 9 only.',
    length: (params) => `A barcode number has 8, 12 or 13 digits. Yours has ${params && Number.isInteger(params.length) ? params.length : 0}.`,
    check_digit: 'The last digit does not match the others. Check each digit and try again.',
  }),
});

/**
 * @param {string} field
 * @param {string} code
 * @param {object} [params]
 */
export function fieldMessage(field, code, params) {
  if (!Object.hasOwn(FIELD_MESSAGES, field) || !Object.hasOwn(FIELD_MESSAGES[field], code)) return SERVER_ERROR;
  const v = FIELD_MESSAGES[field][code];
  return typeof v === 'function' ? v(params) : v;
}

/** "1 item", "N items" (ux.md J8.3 plural rule; design.md Interfaces). */
export function plural(n, word) {
  return `${n} ${n === 1 ? word : `${word}s`}`;
}

/** Notice texts by `notice` key (design.md Rule 62; ux.md J2.3, J4.1, J4.6, J5.4, J10.4, J14.3, J20.3). */
export const NOTICES = Object.freeze({
  'signed-out': 'You are signed out.',
  'session-ended': ERROR_MESSAGES.session_ended,
  'password-changed': 'Password changed. Sign in with your new password.',
  'account-deleted': 'Your account was deleted.',
  welcome: 'Account created. Welcome to Pantry Timer.',
  joined: (household) => `You joined ${household}.`,
  upgraded: 'You are on Household.',
});

/** Shared form strings (ux.md J2, J3, Copy, Accessibility "Forms"). */
const problems = (n) => `There are ${n} problems`;
const typeExactly = (value) => `Type exactly ${value} to continue.`;
export const FORM = Object.freeze({ showPassword: 'Show password', problems, typeExactly });

/** /signup (ux.md J2, J3, Screens). */
export const SIGNUP = Object.freeze({
  h1: 'Sign up',
  email: 'Email',
  password: 'Password',
  hint: 'At least 8 characters.',
  displayName: 'Display name (optional)',
  terms: 'I agree to the draft Terms and Privacy notice',
  create: 'Create account',
  creating: 'Creating account...',
  haveAccount: 'Already have an account? Sign in',
  signInInstead: 'Sign in instead',
  resetPassword: 'Reset your password',
  problems,
});

/** /signin (ux.md J4, Screens). */
export const SIGNIN = Object.freeze({
  h1: 'Sign in',
  email: 'Email',
  password: 'Password',
  submit: 'Sign in',
  forgot: 'Forgot password?',
  newHere: 'New here? Sign up',
  rateLimited: SIGNIN_RATE_LIMITED,
  canRetry: 'You can try again.',
  // NEW copy (ux.md J4.5 asks for a visible countdown without wording), needs a human.
  countdown: (s) => `You can try again in ${s} ${s === 1 ? 'second' : 'seconds'}.`,
});

/** /forgot (ux.md J5.1, J5.2). */
export const FORGOT = Object.freeze({
  h1: 'Reset your password',
  email: 'Email',
  submit: 'Send reset link',
  sent: 'If an account exists for that email, a reset link is on its way. In this test build, open the Outbox to find it.',
});

/** /reset (ux.md J5.4 to J5.6). */
export const RESET = Object.freeze({
  h1: 'Set a new password',
  password: 'New password',
  confirm: 'Confirm new password',
  save: 'Save new password',
  invalid: RESET_LINK_INVALID,
  again: 'Send a new reset link',
});

/** Password reset email (design.md Rule 90; ux.md J5.3). */
export const RESET_MAIL = Object.freeze({
  subject: 'Reset your Pantry Timer password',
  link: 'Set a new password',
  // NEW copy (body text is not in ux.md), needs a human.
  text: 'Someone asked to reset the password for your Pantry Timer account. Use the link "Set a new password" within 60 minutes. If it was not you, ignore this email; your password stays the same.',
});

/** /dev/outbox (ux.md Screens table). */
export const OUTBOX_PAGE = Object.freeze({
  h1: 'Outbox',
  banner: 'Dev only. These emails were not sent. Passwords are never shown here.',
  empty: 'No emails yet.',
  clear: 'Clear outbox',
  to: 'To',
  subject: 'Subject',
});

/** /app shell (ux.md J2.3, J4.1, J6a, Screens). */
export const APP = Object.freeze({
  empty: 'Nothing here yet. Add an item above with its expiry date to see what to eat first.',
  accountButton: (label) => `Account: ${label}`,
  signOut: 'Sign out',
  // ux.md Navigation and confirmation (LEAD amendment): account menu entries, in order, and the settings back link.
  menu: Object.freeze([
    Object.freeze({ label: 'Plan and billing', href: '/settings/plan' }),
    Object.freeze({ label: 'Household', href: '/settings/household' }),
    Object.freeze({ label: 'Reminders', href: '/settings/reminders' }),
    Object.freeze({ label: 'Account settings', href: '/settings/account' }),
  ]),
  backToTheList: 'Back to the list',
  householdTitle: (name) => name,
  // NEW copy (ux.md J2.3 says the banner can be closed; the button text is not given), needs a human.
  closeBanner: 'Close',
});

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

/** /app list, add, edit, remove and Undo (ux.md J6a, J6b, J7, J12, Copy, "Base strings kept verbatim"; design.md Rules 72 to 75, 77). */
export const ITEMS = Object.freeze({
  added: (name, phrase, suffix = '') => `Added ${name}, ${phrase}.${suffix}`,
  saved: (name, phrase) => `Saved ${name}, ${phrase}.`,
  removedToast: (name) => `Removed ${name}.`,
  removedStatus: (name) => `Removed ${name}. Press Ctrl+Z to undo.`,
  restored: (name) => `Restored ${name}.`,
  undo: 'Undo',
  addedBy: (label) => `Added by ${label ?? 'a former member'}`,
  expiryDate: (formatted) => `Expiry date: ${formatted}`,
  edit: 'Edit',
  remove: 'Remove',
  editLabel: (name) => `Edit ${name}`,
  removeLabel: (name) => `Remove ${name}`,
  save: 'Save',
  cancel: 'Cancel',
  name: 'Name',
  expiryLabel: 'Expiry date',
  expired: 'Expired',
  eatFirst: 'Eat first',
  loading: 'Loading your list...',
  saveFailed: (name) => `${name} was not saved. Check your connection and press Try again.`,
  readOnly: ERROR_MESSAGES.read_only,
  itemRemoved: ERROR_MESSAGES.item_removed,
  upgradeLink: 'Upgrade to Household',
  backToList: 'Back to your list',
  notFound: ERROR_MESSAGES.not_found,
});

/** Plan limit texts on the list (design.md Rule 70; ux.md J13.1, J15.3, J15.4). */
export const LIMITS = Object.freeze({
  warning: (left) => `${left} left on Free. Upgrade for unlimited items.`,
  over: (n) => `You have ${n} items; Free holds 30. You can view, edit and remove items, but not add new ones until you are under 30.`,
  extraMembers: 'Free allows 1 member. Other members can view but not change the list until you upgrade or remove them.',
});

/** /settings/plan (ux.md J14.1, J14.3, J15.1 to J15.3, Screens "/settings/plan"). */
export const PLAN = Object.freeze({
  // NEW copy (ux.md names the screen's regions but not its heading), needs a human.
  h1: 'Plan and billing',
  currentFree: 'Current plan: Free.',
  currentHousehold: (date) => `Current plan: Household. Renews on ${date}.`,
  cancelling: (date) => `Household until ${date}, then Free.`,
  testMode: '(test mode)',
  upgrade: 'Upgrade to Household, $3 a month',
  cancel: 'Cancel Household plan',
  resume: 'Resume Household',
  dialogTitle: 'Cancel your Household plan?',
  dialogText: (date) => `Your plan stays active until ${date}. After that you move to Free: 1 member, 30 items, no reminders. No items are deleted.`,
  keep: 'Keep Household',
  confirmCancel: 'Cancel plan',
  ownerOnly: OWNER_ONLY,
  upgraded: NOTICES.upgraded,
});

/** /checkout stub (ux.md J14.2, Screens "/checkout"). */
export const CHECKOUT = Object.freeze({
  banner: 'TEST MODE. No card is taken and nothing is charged.',
  lineItem: 'Household plan, $3.00 / month (placeholder price)',
  confirm: 'Confirm test upgrade',
  confirming: 'Confirming...',
  back: 'Back',
  failed: CHECKOUT_FAILED,
});

/** /dev/outbox clock control (ux.md J15.3; design.md Rule 63). */
export const DEV_CLOCK = Object.freeze({
  advance: 'Advance clock to plan end',
  noPlanEnd: NO_PLAN_END,
  // NEW copy (ux.md gives no result line for the dev clock control), needs a human.
  advanced: (iso) => `Clock moved to ${iso}.`,
});

/** /settings/household (ux.md J10.1, J10.2, J11, J13.3, J15.4, Screens "/settings/household"). */
export const HOUSEHOLD = Object.freeze({
  // NEW copy (ux.md names the screen's regions but not its heading), needs a human.
  h1: 'Household settings',
  membersHeading: (n, limit) => `Members (${n} of ${limit})`,
  // NEW copy (ux.md J11.1 lists the member fields but not the column headers), needs a human.
  columns: Object.freeze({ name: 'Name', email: 'Email', role: 'Role', joined: 'Joined', actions: 'Actions' }),
  owner: 'Owner',
  member: 'Member',
  joined: (date) => `Joined ${date}`,
  removeLabel: (name) => `Remove ${name}`,
  makeOwnerLabel: (name) => `Make ${name} owner`,
  // ux.md Navigation and confirmation (LEAD amendment).
  makeOwnerTitle: (name) => `Make ${name} the owner?`,
  makeOwnerText: 'You will become a member and lose owner rights.',
  removeTitle: (name, household) => `Remove ${name} from ${household}?`,
  removeText: 'They lose access straight away. Items they added stay in the list.',
  keep: 'Keep',
  removed: (name) => `${name} was removed.`,
  nowOwner: (name) => `${name} is now the owner.`, // NEW copy, needs human approval (round 2 a11y MED)
  inviteHeading: 'Invite someone',
  email: 'Email',
  send: 'Send invite',
  inviteSent: (email) => `Invite sent to ${email}. In this test build it is in the Outbox.`,
  // NEW copy (ux.md J10.1 lists pending invites without a heading), needs a human.
  pending: 'Pending invites',
  cancelInvite: (email) => `Cancel invite for ${email}`,
  linkLabel: 'Invite link',
  copy: 'Copy link',
  copied: 'Link copied.',
  copyFailed: 'Could not copy. Select the link and copy it by hand.',
  code: (code) => `Invite code: ${code}`,
  newLink: 'Make a new link',
  planRequired: ERROR_MESSAGES.plan_required,
  seePlan: 'See Household plan',
  full: 'Household is full.',
  leave: 'Leave household',
  leaveConfirm: 'Leave',
  // NEW copy (ux.md J11.4 says "types the household name" without a field label), needs a human.
  confirmLabel: 'Type the household name to confirm',
  typeExactly,
  onlyMember: ERROR_MESSAGES.only_member,
  ownerMustTransfer: ERROR_MESSAGES.owner_must_transfer,
});

/** /join/<code> (ux.md J10.3 to J10.6, Screens "/join/<code>"). */
export const JOIN = Object.freeze({
  // NEW copy (ux.md gives the page no heading), needs a human.
  h1: 'Join a household',
  invited: (owner, household) => `${owner} invited you to ${household} on Pantry Timer.`,
  signUp: 'Sign up to join',
  signIn: 'Sign in to join',
  // NEW copy (ux.md J10.5 asks for a typed confirmation without naming the button), needs a human.
  join: 'Join household',
  signupContext: (household) => `Sign up to join ${household}`,
});

/** /no-household (ux.md J11.3, Screens "/no-household"). */
export const NO_HOUSEHOLD = Object.freeze({
  // NEW copy (ux.md gives the page no heading), needs a human.
  h1: 'No household',
  start: 'Start a new household',
  message: (name) => ERROR_MESSAGES.no_household(name ? { name } : undefined),
});

/** Invite email (design.md Rule 90; subject and body are NEW copy, Open question 10, need a human). */
export const INVITE_MAIL = Object.freeze({
  subject: (household) => `You are invited to ${household} on Pantry Timer`,
  text: (owner, household) => `${owner} invited you to ${household} on Pantry Timer. Open the link to join. It works once and expires in 7 days.`,
  link: 'Open the invite',
});

/** "Added by a former member" label for exports and lists (design.md Rules 44, 91). */
export const FORMER_MEMBER = 'a former member';

/** Import panel (ux.md J8; design.md Rule 79). */
export const IMPORT = Object.freeze({
  heading: 'Bring your saved list?',
  body: (n, household) => `This browser has ${plural(n, 'item')} from the earlier Pantry Timer. Add them to ${household}?`,
  overLimit: (have, fit, n) => `Your Free plan holds 30 items. You have ${have}; only ${fit} of these ${n} fit. Import the first ${fit} by date, or upgrade to Household.`,
  importButton: (n) => `Import ${plural(n, 'item')}`,
  notNow: 'Not now',
  seePlans: 'See plans',
  done: (n) => `Imported ${plural(n, 'item')}.`,
  removeCopy: 'Remove the copy in this browser',
  unreadable: 'The list saved in this browser could not be read, so there is nothing to import.',
  // NEW copy (ux.md J8 has no text for these states), needs a human.
  removed: 'The copy in this browser was removed.',
  settingsButton: 'Import list from this browser',
});

/** Sync line, banner and announcements (ux.md J9, Screens "Server down / offline"; design.md Rules 76, 77). */
export const SYNC = Object.freeze({
  updatedNow: 'Updated just now',
  updatedAgo: (min) => `Updated ${min} min ago`,
  offline: "Can't reach the Pantry Timer server. Your last changes may not be saved. We'll keep trying.",
  stillOffline: "Still can't reach the server. Press Try again.",
  tryAgain: 'Try again',
  addingPaused: 'Adding is paused until the server is back.',
  // syncSummary wording is NEW copy (design.md Open question 10) except the ux.md J9 example form.
  added: (n, by) => `${plural(n, 'item')} added${by ? ` by ${by}` : ''}`,
  removed: (n) => `${plural(n, 'item')} removed`,
  changed: (n) => `${plural(n, 'item')} changed`,
  sentence: (parts) => `List updated: ${parts.join(', ')}.`,
});

/** /settings/account, /settings/reminders, /reminders/off, dev reminder run (ux.md J16 to J20; design.md Rules 69, 89). */
export const SETTINGS = Object.freeze({
  saved: 'Saved.',
  savedState: (on) => (on ? 'Saved. Reminders are on.' : 'Saved. Reminders are off.'), // NEW copy, needs human approval (round 2 a11y MED)
  save: 'Save',
  displayName: 'Display name',
  windowLabel: "Mark items 'Eat first' when this many days are left or fewer",
  windowSaved: (n) => `Saved. Items with ${n} days or fewer now show Eat first.`,
  windowLocked: 'Changing this needs the Household plan.',
  exportHeading: 'Export your household list',
  downloadCsv: 'Download CSV',
  downloadJson: 'Download JSON',
  switchLabel: 'Email me a daily list of what to eat first',
  on: 'On',
  off: 'Off',
  sentAt: (zone) => `Sent at 08:00 your time (${zone}).`,
  remindersLocked: 'Email reminders need the Household plan.',
  remindersOffFor: (email) => `Reminders are off for ${email}. You can turn them back on in Settings.`,
  turnOff: 'Turn off these reminders',
  runJob: 'Run reminder job now',
  jobRan: (n) => `Reminder job ran: ${plural(n, 'email')} written.`,
  deleteHeading: 'Delete account',
  deleteText: 'This deletes your account and sign-in. If you are the only member, the household and all its items are deleted too. Otherwise the longest-standing member becomes owner. This cannot be undone. Download an export first if you want a copy.',
  confirmEmail: 'Type your email to confirm',
  currentPassword: 'Current password',
  newPassword: 'New password',
  deleteButton: 'Delete my account',
  // NEW copy (ux.md lists the sections without headings or button names), needs a human.
  accountHeading: 'Account',
  windowHeading: 'Eat-first window',
  pageTitle: 'Account settings',
  remindersTitle: 'Email reminders',
  passwordHeading: 'Change password',
  changePassword: 'Change password',
  passwordChanged: 'Password changed.',
  importHeading: 'Import',
  remindersHeading: 'Email reminders',
  // NEW copy (ux.md J17.2 page title), needs a human.
  offTitle: 'Reminders',
  working: 'Turning reminders off...',
});

/** Reminder email (design.md Rule 90; ux.md J16). */
export const REMINDER_MAIL = Object.freeze({
  subject: (n) => `Eat first today: ${plural(n, 'item')}`,
  // NEW copy (ux.md J16 gives only the item lines), needs a human.
  intro: 'These items are within your Eat first window today:',
  link: 'Turn off these reminders',
  // NEW copy, needs a human: lead-in of the absolute app link in the body.
  open: 'Open Pantry Timer',
});

/**
 * /app/scan (change 2 ux.md "New copy needing owner approval", rows 1 to 30, verbatim; design.md Rule 128).
 * Field errors (row 18) are FIELD_MESSAGES.barcode; the lookup API texts (rows 23, 24) are ERROR_MESSAGES.lookup_failed
 * and CONTEXT_MESSAGES.lookup.rate_limited (ticket T8), the same strings as lookupFailed and rateLimited here.
 */
export const SCAN = Object.freeze({
  appLink: 'Scan a barcode', // row 1
  title: 'Scan a barcode · Pantry Timer', // row 2
  h1: 'Scan a barcode', // row 2
  intro: "Scan a product's barcode or type its number. We fill in the name; you add the expiry date.", // row 3
  typeHeading: 'Type the number', // row 4
  cameraHeading: 'Or use the camera', // row 4
  checkHeading: 'Check and add', // row 4
  startCamera: 'Start camera', // row 5
  stopCamera: 'Stop camera', // row 5
  lookUp: 'Look up', // row 5
  retryLookup: 'Try the lookup again', // row 5
  cancel: 'Cancel', // row 5
  privacy: 'The camera picture stays on this device. Only the barcode number is sent to Pantry Timer.', // row 6
  videoLabel: 'Camera preview', // row 7
  permissionAsked: 'Your browser is asking to use the camera. Choose Allow to scan.', // row 8
  decoderLoading: 'Getting the scanner ready...', // row 9
  scanning: 'Camera on. Point it at a barcode.', // row 10
  nothingRead: 'No barcode found yet. Move closer, add light, or type the number above.', // row 11
  stopped: 'Camera off.', // row 12
  denied: 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.', // row 13
  noCamera: 'No camera found. Type the barcode number above.', // row 14
  busy: 'The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above.', // row 15
  decoderFailed: 'The scanner could not load. Type the barcode number above.', // row 16
  fieldLabel: 'Barcode number', // row 17
  fieldHint: 'The 8, 12 or 13 digits under the stripes. Spaces are fine.', // row 17
  lookingUp: (digits) => `Looking up ${digits}...`, // row 19
  barcodeLine: (digits) => `Barcode: ${digits}`, // row 20
  foundVisible: (name) => `Found: ${name}. Check the name, then enter the expiry date.`, // row 21
  foundAnnounced: (name) => `Found ${name}. Check the name, then enter the expiry date.`, // row 21
  unknown: (digits) => `No product name found for ${digits}. Type the name, then enter the expiry date.`, // row 22
  lookupFailed: LOOKUP_FAILED, // row 23
  rateLimited: LOOKUP_RATE_LIMITED, // row 24
  duplicateNote: (name, phrase) => `Already in your list: ${name}, ${phrase}. Adding it again makes a second entry.`, // row 25
  duplicateSuffix: ' It is already in your list.', // row 25
  addedToast: (name) => `Added ${name}.`, // row 26
  addedUndoSuffix: ' Press Ctrl+Z to undo.', // row 26
  undone: (name) => `Undone. ${name} is not in your list.`, // row 27
  undoFailed: (name) => `Could not undo. ${name} is still in your list. Remove it from the list instead.`, // row 28
  cameraOffOnReturn: 'The camera turned off when you left this page. Press Start camera to scan again.', // row 29
  attribution: 'Product data from Open Food Facts', // row 30
  /** Rule 120 error state -> camera message (rows 13 to 15). */
  cameraError: Object.freeze({
    denied: 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.',
    no_camera: 'No camera found. Type the barcode number above.',
    busy: 'The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above.',
  }),
});
