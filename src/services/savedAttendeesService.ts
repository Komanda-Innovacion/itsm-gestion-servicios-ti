const KEY = "meeting-saved-attendees";
const MAX_ATTENDEES = 20;

export interface SavedAttendee {
  kind: "user" | "guest";
  user_id?: string;
  guest_name?: string;
  guest_email?: string;
  display_name: string;
  updated_at: string;
}

export function savedAttendeeKey(entry: SavedAttendee): string {
  if (entry.kind === "user" && entry.user_id) return `user:${entry.user_id}`;
  const email = entry.guest_email?.trim().toLowerCase();
  const name = entry.guest_name?.trim().toLowerCase();
  return email ? `guest:${email}` : `guest:${name}`;
}

export function getSavedAttendees(): SavedAttendee[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is SavedAttendee =>
        e &&
        typeof e === "object" &&
        (e.kind === "user" || e.kind === "guest") &&
        typeof e.display_name === "string",
    );
  } catch {
    return [];
  }
}

export function saveAttendee(entry: SavedAttendee): void {
  try {
    const saved = getSavedAttendees();
    const key = savedAttendeeKey(entry);
    const next = saved
      .filter((e) => savedAttendeeKey(e) !== key)
      .concat({ ...entry, updated_at: new Date().toISOString() })
      .sort((a, b) => (a.updated_at > b.updated_at ? -1 : 1))
      .slice(0, MAX_ATTENDEES);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* localStorage may be full or unavailable */
  }
}

export function removeSavedAttendee(entryOrKey: SavedAttendee): void {
  try {
    const key = savedAttendeeKey(entryOrKey);
    const next = getSavedAttendees().filter((e) => savedAttendeeKey(e) !== key);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* noop */
  }
}
