export const supportsAvailability = type => ['shelter', 'medical', 'water', 'food'].includes(type);
export function availabilityState(resource, now = Date.now()) {
  const check = resource.availability;
  if (!check || check.state === 'unknown') return 'unknown';
  if (!Number.isFinite(Date.parse(check.expires_at)) || Date.parse(check.expires_at) <= now) return 'expired';
  return check.state;
}
