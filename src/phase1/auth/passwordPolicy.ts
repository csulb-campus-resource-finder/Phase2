// src/phase1/auth/passwordPolicy.ts
// UC #1 ext. 4c: one password rule shared by the sign-up forms and the server.

export const PASSWORD_RULE_TEXT =
  'At least 8 characters, with at least one letter and one number.';

/** Returns a message describing what is missing, or null when the password is acceptable. */
export function checkPasswordStrength(password: unknown): string | null {
  const value = String(password ?? '');
  const problems: string[] = [];
  if (value.length < 8) problems.push('at least 8 characters');
  if (!/[A-Za-z]/.test(value)) problems.push('a letter');
  if (!/\d/.test(value)) problems.push('a number');
  if (value.length > 128) return 'Password must be 128 characters or fewer.';
  return problems.length === 0 ? null : `Password needs ${problems.join(', ')}.`;
}

/** Usernames: 3–30 letters, numbers, dots, dashes or underscores. */
export function checkUsername(username: unknown): string | null {
  const value = String(username ?? '').trim();
  if (value.length < 3 || value.length > 30) return 'Username must be 3–30 characters.';
  if (!/^[A-Za-z0-9._ -]+$/.test(value)) {
    return 'Username can use letters, numbers, spaces, dots, dashes and underscores.';
  }
  return null;
}