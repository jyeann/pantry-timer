// Pure shared modules used by sign-up, sign-in and reset (design.md Interfaces, Rules 38, 48, 49, 61, 62, 66, 69, 70).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseEmail, emailProblem, passwordProblem, normaliseDisplayName, householdNameFor, signupProblems, resetProblems, codePointLength } from '../src/shared/validate.js';
import { isValidTimeZone } from '../src/shared/zone.js';
import { safeNextPath, NOTICE_KEYS, noticeFor } from '../src/shared/paths.js';
import { PLANS, effectivePlan, effectiveWindow, counterText } from '../src/shared/plans.js';
import { memberLabel } from '../src/shared/people.js';
import { errorMessage, fieldMessage, plural, NOTICES, SIGNIN, SIGNUP, RESET, FORGOT, OUTBOX_PAGE, APP } from '../src/shared/copy.js';

test('normaliseEmail applies NFC, trims and lower-cases (Rule 48)', () => {
  assert.equal(normaliseEmail('  Ana@Test.LOCAL '), 'ana@test.local');
  assert.equal(normaliseEmail('é@x.io'), 'é@x.io');
  assert.equal(normaliseEmail(undefined), '');
});

test('emailProblem accepts name@example.com and rejects bad syntax or more than 254 characters (Rule 48)', () => {
  assert.equal(emailProblem('ana@test.local'), null);
  assert.equal(emailProblem(' ANA@test.local '), null);
  for (const bad of ['x', '', 'a@b', 'a b@c.d', '@c.d', 'a@.d', null, 42]) assert.equal(emailProblem(bad), 'invalid', String(bad));
  const long = `${'a'.repeat(245)}@test.com`; // 254
  assert.equal(emailProblem(long), null);
  assert.equal(emailProblem(`a${long}`), 'too_long');
});

test('passwordProblem counts code points, never trims, and caps at 1,024 (Rule 49)', () => {
  assert.deepEqual(passwordProblem('short'), { code: 'too_short', length: 5 });
  assert.deepEqual(passwordProblem('\u{1F600}'.repeat(7)), { code: 'too_short', length: 7 });
  assert.equal(passwordProblem('\u{1F600}'.repeat(8)), null);
  assert.equal(passwordProblem('   pass1 '), null, '9 code points including spaces');
  assert.deepEqual(passwordProblem('  pass '), { code: 'too_short', length: 7 });
  assert.equal(passwordProblem('a'.repeat(1024)), null);
  assert.deepEqual(passwordProblem('a'.repeat(1025)), { code: 'too_long' });
  assert.deepEqual(passwordProblem(undefined), { code: 'too_short', length: 0 });
  assert.equal(codePointLength('a\u{1F600}'), 2);
});

test('normaliseDisplayName strips control characters, trims and caps at 60 code points (Rule 48)', () => {
  assert.equal(normaliseDisplayName('  Ana\u0007 '), 'Ana');
  assert.equal(normaliseDisplayName('\u{1F600}'.repeat(70)), '\u{1F600}'.repeat(60));
  assert.equal(normaliseDisplayName(`${'a'.repeat(59)} b`), 'a'.repeat(59));
  assert.equal(normaliseDisplayName(undefined), '');
  assert.equal(normaliseDisplayName(12), '');
});

test('householdNameFor uses the display name, else the email, and stays within 60 code points (Interfaces)', () => {
  assert.equal(householdNameFor({ displayName: 'Ana', email: 'ana@test.local' }), "Ana's household");
  assert.equal(householdNameFor({ displayName: '', email: 'bo@test.local' }), "bo@test.local's household");
  const name = householdNameFor({ displayName: '', email: `${'x'.repeat(80)}@test.local` });
  assert.equal(codePointLength(name), 60);
  assert.ok(name.endsWith("'s household"));
});

test('signupProblems lists email, password and terms problems in form order (ux.md J3, Rule 80)', () => {
  assert.deepEqual(signupProblems({ email: 'ana@test.local', password: 'password1', agreeTerms: true }), []);
  assert.deepEqual(signupProblems({ email: 'x', password: 'short', agreeTerms: false }), [
    { field: 'email', code: 'invalid' },
    { field: 'password', code: 'too_short', params: { length: 5 } },
    { field: 'terms', code: 'required' },
  ]);
  assert.deepEqual(signupProblems({ email: 'a@b.co', password: 'a'.repeat(1025), agreeTerms: 'yes' }), [
    { field: 'password', code: 'too_long' },
    { field: 'terms', code: 'required' },
  ]);
});

test('resetProblems checks length, then that the two passwords match (ux.md J5.6)', () => {
  assert.deepEqual(resetProblems({ password: 'newpass99', confirm: 'newpass99' }), []);
  assert.deepEqual(resetProblems({ password: 'newpass99', confirm: 'newpass98' }), [{ field: 'confirm', code: 'password_mismatch' }]);
  assert.deepEqual(resetProblems({ password: 'short', confirm: 'other' }), [
    { field: 'password', code: 'too_short', params: { length: 5 } },
    { field: 'confirm', code: 'password_mismatch' },
  ]);
});

test('isValidTimeZone accepts IANA zones and rejects others (Interfaces)', () => {
  assert.equal(isValidTimeZone('America/New_York'), true);
  assert.equal(isValidTimeZone('UTC'), true);
  assert.equal(isValidTimeZone('Mars/Base'), false);
  assert.equal(isValidTimeZone(''), false);
  assert.equal(isValidTimeZone(5), false);
  assert.equal(isValidTimeZone(`A/${'b'.repeat(70)}`), false);
});

test('safeNextPath keeps only the allowed paths and falls back to /app (Rule 61)', () => {
  for (const ok of ['/app', '/settings/account', '/settings/plan', '/checkout', '/checkout?session=cs_test_abc', '/join/ABCD-1234']) {
    assert.equal(safeNextPath(ok), ok);
  }
  for (const bad of ['//evil.test', 'https://evil.test', '/app/../x', '/settings/other', '/checkout?session=x', '/join/', null, 5, '/app ']) {
    assert.equal(safeNextPath(bad), '/app', String(bad));
  }
});

test('notice keys come from the fixed set and map to their ux.md text (Rule 62)', () => {
  assert.deepEqual([...NOTICE_KEYS].sort(), ['account-deleted', 'joined', 'password-changed', 'session-ended', 'signed-out', 'upgraded', 'welcome']);
  assert.equal(noticeFor('signed-out'), 'You are signed out.');
  assert.equal(noticeFor('session-ended'), 'Your session ended. Sign in again to continue.');
  assert.equal(noticeFor('password-changed'), 'Password changed. Sign in with your new password.');
  assert.equal(noticeFor('welcome'), 'Account created. Welcome to Pantry Timer.');
  assert.equal(noticeFor('joined', { household: "Ana's household" }), "You joined Ana's household.");
  assert.equal(noticeFor('nope'), null);
  assert.equal(noticeFor('__proto__'), null);
  assert.equal(NOTICES['account-deleted'], 'Your account was deleted.');
});

test('plans: limits, effective plan, window and counter text (Rules 66, 69, 70)', () => {
  assert.equal(PLANS.free.items, 30);
  assert.equal(PLANS.household.members, 6);
  const now = '2026-06-15T16:00:00.000Z';
  assert.equal(effectivePlan(null, now), 'free');
  assert.equal(effectivePlan({ status: 'active', cancelAtPeriodEnd: false, currentPeriodEnd: '2026-01-01T00:00:00.000Z' }, now), 'household');
  assert.equal(effectivePlan({ status: 'active', cancelAtPeriodEnd: true, currentPeriodEnd: '2026-07-15T16:00:00.000Z' }, now), 'household');
  assert.equal(effectivePlan({ status: 'active', cancelAtPeriodEnd: true, currentPeriodEnd: now }, now), 'free');
  assert.equal(effectivePlan({ status: 'ended', cancelAtPeriodEnd: false, currentPeriodEnd: '2027-01-01T00:00:00.000Z' }, now), 'free');
  assert.equal(effectiveWindow('free', 5), 3);
  assert.equal(effectiveWindow('household', 5), 5);
  assert.equal(counterText('free', 0), '0 of 30 items (Free plan)');
  assert.equal(counterText('household', 1), '1 item (Household, up to 1,000)');
  assert.equal(counterText('household', 12), '12 items (Household, up to 1,000)');
});

test('memberLabel is the display name, else the email; null is a former member (Interfaces)', () => {
  assert.equal(memberLabel({ displayName: 'Ana', email: 'a@b.co' }), 'Ana');
  assert.equal(memberLabel({ displayName: '', email: 'a@b.co' }), 'a@b.co');
  assert.equal(memberLabel(null), 'a former member');
});

test('copy: auth error messages and field messages are verbatim from design.md and ux.md (Rule 38)', () => {
  assert.equal(errorMessage('bad_credentials'), 'Email or password is not right. Check both, or reset your password.');
  assert.equal(errorMessage('email_taken'), 'An account with this email already exists. Sign in instead, or reset your password.');
  assert.equal(errorMessage('session_ended'), 'Your session ended. Sign in again to continue.');
  assert.equal(errorMessage('token_invalid'), 'This reset link has already been used or has expired. Ask for a new one.');
  assert.equal(errorMessage('password_mismatch'), 'The two passwords do not match.');
  assert.equal(errorMessage('too_short', { length: 5 }), 'Password must be at least 8 characters. Yours has 5.');
  assert.equal(errorMessage('rate_limited', { retryAfterSeconds: 60 }, 'signin'), 'Too many sign-in attempts. Wait 1 minute and try again.');
  assert.equal(typeof errorMessage('rate_limited'), 'string');
  assert.equal(fieldMessage('email', 'invalid'), 'Enter an email address like name@example.com.');
  assert.equal(fieldMessage('email', 'too_long'), 'Email is too long.');
  assert.equal(fieldMessage('password', 'too_short', { length: 3 }), 'Password must be at least 8 characters. Yours has 3.');
  assert.equal(fieldMessage('terms', 'required'), 'Tick the box to agree to the draft Terms and Privacy notice.');
  assert.equal(fieldMessage('confirm', 'password_mismatch'), 'The two passwords do not match.');
  assert.equal(typeof fieldMessage('password', 'too_long'), 'string');
  assert.equal(fieldMessage('nope', 'nope'), errorMessage('server_error'));
  assert.equal(plural(1, 'item'), '1 item');
  assert.equal(plural(0, 'email'), '0 emails');
  assert.equal(SIGNUP.problems(3), 'There are 3 problems');
  assert.equal(SIGNUP.hint, 'At least 8 characters.');
  assert.equal(SIGNIN.canRetry, 'You can try again.');
  assert.equal(RESET.save, 'Save new password');
  assert.match(FORGOT.sent, /^If an account exists for that email, a reset link is on its way\./);
  assert.equal(OUTBOX_PAGE.empty, 'No emails yet.');
  assert.equal(APP.empty, 'Nothing here yet. Add an item above with its expiry date to see what to eat first.');
  assert.equal(APP.accountButton('Ana'), 'Account: Ana');
  assert.equal(APP.householdTitle("Ana's household"), "Ana's household");
});
