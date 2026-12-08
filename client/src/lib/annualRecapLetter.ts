// When storage is unavailable, remember the opened envelope for this app session.
const sessionOpened = new Set<string>();

export function annualLetterKey(userId: string, year: number) {
  return `loveca.annual-recap.opened.${userId}.${year}`;
}

export function wasAnnualLetterOpened(key: string) {
  try {
    return sessionOpened.has(key) || localStorage.getItem(key) === '1';
  } catch {
    return sessionOpened.has(key);
  }
}

export function markAnnualLetterOpened(key: string) {
  try {
    localStorage.setItem(key, '1');
  } catch {
    sessionOpened.add(key);
  }
}
