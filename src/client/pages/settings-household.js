// /settings/household (ux.md J10.1, J10.2, J11, J13.3, J15.4, Screens; design.md Rules 62, 65, 80).
// Text through textContent only.
import { createApi } from '../api.js';
import { writeStatus, mountAccountMenu } from '../frame.js';
import { setFieldError, clearFieldErrors, wireTypedConfirmation } from '../forms.js';
import { describeHousehold, renderMembers, renderCode, copyLink, confirmMakeOwner, inviteUrl } from '../household-view.js';
import { openAlertDialog } from '../dialog.js';
import { memberLabel } from '../../shared/people.js';
import { emailProblem } from '../../shared/validate.js';
import { HOUSEHOLD, errorMessage, fieldMessage } from '../../shared/copy.js';

const SELF = '/settings/household';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  clipboard = globalThis.navigator ? globalThis.navigator.clipboard : undefined,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const error = $('error');
  const heading = $('members-heading');
  const memberMsg = $('member-msg');
  const linkInput = $('invite-link');
  const copyMsg = $('copy-msg');
  const inviteEmail = $('invite-email');
  const inviteMsg = $('invite-msg');
  const announce = (text) => writeStatus($('status'), text);

  const me = await api.loadMe();
  if (me.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}`); return; }
  if (me.status !== 200) { error.textContent = errorMessage('server_error'); return; }
  const { user } = me.body;
  if (!me.body.household) { navigate('/no-household'); return; }

  let data = null;
  let view = null;

  const send = async (method, path, body) => {
    try { return await api.request(method, path, body); } catch { return { status: 0, body: null }; }
  };
  const codeOf = (r) => (r.body && r.body.error ? r.body.error : { code: 'server_error' });
  function failed(r) {
    if (r.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}&notice=session-ended`); return; }
    const e = codeOf(r);
    if (r.status === 403 && e.code === 'no_household') { navigate('/no-household'); return; }
    error.textContent = errorMessage(e.code, e.params, 'household');
  }

  async function load() {
    const r = await send('GET', '/api/household');
    if (r.status !== 200) { failed(r); return false; }
    data = r.body;
    // The link option is always there for an owner who may invite (ux.md J10.2); make one when none is live.
    if (data.role === 'owner' && data.plan === 'household' && data.link === null && data.members.length < data.memberLimit) {
      const l = await send('POST', '/api/household/link');
      if (l.status === 201) data.link = l.body;
    }
    draw();
    return true;
  }

  function drawPending() {
    const invites = data.invites ?? [];
    $('pending').hidden = invites.length === 0;
    $('pending-list').replaceChildren(...invites.map((inv) => {
      const li = doc.createElement('li');
      const span = doc.createElement('span');
      span.textContent = inv.email;
      const b = doc.createElement('button');
      b.setAttribute('type', 'button');
      b.className = 'btn-quiet';
      b.textContent = HOUSEHOLD.cancelInvite(inv.email);
      b.addEventListener('click', () => onCancelInvite(inv));
      li.append(span, b);
      return li;
    }));
  }

  function drawLink() {
    if (!data.link) return;
    linkInput.value = inviteUrl(doc.location ? doc.location.origin : '', data.link.path);
    renderCode(doc, $('invite-code'), data.link.code);
  }

  function draw() {
    view = describeHousehold(data, { meId: user.id, timeZone });
    $('household-name').textContent = data.name;
    $('extra').textContent = view.extraMembers;
    $('extra').hidden = view.extraMembers === '';
    renderMembers(doc, { table: $('members-table'), cards: $('member-cards'), heading }, view, onMemberAction);
    $('invite-section').hidden = view.invite === 'none';
    $('invite-open').hidden = view.invite !== 'invite';
    $('invite-plan').hidden = view.invite !== 'plan';
    $('invite-full').hidden = view.invite !== 'full';
    if (view.invite === 'invite') { drawPending(); drawLink(); }
    $('only-member').hidden = view.leave !== 'only';
    $('leave-open').hidden = view.leave === 'only';
    if (view.leave === 'only') $('leave-form').hidden = true;
  }

  // ---------- members (ux.md J11.1, J11.2) ----------
  function onMemberAction(kind, member, opener) {
    error.textContent = '';
    if (kind === 'remove') {
      openAlertDialog(doc, {
        opener,
        title: HOUSEHOLD.removeTitle(member.label, data.name),
        text: HOUSEHOLD.removeText,
        safeLabel: HOUSEHOLD.keep,
        actionLabel: HOUSEHOLD.removeLabel(member.label),
        onAction: () => removeMember(member),
      });
      return;
    }
    confirmMakeOwner(doc, { opener, label: member.label, onAction: () => makeOwner(member) });
  }

  async function removeMember(member) {
    const r = await send('DELETE', `/api/household/members/${member.userId}`);
    if (r.status !== 204) { failed(r); heading.focus(); return; }
    await load();
    const text = HOUSEHOLD.removed(member.label);
    memberMsg.textContent = text;
    memberMsg.hidden = false;
    announce(text);
    // The opener no longer exists, so focus goes to the Members heading (ux.md J11.2, "Dialogs").
    heading.focus();
  }

  async function makeOwner(member) {
    const r = await send('POST', `/api/household/members/${member.userId}/owner`);
    if (r.status !== 204) { failed(r); heading.focus(); return; }
    memberMsg.hidden = true;
    await load();
    announce(HOUSEHOLD.nowOwner(member.label));
    heading.focus();
  }

  // ---------- invite by email (ux.md J10.1) ----------
  $('invite-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    inviteMsg.hidden = true;
    clearFieldErrors(doc, ['invite-email']);
    const problem = emailProblem(inviteEmail.value);
    if (problem) {
      setFieldError(doc, 'invite-email', fieldMessage('email', problem));
      inviteEmail.focus();
      return;
    }
    const r = await send('POST', '/api/household/invites', { email: inviteEmail.value });
    if (r.status === 201) {
      const text = HOUSEHOLD.inviteSent(r.body.invite.email);
      inviteEmail.value = '';
      await load();
      // The visible line is itself a polite live region (aria-live in the shell), so the status region does not repeat it.
      inviteMsg.textContent = text;
      inviteMsg.hidden = false;
      return;
    }
    const err = codeOf(r);
    if (r.status === 400 && err.fields && err.fields.email) {
      setFieldError(doc, 'invite-email', fieldMessage('email', err.fields.email.code));
      inviteEmail.focus();
      return;
    }
    if (r.status === 409 && err.code === 'already_member') {
      setFieldError(doc, 'invite-email', errorMessage('already_member', err.params));
      inviteEmail.focus();
      return;
    }
    failed(r);
  });

  async function onCancelInvite(inv) {
    error.textContent = '';
    const r = await send('DELETE', `/api/household/invites/${inv.id}`);
    if (r.status !== 204 && r.status !== 404) { failed(r); return; }
    await load();
    $('invite-heading').focus();
  }

  // ---------- link and code (ux.md J10.2) ----------
  function clearCopyMessage() {
    copyMsg.hidden = true;
    copyMsg.textContent = '';
    doc.removeEventListener('pointerdown', clearCopyMessage, true);
    doc.removeEventListener('keydown', clearCopyMessage, true);
  }
  $('copy').addEventListener('click', async () => {
    const ok = await copyLink({ input: linkInput, clipboard, doc });
    const text = ok ? HOUSEHOLD.copied : HOUSEHOLD.copyFailed;
    copyMsg.textContent = text;
    copyMsg.hidden = false;
    announce(text);
    if (!ok) linkInput.select();
    // "stays until the person's next action" (ux.md J10.2).
    doc.addEventListener('pointerdown', clearCopyMessage, true);
    doc.addEventListener('keydown', clearCopyMessage, true);
  });
  $('new-link').addEventListener('click', async () => {
    error.textContent = '';
    const r = await send('POST', '/api/household/link');
    if (r.status !== 201) { failed(r); return; }
    data.link = r.body;
    drawLink();
  });
  $('see-plan').addEventListener('click', () => navigate('/settings/plan'));

  // ---------- leave (ux.md J11.4, J11.5) ----------
  const leaveOpen = $('leave-open');
  const leaveForm = $('leave-form');
  leaveForm.addEventListener('submit', (e) => e.preventDefault());
  leaveOpen.addEventListener('click', () => {
    if (view.leave === 'owner') {
      $('leave-blocked').hidden = false;
      announce(HOUSEHOLD.ownerMustTransfer);
      return;
    }
    leaveForm.hidden = false;
    leaveOpen.setAttribute('aria-expanded', 'true');
    $('leave-name').focus();
  });

  if (!(await load())) return;

  wireTypedConfirmation({
    doc,
    input: $('leave-name'),
    button: $('leave-submit'),
    hint: $('leave-name-hint'),
    value: data.name,
    mismatch: errorMessage('confirm_mismatch', { household: data.name }),
    onConfirm: async () => {
      const r = await send('POST', '/api/household/leave', { confirmName: $('leave-name').value });
      if (r.status === 204) { navigate('/no-household'); return; }
      const err = codeOf(r);
      if (err.code === 'owner_must_transfer') { $('leave-blocked').hidden = false; return; }
      failed(r);
    },
  });

  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      await send('DELETE', '/api/session');
      navigate('/signin?notice=signed-out');
    },
  });
  $('title').focus();
}

createPage();
