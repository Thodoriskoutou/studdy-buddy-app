/** First name only, at most 40 characters (matches the Firestore rule). */
export function cleanFirstName(raw: string) {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 40);
}

/** A subject name typed by the user: trimmed, single spaces, at most 60 characters. */
export function cleanSubject(raw: string) {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 60);
}
