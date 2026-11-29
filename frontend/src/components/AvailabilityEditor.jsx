import { useState } from 'react';
import { api } from '../api';
import Availability from './Availability';
import { supportsAvailability } from '../availability';

export default function AvailabilityEditor({ resource }) {
  const [current, setCurrent] = useState(resource);
  const [state, setState] = useState('unknown');
  const [method, setMethod] = useState('facility_call');
  const [spaces, setSpaces] = useState('');
  const [hours, setHours] = useState(4);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (!supportsAvailability(resource.type)) return null;
  const save = async e => {
    e.preventDefault(); setSaving(true); setMessage('');
    try {
      const updated = await api.confirmAvailability(resource.id, {
        state, method: state === 'unknown' ? 'unknown' : method, valid_hours: hours,
        available_spaces: state === 'open' && spaces !== '' ? Number(spaces) : null
      });
      setCurrent(updated); setMessage('Availability saved. The public map refreshes when reopened or within 30 seconds.');
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  };
  return <section className="availability-editor">
    <h2>Confirm current availability</h2>
    <p>Record what the facility confirmed. This is separate from verifying its location. Demo records are sample information.</p>
    <Availability resource={current} />
    <form onSubmit={save}>
      <label htmlFor="availability-state">Current status</label>
      <select id="availability-state" value={state} onChange={e => { setState(e.target.value); setSpaces(''); }}>
        <option value="unknown">Unknown / unable to confirm</option><option value="open">Open / accepting requests</option><option value="full">Full / unavailable</option><option value="closed">Closed</option>
      </select>
      {state !== 'unknown' && <><label htmlFor="availability-method">How did you confirm?</label><select id="availability-method" value={method} onChange={e => setMethod(e.target.value)}><option value="facility_call">Called the facility</option><option value="site_visit">Visited the site</option></select></>}
      {state === 'open' && ['shelter', 'medical'].includes(resource.type) && <><label htmlFor="availability-spaces">Available spaces (leave blank if unknown)</label><input id="availability-spaces" type="number" min="0" max={resource.capacity ?? 100000} step="1" value={spaces} onChange={e => setSpaces(e.target.value)} /></>}
      <label htmlFor="availability-hours">Re-check after</label><select id="availability-hours" value={hours} onChange={e => setHours(Number(e.target.value))}>{[1, 4, 12, 24].map(h => <option key={h} value={h}>{h} hour{h > 1 ? 's' : ''}</option>)}</select>
      <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save availability confirmation'}</button>
      {message && <p role="status">{message}</p>}
    </form>
  </section>;
}
