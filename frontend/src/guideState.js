// Whether this device has already seen (or declined) the first-use guide. Per-device convenience only.
const SEEN_KEY = 'lifeline-guide-seen';
export function guideSeen() { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return true; } }
export function markGuideSeen() { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage blocked: the prompt may show again */ } }
