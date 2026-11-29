import { useEffect, useState } from 'react';
import { availabilityState, supportsAvailability } from '../availability';
import { useI18n } from '../i18n';
import '../availability.css';

export default function Availability({ resource, compact = false }) {
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(timer); }, []);
  if (!supportsAvailability(resource.type)) return null;
  const state = availabilityState(resource, now), check = resource.availability;
  const dateLabel = value => new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (compact && state === 'unknown') return null;
  if (compact) return <span className={`availability-label ${state}`}>{t('availability.' + state)}</span>;
  if (state === 'unknown') return <p className="availability-help">{t(resource.contact_phone ? 'availability.callFirst' : 'availability.checkFirst')}</p>;
  return <div className={`availability-card ${state}`}>
    <strong>{t('availability.' + state)}</strong>
    {state === 'open' && check.available_spaces != null && <p>{t('availability.spaces', { n: check.available_spaces })}</p>}
    {check && <p>{t('availability.checked', { date: dateLabel(check.confirmed_at), method: t('availability.' + check.method) })}</p>}
    {check && state !== 'unknown' && <p>{t('availability.recheck', { date: dateLabel(check.expires_at) })}</p>}
    <p>{t(['full', 'closed'].includes(state) ? 'availability.alternative' : 'availability.call')}</p>
  </div>;
}
