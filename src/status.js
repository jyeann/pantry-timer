// Pure status for a day count (design.md Rules 3, 4, 5).

/** Items this many days away or fewer are marked "Eat first". */
export const EAT_FIRST_DAYS = 3;

/**
 * @param {number} days whole days from today to the expiry date
 * @returns {{days: number, phrase: string, expired: boolean, eatFirst: boolean}}
 */
export function statusFor(days) {
  let phrase;
  if (days === 0) phrase = 'expires today';
  else if (days === 1) phrase = '1 day left';
  else if (days > 1) phrase = `${days} days left`;
  else if (days === -1) phrase = 'expired 1 day ago';
  else phrase = `expired ${-days} days ago`;
  return { days, phrase, expired: days < 0, eatFirst: days <= EAT_FIRST_DAYS };
}
