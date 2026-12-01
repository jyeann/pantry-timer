// How a person is named in the UI (design.md Interfaces, Rule 44). Pure.

/** displayName || email; null (a deleted account) is "a former member". */
export function memberLabel(u) {
  if (!u) return 'a former member';
  return u.displayName || u.email;
}
