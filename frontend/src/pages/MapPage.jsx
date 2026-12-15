import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { addBaseMap, saveOfflineMap, offlineMapState, onOfflineMapChange, MAP_BYTES } from '../offlineMap';
import { api, syncOfflineReports, getDataStatus, getCachedResources, connectionUsable, isServerReachable } from '../api';
import db from '../db';
import { locate, quickLocate, lastKnownLocation, locationPermission, accuracyLabel, ageParts, usableFix, inServiceArea, kmFromOtukpo, PRECISE_LOCATION_METERS } from '../location';
import { distanceKm, suggestedRoute, bestRoute, saveRoute, hasSavedRoute, compassPoint, hazardRadiusKm } from '../routing';
import '../map.css';
import MapIcon, { iconMarkup } from '../components/MapIcon';
import Signal from '../components/Signal';
import Availability from '../components/Availability';
import GuideTour from '../components/GuideTour';
import { guideSeen, markGuideSeen } from '../guideState';
import { LOCAL_PLACES, withLocalPlaces } from '../localPlaces';
import { useI18n, translate, LANGUAGES } from '../i18n';
import { addPlaceLabels, searchPlaces, nearestPlace, placesAlongRoute } from '../places';

const LANDMARKS = {
  otukpo: { label: 'Otukpo town centre', lat: 7.1904, lng: 8.1345 },
  market: { label: 'Otukpo Market', lat: 7.193, lng: 8.138 },
  church: { label: "St. Mary's Church", lat: 7.195, lng: 8.125 },
  ugbokolo: { label: 'Ugbokolo', lat: 6.985, lng: 7.98 },
  adoka: { label: 'Adoka', lat: 7.161, lng: 7.93 },
  apa: { label: 'Apa', lat: 7.5833, lng: 7.8333 },
  agatu: { label: 'Agatu', lat: 7.8856, lng: 7.9136 }
};
const TYPES = [
  ['shelter', 'Shelter', '#92502d', 'S'], ['water', 'Water', '#166681', 'W'],
  ['medical', 'Medical', '#b73333', '+'], ['food', 'Food', '#906917', 'F'],
  ['safe_zone', 'Safe zones', '#177767', 'C'], ['hazard', 'Hazards', '#b73333', '!']
];
// A verified record not re-checked within this window is flagged as possibly outdated.
const STALE_HOURS = 72;
function parseDate(value) {
  if (!value) return null;
  const date = new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : value.replace(' ', 'T') + 'Z');
  return Number.isNaN(date.getTime()) ? null : date;
}
function dateLabel(value) {
  const date = parseDate(value);
  return date ? date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : translate('time.unavailable');
}
function isStale(value, now = Date.now()) {
  const date = parseDate(value);
  return !date || now - date.getTime() > STALE_HOURS * 3600 * 1000;
}
const metresLabel = km => km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : `${km.toFixed(1)} km`;
const destinationKey = (id, isLandmark) => (isLandmark ? 'lm:' : '') + id;

const isPhone = () => window.matchMedia('(max-width: 760px)').matches;

export default function MapPage() {
  const navigate = useNavigate();
  const { t, lang, setLanguage } = useI18n();
  const typeName = id => t('type.' + id);
  const mapNode = useRef(null), map = useRef(null), markers = useRef(null), locationLayer = useRef(null), routeLayer = useRef(null);
  const locationRequest = useRef(0), routeRequest = useRef(0), prefetchedAt = useRef('');
  const pickingRef = useRef(false), pickReturn = useRef(false), handlers = useRef({});
  const [query, setQuery] = useState(''), [placeCard, setPlaceCard] = useState(null);
  // First visit: offer the guide (never force it on someone in a hurry). It stays one tap away in the header.
  const [guide, setGuide] = useState(false), [guidePrompt, setGuidePrompt] = useState(() => !guideSeen());
  const [resources, setResources] = useState(LOCAL_PLACES), [filter, setFilter] = useState(''), [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null), [list, setList] = useState(false), [planning, setPlanning] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine), [status, setStatus] = useState(getDataStatus());
  // On a phone the directions card starts folded to one line, so the route on the map stays in view.
  const [routeOpen, setRouteOpen] = useState(true);
  const [pending, setPending] = useState(0), [syncing, setSyncing] = useState(false), [notice, setNotice] = useState('');
  const [queueError, setQueueError] = useState('');
  const [menu, setMenu] = useState(false);
  const [offlineMap, setOfflineMap] = useState(offlineMapState());
  // Save the whole Idoma map on this device shortly after the first visit, so every street works offline.
  useEffect(() => { const stop = onOfflineMapChange(setOfflineMap); const timer = setTimeout(() => saveOfflineMap(), 3000); return () => { stop(); clearTimeout(timer); }; }, []);
  const [start, setStart] = useState('otukpo'), [end, setEnd] = useState('apa');
  const [location, setLocation] = useState(null), [confirmed, setConfirmed] = useState(false), [picking, setPicking] = useState(false);
  const [locating, setLocating] = useState(false), [locationMessage, setLocationMessage] = useState('');
  const [route, setRoute] = useState(null), [routing, setRouting] = useState(false), [routeError, setRouteError] = useState('');
  const coordinateDialog = useRef(null);
  const tracking = confirmed && location && !location.manual && !location.lastKnown && !picking;
  useEffect(() => {
    if (!tracking || !navigator.geolocation) return;
    let active = true;
    const watch = navigator.geolocation.watchPosition(({ coords }) => {
      const point = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
      if (active && usableFix(point)) setLocation(previous =>
        previous && !previous.manual && !previous.lastKnown ? point : previous);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 0 });
    return () => { active = false; navigator.geolocation.clearWatch(watch); };
  }, [Boolean(tracking)]);
  const openCoordinates = () => {
    const dialog = coordinateDialog.current;
    dialog.querySelector('[name="lat"]').value = location?.lat ?? '';
    dialog.querySelector('[name="lng"]').value = location?.lng ?? '';
    dialog.showModal();
  };
  const saveCoordinates = event => {
    event.preventDefault();
    const { lat, lng } = event.currentTarget.elements;
    const point = { lat: lat.valueAsNumber, lng: lng.valueAsNumber };
    if (!inServiceArea(point)) {
      lng.setCustomValidity('Enter coordinates within the Idoma service area.');
      lng.reportValidity();
      lng.setCustomValidity('');
      return;
    }
    if (picking) pinAt(point.lat, point.lng);
    else movePin(point.lat, point.lng);
    setLocationMessage('');
    map.current.setView([point.lat, point.lng], Math.max(map.current.getZoom(), 15));
    coordinateDialog.current.close();
  };
  const origin = start === 'location' && confirmed ? location : LANDMARKS[start];
  const visible = resources.filter(r => (!filter || r.type === filter) && r.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => origin ? distanceKm(origin, a) - distanceKm(origin, b) : a.name.localeCompare(b.name));

  useEffect(() => {
    let active = true, fresh = false;
    // Show what is saved on this phone straight away; never leave the map empty while the network decides.
    getCachedResources().then(({ resources: saved, updatedAt }) => {
      if (active && !fresh && saved.length) { setResources(withLocalPlaces(saved)); setStatus({ cached: true, updatedAt }); }
    }).catch(() => {});
    const refresh = async () => {
      try {
        const data = withLocalPlaces(await api.getResources());
        if (active && (data.length || !fresh)) { fresh = !getDataStatus().cached; setResources(data); setSelected(previous => previous ? data.find(r => r.id === previous.id) || null : null); setStatus(getDataStatus()); }
      } catch { if (active) setNotice(translate('notice.readFailed')); }
    };
    const queue = async () => {
      const reports = await db.reports_queue.toArray();
      if (active) { setPending(reports.length); setQueueError(reports.find(r => r.sync_error)?.sync_error || ''); }
    };
    const online = () => { setOffline(false); refresh(); };
    const offlineEvent = () => setOffline(true);
    const synced = event => { queue(); refresh(); if (event.detail?.count) setNotice(translate('notice.synced')); };
    const focus = () => { if (navigator.onLine) refresh(); };
    refresh(); queue();
    window.addEventListener('online', online);
    window.addEventListener('offline', offlineEvent);
    window.addEventListener('idoma-lifeline_synced', synced);
    window.addEventListener('idoma-lifeline_queue', queue);
    window.addEventListener('focus', focus);
    const timer = setInterval(() => { queue(); if (navigator.onLine) refresh(); }, 30000);
    return () => {
      active = false; clearInterval(timer);
      window.removeEventListener('online', online); window.removeEventListener('offline', offlineEvent);
      window.removeEventListener('idoma-lifeline_synced', synced); window.removeEventListener('idoma-lifeline_queue', queue);
      window.removeEventListener('focus', focus);
    };
  }, []);

  useEffect(() => {
    map.current = L.map(mapNode.current, { zoomControl: false }).setView([7.1904, 8.1345], 12);
    addBaseMap(map.current);
    L.control.zoom({ position: 'bottomright' }).addTo(map.current);
    L.control.scale({ position: 'bottomleft', imperial: false, maxWidth: 110 }).addTo(map.current);
    const labels = addPlaceLabels(map.current, place => handlers.current.pickPlace?.(place));
    markers.current = L.layerGroup().addTo(map.current);
    locationLayer.current = L.layerGroup().addTo(map.current);
    routeLayer.current = L.layerGroup().addTo(map.current);
    const instance = map.current;
    return () => {
      labels.remove();
      // Invalidate asynchronous work when this screen unmounts.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      locationRequest.current++;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      routeRequest.current++;
      instance.remove(); map.current = null;
    };
  }, []);

  useEffect(() => {
    markers.current.clearLayers();
    resources.filter(r => (!filter || r.type === filter || r.type === 'hazard') && r.name.toLowerCase().includes(search.toLowerCase())).forEach(resource => {
      const [, , color] = TYPES.find(t => t[0] === resource.type) || TYPES[0];
      const label = translate('type.' + resource.type);
      if (resource.type === 'hazard') L.circle([resource.lat, resource.lng], {radius:hazardRadiusKm(resource)*1000, color:'#b73333', weight:1, fillOpacity:0.12, interactive:false}).addTo(markers.current);
      const icon = L.divIcon({ className: 'resource-pin', html: `<span style="background:${color}">${iconMarkup(resource.type)}</span><i style="border-top-color:${color}"></i>`, iconSize: [36, 44], iconAnchor: [18, 44] });
      L.marker([resource.lat, resource.lng], { icon, title: `${label}: ${resource.name}` })
        // While choosing a start, tapping a pin puts the start there instead of opening its card.
        .on('click', () => { if (pickingRef.current) { handlers.current.pinAt?.(resource.lat, resource.lng, resource.name); return; } handlers.current.select(resource); })
        .addTo(markers.current);
    });
  }, [resources, filter, search, lang]);

  // Ask on first visit; an accurate fix becomes the start without a second confirmation.
  useEffect(() => {
    let cancelled = false;
    const startedAt = locationRequest.current;
    (async () => {
      let point = null;
      if (await locationPermission() !== 'denied') point = await quickLocate().catch(() => null);
      if (!usableFix(point)) {
        const last = lastKnownLocation();
        point = last && Date.now() - last.at < 7 * 86400000 ? { ...last, lastKnown: true } : null;
      }
      // Never override something the person has done since the page opened.
      if (cancelled || !point || startedAt !== locationRequest.current || !map.current) return;
      setLocation({ ...point, auto: true }); setConfirmed(true); setStart('location');
      if (L.latLng(point.lat, point.lng).distanceTo(L.latLng(7.1904, 8.1345)) < 150000) map.current.setView([point.lat, point.lng], 13, { animate: false });
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    locationLayer.current.clearLayers();
    if (!location) return;
    if (!location.manual && location.accuracy) L.circle([location.lat, location.lng], { radius: location.accuracy, color: '#005da8', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(locationLayer.current);
    // The start is a pin you can drag: moving it never needs a menu, and never closes what is open.
    const icon = L.divIcon({ className: 'you-pin', html: `<b></b><em>${translate(location.manual ? 'you.start' : 'you.here')}</em>`, iconSize: [18, 18], iconAnchor: [9, 9] });
    L.marker([location.lat, location.lng], { icon, draggable: true, autoPan: true, zIndexOffset: 1000, keyboard: false, title: translate('you.drag') })
      .bindTooltip(translate('you.drag'), { direction: 'bottom', offset: [0, 10] })
      .on('dragend', event => { const at = event.target.getLatLng(); handlers.current.movePin?.(at.lat, at.lng); })
      .addTo(locationLayer.current);
  }, [location, lang]);

  useEffect(() => { pickingRef.current = picking; }, [picking]);
  useEffect(() => {
    if (!picking) return;
    const click = event => handlers.current.pinAt?.(event.latlng.lat, event.latlng.lng);
    map.current.on('click', click); map.current.getContainer().style.cursor = 'crosshair';
    return () => { map.current?.off('click', click); if (map.current) map.current.getContainer().style.cursor = ''; };
  }, [picking]);

  // While online, quietly save road routes from here to the nearest place of each kind,
  // so "Directions" still shows real roads if the network drops later.
  useEffect(() => {
    if (offline || !location || location.manual || !resources.length) return;
    const cell = location.lat.toFixed(2) + ',' + location.lng.toFixed(2);
    if (prefetchedAt.current === cell) return;
    prefetchedAt.current = cell;
    const here = { lat: location.lat, lng: location.lng };
    const hazards = resources.filter(r => r.type === 'hazard' && r.status === 'verified');
    (async () => {
      for (const [type] of TYPES.filter(([id]) => id !== 'hazard')) {
        const nearest = resources.filter(r => r.type === type).sort((a, b) => distanceKm(here, a) - distanceKm(here, b))[0];
        if (!nearest || distanceKm(here, nearest) > 80 || hasSavedRoute(here, nearest.id)) continue;
        try { saveRoute(here, nearest.id, await suggestedRoute(here, nearest, hazards)); } catch { return; }
      }
    })();
  }, [location, resources, offline]);

  const clearRoute = () => { routeRequest.current++; setRouting(false); setRoute(null); setRouteError(''); routeLayer.current?.clearLayers(); };
  const useLocation = async () => {
    setPlanning(false); setList(false); setSelected(null); setMenu(false);
    const requestId = ++locationRequest.current;
    setLocating(true); setPicking(false); pickReturn.current = false; closePlace(); setLocationMessage('Requesting a fresh location estimate…');
    clearRoute(); setConfirmed(false); setLocation(null); setStart('otukpo');
    try {
      const point = await locate();
      if (requestId !== locationRequest.current) return;
      if (!inServiceArea(point)) { setLocationMessage(`Your device says you are about ${Math.round(kmFromOtukpo(point))} km from Otukpo, far outside Idoma land, so this location was not used. On a laptop using a phone hotspot, location is guessed from the mobile network and is usually wrong. Tap "Place a pin" to show where you are, or open this app on the phone itself.`); return; }
      setLocation(point);
      const approximate = point.accuracy > PRECISE_LOCATION_METERS;
      if (usableFix(point)) {
        setConfirmed(true); setStart('location');
        setLocationMessage(approximate ? `Using your location (within about ${accuracyLabel(point.accuracy)}). You can move the pin if needed.` : '');
      } else {
        setLocationMessage(`Location is only accurate to about ${accuracyLabel(point.accuracy)}. Use this estimate or place a pin.`);
      }
      // Show the full reported uncertainty; never cap the circle to make it look precise.
      map.current.fitBounds(L.latLng(point.lat, point.lng).toBounds(Math.max(point.accuracy, 50) * 2), { padding: [70, 70], maxZoom: 16 });
    } catch (error) { if (requestId === locationRequest.current) setLocationMessage(error.message); }
    finally { if (requestId === locationRequest.current) setLocating(false); }
  };
  const demo = () => {
    setMenu(false);
    locationRequest.current++; clearRoute(); setLocating(false); setLocation(null); setConfirmed(false); setPicking(false); pickReturn.current = false; closePlace();
    setStart('otukpo'); setEnd('apa'); setSelected(null); setList(false); setPlanning(false); setLocationMessage('Demo start: Otukpo town centre.');
    map.current.setView([7.1904, 8.1345], 12);
  };
  const drawRoute = (result, from) => {
    routeLayer.current.clearLayers();
    const color = result.remaining ? '#b73333' : '#005da8';
    const line = L.polyline(result.points.map(p => [p.lat, p.lng]), result.kind === 'straight'
      ? { color, weight: 5, dashArray: '1 12', lineCap: 'round' } : { color, weight: 5 }).addTo(routeLayer.current);
    L.marker([from.lat, from.lng], {icon:L.divIcon({className:'journey-marker',html:'<span>A</span>',iconSize:[28,28],iconAnchor:[14,14]})}).bindTooltip('Start here', {permanent:true,direction:'top'}).addTo(routeLayer.current);
    const finish = result.points[result.points.length-1];
    L.marker([finish.lat, finish.lng], {icon:L.divIcon({className:'journey-marker journey-finish',html:'<span>B</span>',iconSize:[28,28],iconAnchor:[14,14]})}).bindTooltip('Destination', {permanent:true,direction:'top'}).addTo(routeLayer.current);
    // A saved route may start a short walk away: show that first stretch as a dotted line.
    if (result.kind === 'saved' && result.gapKm > 0.05) L.polyline([[from.lat, from.lng], [result.points[0].lat, result.points[0].lng]], { color, weight: 4, dashArray: '1 10', lineCap: 'round' }).addTo(routeLayer.current);
    map.current.fitBounds(line.getBounds().extend([from.lat, from.lng]), { paddingTopLeft: [50, 50], paddingBottomRight: [50, isPhone() ? 150 : 50], maxZoom: 16 });
  };
  // Works online and offline: live road route, then a road route saved on this phone, then a compass direction.
  const showRoute = async (from, destination, key) => {
    if (distanceKm(from, destination) < 0.01) { setRouteError('Choose a different destination from your starting point.'); return; }
    clearRoute(); const requestId = ++routeRequest.current; setRouting(true);
    try {
      const hazards = resources.filter(r => r.type === 'hazard' && r.status === 'verified');
      const result = await bestRoute(from, destination, key, hazards, { online: !offline && connectionUsable(), wait: isServerReachable() ? 8000 : 3000 });
      if (requestId !== routeRequest.current) return;
      Object.assign(result, { via: result.kind === 'straight' ? [] : placesAlongRoute(result.points), startLabel: from.label, endLabel: destination.label || destination.name, phone: destination.contact_phone, from, destination, destinationKey:key, hazardRevision: JSON.stringify(hazards.map(h => [h.id,h.lat,h.lng,h.hazard_radius_m])), guessed: from.guessed, far: from.far });
      setRoute(result); setRouteOpen(!isPhone()); setPlanning(false); setSelected(null); setList(false);
      drawRoute(result, from);
      setNotice(previous => previous === 'Hazard information changed. Updating your route.' ? '' : previous);
    } catch (error) { if (requestId === routeRequest.current) setRouteError(error.message); }
    finally { if (requestId === routeRequest.current) setRouting(false); }
  };
  useEffect(() => {
    if (!route?.from) return;
    const revision = JSON.stringify(resources.filter(r => r.type === 'hazard' && r.status === 'verified').map(h => [h.id,h.lat,h.lng,h.hazard_radius_m]));
    if (revision !== route.hazardRevision) {
      setNotice('Hazard information changed. Updating your route.');
      showRoute(route.from, route.destination, route.destinationKey);
    }
    // showRoute uses the current resources; the revision prevents repeat routing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resources, route]);
  const youLabel = point => point.manual ? (point.label || 'Your chosen pin') : point.lastKnown ? t('route.youLast') : t('route.you');
  // Directions straight from a place card: start from wherever the person is, with no form to fill.
  const routeTo = async destination => {
    let from = start === 'location' && confirmed && location ? location : null, fresh = null;
    if (!from) {
      setRouting(true);
      const requestId = locationRequest.current;
      fresh = await quickLocate().catch(() => null);
      if (requestId !== locationRequest.current) { setRouting(false); return; }
      if (usableFix(fresh)) { from = fresh; locationRequest.current++; setLocation(fresh); setConfirmed(true); setStart('location'); }
      else { const last = lastKnownLocation(); if (last) from = { ...last, lastKnown: true }; }
    }
    const far = !from && Boolean(fresh) && !inServiceArea(fresh);
    from = from ? { ...from, label: youLabel(from) } : { ...LANDMARKS.otukpo, guessed: true, far };
    await showRoute(from, destination, destinationKey(destination.id));
  };
  const calculate = () => {
    setRouteError('');
    if (!origin) { setRouteError('Choose a landmark or confirm your starting pin.'); return; }
    const destination = LANDMARKS[end] || resources.find(r => r.id === end);
    if (!destination) { setRouteError('Please choose a destination.'); return; }
    showRoute({ ...origin, label: origin.label || youLabel(origin) }, destination, destinationKey(end, Boolean(LANDMARKS[end])));
  };
  const ago = at => { const a = ageParts(new Date(at).getTime()); if (a.unit === 'min' && a.n < 1) return t('route.justNow'); return `${a.n} ${t('unit.' + a.unit)}`; };
  const sync = async () => {
    setSyncing(true);
    try { const count = await syncOfflineReports(); setNotice(t(count ? 'notice.synced' : 'notice.noneSynced')); }
    catch { setNotice(t('notice.syncFailed')); }
    finally { setSyncing(false); }
  };
  const [selectionVersion, setSelectionVersion] = useState(0);
  const openResult = (place, resource) => {
    setSelectionVersion(n => n + 1); // Repeat selections should recenter after a pan.
    // A late GPS response must not pull the map away from a search result.
    locationRequest.current++;
    setLocating(false); setLocationMessage(''); setMenu(false);
    setQuery(''); setList(false); setPlanning(false);
    setPlaceCard(place); setSelected(resource);
    if (picking) cancelPick();
    if (routing) clearRoute();
  };
  const select = resource => openResult(null, resource);

  // Changing the start pin hides open cards only while you tap the map, then brings back what you were doing:
  // the journey panel reopens, and a route on screen is redrawn from the new start.
  const placePin = () => {
    if (picking) { cancelPick(); return; }
    if (selected && selected.type !== 'hazard') setEnd(selected.id);
    pickReturn.current = { planning: planning || Boolean(selected && selected.type !== 'hazard'), route };
    locationRequest.current++; setLocating(false); setPicking(true);
    if (isPhone()) setRouteOpen(false); // keep the map clear to tap; the folded route card stays on screen
    setPlanning(false); setList(false); setSelected(null); closePlace(); setMenu(false); setLocationMessage('');
  };
  const cancelPick = () => {
    setPicking(false); setLocationMessage('');
    if (pickReturn.current?.planning) setPlanning(true);
    pickReturn.current = false;
  };
  const pinAt = (lat, lng, name) => {
    const wasPicking = pickingRef.current, back = pickReturn.current;
    pickReturn.current = false;
    locationRequest.current++; setLocating(false);
    const pin = { lat, lng, manual: true, label: name };
    setLocation(pin); setConfirmed(true); setStart('location');
    setPicking(false); setLocationMessage(''); closePlace();
    if (back?.route?.destination) showRoute({ ...pin, label: youLabel(pin) }, back.route.destination, back.route.destinationKey);
    else if (wasPicking) setPlanning(true);
  };
  // Dragging the pin: keep every open card as it is, and follow along with the route if one is showing.
  const movePin = (lat, lng) => {
    locationRequest.current++; setLocating(false);
    const pin = { lat, lng, manual: true };
    setLocation(pin); setConfirmed(true); setStart('location');
    if (route?.destination) showRoute({ ...pin, label: youLabel(pin) }, route.destination, route.destinationKey);
  };
  const closePlace = () => setPlaceCard(null);
  const choosePlace = place => openResult(place, null);

  // Measure the actual free space after the result card mounts. The on-screen
  // keyboard, offline banner and translated copy can all change that space.
  const result = placeCard || selected;
  const resultName = result?.name, lat = result?.lat, lng = result?.lng, view = result?.view;
  useEffect(() => {
    if (!resultName) return;
    const instance = map.current;
    const surface = instance.getContainer();
    const workspace = surface.parentElement;
    const card = workspace.querySelector('.resource-details');
    const controls = workspace.querySelector('.map-discovery');
    const area = view && L.latLngBounds(view);
    const point = area ? area.getCenter() : L.latLng(lat, lng);
    const label = document.createElement('span');
    label.textContent = area ? translate('place.approximate', { name: resultName }) : resultName;
    const icon = L.divIcon({ className: 'search-focus' + (area ? ' area-focus' : ''), html: label, iconSize: [0, 0] });
    const focus = L.marker(point, { icon, interactive: false, keyboard: false, pane: 'tooltipPane' }).addTo(instance);
    const frame = () => {
      instance.invalidateSize({ pan: false });
      const bounds = surface.getBoundingClientRect(), panel = card.getBoundingClientRect();
      const side = panel.width < bounds.width * 0.7;
      const left = side ? panel.right - bounds.left : 0;
      const top = controls.getBoundingClientRect().bottom - bounds.top;
      const bottom = side ? bounds.height : panel.top - bounds.top;
      const zoom = area ? 14 : Math.max(instance.getZoom(), 16);
      const offset = L.point(left / 2, (top + bottom - bounds.height) / 2 + (area ? 0 : 20));
      const center = instance.unproject(instance.project(point, zoom).subtract(offset), zoom);
      instance.setView(center, zoom, { animate: false });
    };
    card.scrollTop = 0;
    frame();
    const observer = new ResizeObserver(frame);
    [card, controls, surface].forEach(el => observer.observe(el));
    return () => { observer.disconnect(); focus.remove(); };
  }, [resultName, lat, lng, view, lang, selectionVersion]);

  const imHere = place => {
    pinAt(place.lat, place.lng, place.name);
    setLocationMessage(t('place.startSet', { name: place.name }));
  };
  useEffect(() => {
    handlers.current = { select, pinAt, movePin, pickPlace: place => pickingRef.current ? pinAt(place.lat, place.lng, place.name) : choosePlace(place) };
  });
  // "2.1 km north-east of Okete": a name people can ask for, instead of coordinates.
  const nearText = (point, options) => {
    const near = nearestPlace(point, options);
    if (!near) return '';
    return near.km < 0.5 ? t('near.in', { name: near.place.name }) : t('near.dir', { dist: metresLabel(near.km), dir: t('dir.' + near.dir), name: near.place.name });
  };
  const whereAmI = location && confirmed ? nearText(location) : '';
  const found = query.trim().length >= 2 ? [
    ...resources.filter(r => r.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 3).map(r => ({ resource: r })),
    ...searchPlaces(query, origin).map(place => ({ place })),
  ] : [];
  // One tap on a need shows the nearest matching places straight away.
  const chooseNeed = id => {
    if (filter === id) { setFilter(''); setList(false); return; }
    setFilter(id); setSearch(''); setSelected(null); closePlace(); setPlanning(false); setLocationMessage(''); setMenu(false);
    setList(id !== 'hazard');
  };
  const openGuide = () => { setGuidePrompt(false); setMenu(false); setList(false); setSelected(null); setPlanning(false); closePlace(); setQuery(''); setLocationMessage(''); setGuide(true); };
  const declineGuide = () => { markGuideSeen(); setGuidePrompt(false); };
  const toggleList = () => { setList(!list); setPlanning(false); setSelected(null); closePlace(); setLocationMessage(''); setMenu(false); };
  const toggleDirections = () => { setPlanning(!planning); setList(false); setSelected(null); closePlace(); setLocationMessage(''); setMenu(false); };

  return <div className="lifeline-map">
    <header className="map-header">
      <div className="brand"><MapIcon name="map" /><strong>Idoma Lifeline</strong></div>
      <div className="header-actions">
        {LANGUAGES.length > 1 && <select className="language-select" aria-label={t('nav.language')} title={t('nav.language')} value={lang} onChange={e => setLanguage(e.target.value)}>{LANGUAGES.map(([code, name, short]) => <option key={code} value={code} aria-label={name}>{short}</option>)}</select>}
        <Signal state={offline ? 'offline' : status.cached ? 'saved' : 'online'} label={t(offline ? 'status.offline' : status.cached ? 'status.saved' : 'status.online')} />
        <button className="header-guide" aria-label={t('guide.open')} title={t('guide.open')} onClick={openGuide}><MapIcon name="help" /><span>{t('guide.button')}</span></button>
        <button className={planning ? 'active header-directions' : 'header-directions'} aria-label="Directions" title={t('nav.directions')} onClick={toggleDirections}><MapIcon name="route" /><span>{t('nav.directions')}</span></button>
        <button className="coordinator-button icon-button" title={t('nav.coordinator')} aria-label="Coordinator" onClick={() => navigate('/admin/login')}><MapIcon name="user" /></button>
        <button className="icon-button" aria-label="More options" title={t('nav.more')} aria-expanded={menu} onClick={() => setMenu(!menu)}><MapIcon name="more" /></button>
      </div>
    </header>
    {menu && <aside className="map-menu"><strong>{t('menu.title')}</strong><p className="muted">{status.updatedAt ? t('menu.updated', { date: dateLabel(status.updatedAt) }) : t('menu.waiting')}</p>{offlineMap.status === 'saved' ? <p className="offline-map-note"><MapIcon name="check" />{t('map.saved', { mb: (MAP_BYTES / 1e6).toFixed(1) })}</p> : offlineMap.status === 'saving' ? <p className="offline-map-note">{t('map.saving', { pct: Math.round(offlineMap.progress * 100) })}</p> : <button onClick={() => saveOfflineMap({ force: true })} disabled={offline}><MapIcon name="map" />{t('map.save', { mb: (MAP_BYTES / 1e6).toFixed(1) })}</button>}<button onClick={demo}><MapIcon name="map" />{t('menu.demo')}</button><button onClick={openCoordinates}>Enter coordinates</button><button onClick={placePin}><MapIcon name="pin" />{t('menu.pin')}</button><button onClick={sync} disabled={offline || syncing}>{t(syncing ? 'menu.syncing' : 'menu.sync')}</button>{LANGUAGES.length > 1 && <div className="menu-languages" role="group" aria-label={t('nav.language')}>{LANGUAGES.map(([code, name]) => <button key={code} className={lang === code ? 'active' : ''} aria-pressed={lang === code} onClick={() => setLanguage(code)}>{name}</button>)}</div>}<p className="muted">{t('menu.prototype')}<br />{t('menu.simulated')}</p></aside>}
    {(offline || (status.cached && status.updatedAt) || pending > 0 || queueError) && <div className="data-strip" role="status">
      <span>{offline ? t('strip.offline') : status.cached ? t('strip.cached') : ''}</span>
      {offline && offlineMap.status !== 'saved' && <span>{t('strip.mapMissing')}</span>}
      {pending > 0 && <span>{t(pending === 1 ? 'strip.pendingOne' : 'strip.pendingMany', { n: pending })}</span>}
      {pending > 0 && <button onClick={sync} disabled={offline || syncing}>{t(syncing ? 'menu.syncing' : 'menu.sync')}</button>}
      {queueError && <span role="alert">{t('strip.queueError', { error: queueError })}</span>}
    </div>}
    <main className={result ? "map-workspace showing-result" : "map-workspace"}>
      <div ref={mapNode} className="map-surface" aria-label="Emergency resources map" />
      <section className={query ? "map-discovery searching" : "map-discovery"} aria-label="Find resources">
        <h1 className="sr-only">{t('find.heading')}</h1>
        <div className="place-search" role="search">
          <MapIcon name="search" />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); if (found[0].place) choosePlace(found[0].place); else select(found[0].resource); e.currentTarget.blur(); } if (e.key === 'Escape') setQuery(''); }}
            placeholder={t('search.placeholder')} aria-label={t('search.label')} autoComplete="off" enterKeyHint="search" />
          {query && <button className="search-clear" aria-label={t('search.clear')} onClick={() => setQuery('')}>×</button>}
          {query.trim().length >= 2 && <ul className="search-results" role="listbox" aria-label={t('search.label')}>
            {found.length === 0 && <li className="search-empty">{t('search.none')}</li>}
            {found.map(item => item.place
              ? <li key={item.place.id}><button role="option" aria-selected="false" onClick={() => choosePlace(item.place)}><MapIcon name="pin" /><span><strong>{item.place.name}</strong><small>{t('place.' + item.place.kind)} · {item.place.address ? `${item.place.address} · ${item.place.view ? 'Otukpo' : nearestPlace(item.place, { townsOnly: true })?.place.name || ''}` : nearText(item.place, { exclude: item.place.key, townsOnly: true })}</small></span></button></li>
              : <li key={item.resource.id}><button role="option" aria-selected="false" onClick={() => select(item.resource)}><MapIcon name={item.resource.type} /><span><strong>{item.resource.name}</strong><small>{typeName(item.resource.type)}{origin ? ` · ${distanceKm(origin, item.resource).toFixed(1)} km` : ''}</small></span></button></li>)}
          </ul>}
        </div>
        <div className="need-filters"><button className={!filter ? 'active' : ''} onClick={() => setFilter('')}>{t('filter.all')}</button>{TYPES.map(([id, , color]) => <button key={id} className={filter === id ? 'active' : ''} aria-pressed={filter === id} onClick={() => chooseNeed(id)}><span style={{ color: filter === id ? 'inherit' : color }}><MapIcon name={id} /></span>{typeName(id)}</button>)}</div>
        <button className={'list-toggle ' + (list ? 'active' : '')} onClick={toggleList} aria-label={t(list ? 'view.map' : 'view.list')} aria-pressed={list}><MapIcon name={list ? 'map' : 'list'} /><span>{t(list ? 'view.map' : 'view.list')}</span></button>
      </section>
      {!list && !selected && !placeCard && !planning && !locationMessage && !picking && !route && !query && <button className="map-hint where-chip" onClick={openCoordinates}>
        <MapIcon name="location" /><span>{location ? <>{location.manual ? 'Chosen pin' : location.lastKnown ? 'Last known location' : 'Device location'}{whereAmI && ` · ${whereAmI}`}<br />{location.lat.toFixed(5)}, {location.lng.toFixed(5)} · Edit</> : 'Enter current coordinates'}</span>
      </button>}
      <dialog ref={coordinateDialog} aria-label="Edit current coordinates" className="coordinate-dialog">
        <form onSubmit={saveCoordinates}>
          <h2>Edit current coordinates</h2>
          <label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" required /></label>
          <label>Longitude<input name="lng" type="number" step="any" min="-180" max="180" required /></label>
          <div><button type="button" onClick={() => coordinateDialog.current.close()}>Cancel</button> <button className="primary">Use coordinates</button></div>
        </form>
      </dialog>
      <button className="locate-control icon-button" onClick={useLocation} disabled={locating} aria-label="Use my location" title="Use my location"><MapIcon name="location" /></button>
      {(locationMessage || picking) && <div className="location-notice" role="status"><p>{picking ? t('pick.prompt') : locationMessage}</p>{location && !confirmed && !picking && <button onClick={() => { clearRoute(); setConfirmed(true); setStart('location'); setLocationMessage(`Starting point confirmed by you · Browser accuracy ${accuracyLabel(location.accuracy)}`); }}>Use this estimate</button>}<button onClick={placePin}><MapIcon name="pin" />{picking ? 'Cancel pin' : 'Place a pin'}</button>{!picking && <button aria-label="Dismiss location message" onClick={() => setLocationMessage('')}>Dismiss</button>}</div>}
      {placeCard && <section className={`map-panel resource-details place-card${placeCard.view ? ' area-card' : ''}`} aria-label={placeCard.name}><div className="panel-heading"><div className="card-kind"><span className="pin-tile place-tile"><MapIcon name="pin" /></span><span><b>{t('place.' + placeCard.kind)}</b></span></div><button onClick={closePlace}>{t('close')}</button></div>
        <h2>{placeCard.name}</h2>
        {placeCard.address && <p className="place-address"><MapIcon name="pin" />{placeCard.address}</p>}
        {placeCard.view ? <>
          <p className="muted">{t('place.areaOnly')}</p>
          <a className="area-directions" target="_blank" rel="noopener noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([placeCard.name, placeCard.address, 'Otukpo, Benue, Nigeria'].join(', '))}`}>
            <MapIcon name="route" />{t('place.go')} · Google Maps ↗
          </a>
          <div className="card-actions">
            <button onClick={() => { if (picking) closePlace(); else placePin(); }}><MapIcon name="pin" />{t('menu.pin')}</button>
            <button className="primary" onClick={useLocation} disabled={locating}><MapIcon name="location" />{t('place.gps')}</button>
          </div>
        </> : <>
          <p className="muted">{nearText(placeCard, { exclude: placeCard.key, townsOnly: true })}</p>
          {origin && <p className="resource-distance">{t('details.distance', { km: distanceKm(origin, placeCard).toFixed(1), origin: origin.label || youLabel(origin) })}</p>}
          <div className="card-actions"><button onClick={() => imHere(placeCard)}><MapIcon name="location" />{t('place.here')}</button><button className="primary" disabled={routing} onClick={() => { const place = placeCard; closePlace(); routeTo(place); }}><MapIcon name="route" />{t('place.go')}</button></div>
        </>}
        {!placeCard.view && <p className="muted place-source">{t(placeCard.aliases ? 'place.directorySource' : 'place.source')}</p>}</section>}
      {list && <section className="map-panel resource-list"><div className="panel-heading"><h2>{t('list.heading')}</h2><button onClick={() => setList(false)}>{t('close')}</button></div><label>{t('list.search')}<input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('list.placeholder')} /></label><p className="muted">{t('list.distances', { origin: origin?.label || t('list.yourPin') })}</p>{visible.length === 0 && <p>{t(offline ? 'list.noneOffline' : 'list.none')}</p>}{visible.map(r => <button className="resource-row" key={r.id} onClick={() => select(r)}><strong>{r.name}</strong><span>{typeName(r.type)} · {origin ? `${distanceKm(origin, r).toFixed(1)} km` : t('list.noDistance')}</span><small>{r.directory ? t('details.directory') : <>{isStale(r.verified_at) && <em className="stale-badge">{t('fresh.stale')}</em>}{t('list.verified', { date: dateLabel(r.verified_at) })}</>}</small><Availability resource={r} compact /></button>)}</section>}
      {planning && <section className="map-panel route-panel"><div className="panel-heading"><h2>Plan your journey</h2><button onClick={() => setPlanning(false)}>Close</button></div><p className="muted">Choose where you are and where you need to go.</p><div className="route-location-actions"><button aria-label="Find route starting location" onClick={useLocation} disabled={locating}>Use my location</button><button onClick={placePin}>Place a pin</button><button onClick={openCoordinates}>Enter coordinates</button></div><label>Starting point<select value={start} onChange={e => { setStart(e.target.value); clearRoute(); }}>{confirmed && location && <option value="location">{location.manual ? 'Your chosen pin' : 'Your location'}</option>}{Object.entries(LANDMARKS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}</select></label><label>Destination<select value={end} onChange={e => { setEnd(e.target.value); clearRoute(); }}><optgroup label="Landmarks">{Object.entries(LANDMARKS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}</optgroup><optgroup label="Resources">{resources.filter(r => r.type !== 'hazard').map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</optgroup></select></label><button className="primary" disabled={routing} onClick={calculate}>{routing ? t('route.finding') : 'Show the way'}</button>{routeError && <p className="warning" role="alert">{routeError}</p>}</section>}
      {routing && !planning && <div className="map-toast" role="status">{t('route.finding')}</div>}
      {route && !result && <aside className={`route-result ${route.remaining ? 'danger' : ''} ${routeOpen ? 'open' : 'folded'}`} role="status">
        <div className="route-head"><span className="pin-tile route-tile" aria-hidden="true">{route.kind === 'straight' ? <span className="route-arrow" style={{ transform: `rotate(${route.bearing}deg)` }}>↑</span> : <MapIcon name={route.remaining ? 'hazard' : 'route'} />}</span>
          <button className="route-summary" aria-expanded={routeOpen} aria-label={t(routeOpen ? 'route.less' : 'route.more')} onClick={() => setRouteOpen(!routeOpen)}><strong>{t('route.' + route.kind, { km: route.distance.toFixed(1), dir: t('dir.' + compassPoint(route.bearing || 0)) })}</strong><span className="route-walk">{t(route.kind === 'straight' ? 'route.bearingOnly' : 'route.drivingProfile')}</span></button>
          <button className="route-fold" aria-hidden="true" tabIndex={-1} onClick={() => setRouteOpen(!routeOpen)}><MapIcon name="chevron" /></button>
          {!routeOpen && <button className="route-x" aria-label={t('route.close')} onClick={clearRoute}>×</button>}</div>
        {!routeOpen && route.remaining > 0 && <p className="route-danger">{t('route.danger', { n: route.remaining })}</p>}
        {!routeOpen && route.far && <p className="warning">{t('route.far')}</p>}
        {routeOpen && <><p className="route-legend">A: Start &rarr; B: Destination. Shaded red areas show reported hazards.</p><p>{t('route.from', { from: route.startLabel, to: route.endLabel })}</p>
        {route.via?.length > 0 && <p className="route-via"><b>{t('route.via')}</b>{route.via.map(p => p.name).join(' → ')}</p>}
        {route.far && <p className="warning">{t('route.far')}</p>}{route.guessed && !route.far && <p className="warning">{t('route.fromGuess')}</p>}
        {route.kind === 'straight' && <p className="route-note">{t('route.straightNote', { dir: t('dir.' + compassPoint(route.bearing)) })}</p>}
        {route.kind === 'saved' && <p className="route-note">{t('route.savedNote', { age: ago(route.createdAt) })}</p>}
        {route.kind === 'saved' && route.gapKm > 0.05 && <p>{t('route.savedGap', { m: metresLabel(route.gapKm) })}</p>}
        <p className={route.remaining ? 'route-danger' : ''}>{t(route.remaining ? 'route.danger' : 'route.clear', { n: route.remaining })}</p>
        {route.avoided > 0 && <p>{t('route.avoided', { n: route.avoided })}</p>}
        <div className="card-actions">{route.phone && <a className="call-button primary-call" href={`tel:${route.phone.replace(/[^+\d]/g, '')}`}><MapIcon name="phone" />{t('details.call')}</a>}<button onClick={placePin}><MapIcon name="pin" />{t('route.moveStart')}</button><button onClick={clearRoute}>{t('route.close')}</button></div></>}
      </aside>}
      {selected && <section className="map-panel resource-details"><div className="panel-heading"><div className="card-kind"><span className="pin-tile" style={{ background: (TYPES.find(x => x[0] === selected.type) || TYPES[0])[2] }}><MapIcon name={selected.type} /></span><span><b>{typeName(selected.type)}</b>{selected.directory ? <em className="verified">{t('details.directory')}</em> : isStale(selected.verified_at) ? <em className="verified stale">{t('fresh.stale')}</em> : <em className="verified"><MapIcon name="check" />{t('details.verified')}</em>}</span></div><button onClick={() => setSelected(null)}>{t('close')}</button></div><h2>{selected.name}</h2><p className="resource-distance">{origin && t('details.distance', { km: distanceKm(origin, selected).toFixed(1), origin: origin.label || t('list.yourPin') })}</p>{selected.directory ? <p className="muted"><a href={selected.source_url} target="_blank" rel="noreferrer">{t('details.source')}</a> &middot; {t('details.directoryNote')}</p> : <p className="muted">{t('details.lastVerified', { date: dateLabel(selected.verified_at) })}</p>}{!selected.directory && isStale(selected.verified_at) && <p className="stale-note" role="note">{t('fresh.staleNote')}</p>}<Availability resource={selected} /><p>{selected.description || t('details.noDetails')}</p>{selected.capacity != null && <p>{t('details.capacity')} <strong>{selected.capacity}</strong></p>}<details><summary>{t('details.coordinates')}</summary><p>{Number(selected.lat).toFixed(4)}, {Number(selected.lng).toFixed(4)}</p></details><div className="card-actions">{selected.contact_phone && <a className="call-button primary-call" href={`tel:${selected.contact_phone.replace(/[^+\d]/g, '')}`}><MapIcon name="phone" />{t('details.call')}</a>}{selected.type !== 'hazard' && <button className={selected.contact_phone ? '' : 'primary'} disabled={routing} onClick={() => routeTo(selected)}><MapIcon name="route" />{t('details.directions')}</button>}</div></section>}
      {notice && <div className="map-toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label={t('notice.dismiss')}>×</button></div>}
      <button className="report-action" aria-label="+ Report a resource or hazard" onClick={() => navigate('/report')}><MapIcon name="report" />{t('nav.report')}</button>
      <div className="demo-label">{t('demo.label')}</div>
      {guidePrompt && !guide && !query && !menu && !locationMessage && !selected && !placeCard && !list && !planning && !route && !picking && <aside className="guide-prompt" aria-label={t('guide.open')}>
        <span className="guide-icon"><MapIcon name="help" /></span>
        <p><strong>{t('guide.promptTitle')}</strong>{t('guide.promptBody')}</p>
        <div><button className="primary" onClick={openGuide}>{t('guide.promptYes')}</button><button onClick={declineGuide}>{t('guide.promptNo')}</button></div>
      </aside>}
    </main>
    {guide && <GuideTour onClose={() => setGuide(false)} />}
    <nav className="mobile-map-nav" aria-label="Main navigation">
      <button className="active" onClick={() => { setList(false); setSelected(null); setPlanning(false); }}><MapIcon name="map" />{t('nav.map')}</button>
      <button className="report-button" aria-label="+ Report a resource or hazard" onClick={() => navigate('/report')}><MapIcon name="report" />{t('nav.report')}</button>
      <button onClick={() => navigate('/admin/login')}><MapIcon name="user" />{t('nav.coordinator')}</button>
    </nav>
  </div>;
}
