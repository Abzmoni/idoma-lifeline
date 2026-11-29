// Public directory locations researched 29 November 2026. These are NOT live
// availability checks or coordinator/site verifications. Keep provenance visible.
export const LOCAL_PLACES = [
  { id: 'directory-general-otukpo', name: 'General Hospital Otukpo / FUHS Teaching Hospital', lat: 7.20431, lng: 8.15636, contact_phone: '+2348038759701', address: 'Otukpo 1, beside Methodist Church (teaching hospital site)', source_url: 'https://www.veligraph.com/facility/general-hospital-otukpo-benue' },
  { id: 'directory-otia', name: 'Otia Hospital', lat: 7.19379, lng: 8.14537, contact_phone: '+2348064880909', address: '1 Kano Street, Otukpo', source_url: 'https://www.veligraph.com/facility/otia-hospital-benue' },
  { id: 'directory-maranthan', name: 'Maranthan Hospital', lat: 7.19548, lng: 8.13234, contact_phone: '+2349063469381', address: '1 Aba Street, Jericho Road, Otukpo', source_url: 'https://www.veligraph.com/facility/maranthan-hospital-benue' },
].map(place => ({ ...place, type: 'medical', status: 'directory', directory: true, capacity: null, availability: null, description: place.address }));

export function withLocalPlaces(resources) {
  // Replace the original fictitious hospital fixture, while retaining real edits.
  const records = resources.filter(r => !(r.name === 'General Hospital Otukpo' && r.contact_phone === '+2348055556666'));
  return [...records, ...LOCAL_PLACES.filter(place => !records.some(r => r.id === place.id || r.name.toLowerCase() === place.name.toLowerCase()))];
}
