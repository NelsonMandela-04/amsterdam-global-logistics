(function () {
  'use strict';

  const STORAGE_KEY = 'agl_shipments_v1';
  const TICK_MS = 8000; // demo simulation step interval

  const STAGES = [
    'Shipment Registered',
    'Package Received',
    'Processing at Origin Country',
    'Departed Origin Country',
    'In International Transit',
    'Arrived at Destination Country',
    'Customs Clearance',
    'Out for Delivery',
    'Successfully Delivered'
  ];

  const STATE_META = {
    ACTIVE:    { label: 'Tracking Active', badge: 'success' },
    PAUSED:    { label: 'Tracking Paused', badge: 'warning text-dark' },
    DELIVERED: { label: 'Delivered',       badge: 'primary' }
  };

  const CITY_PRESETS = [
    { name: 'Shanghai, China',          lat: 31.2304, lng: 121.4737 },
    { name: 'Los Angeles, USA',         lat: 34.0522, lng: -118.2437 },
    { name: 'New York, USA',            lat: 40.7128, lng: -74.0060  },
    { name: 'Rotterdam, Netherlands',   lat: 51.9244, lng: 4.4777   },
    { name: 'Hamburg, Germany',         lat: 53.5511, lng: 9.9937   },
    { name: 'London, United Kingdom',   lat: 51.5074, lng: -0.1278  },
    { name: 'Dubai, UAE',               lat: 25.2048, lng: 55.2708  },
    { name: 'Singapore',                lat: 1.3521,  lng: 103.8198 },
    { name: 'Tokyo, Japan',             lat: 35.6762, lng: 139.6503 },
    { name: 'Lagos, Nigeria',           lat: 6.5244,  lng: 3.3792   },
    { name: 'Sydney, Australia',        lat: -33.8688, lng: 151.2093 },
    { name: 'Sao Paulo, Brazil',        lat: -23.5558, lng: -46.6396 },
    { name: 'Mumbai, India',            lat: 19.0760, lng: 72.8777  },
    { name: 'Madrid, Spain',            lat: 40.4168, lng: -3.7038  },
    { name: 'Berlin, Germany',          lat: 52.5200, lng: 13.4050  },
    { name: 'Amsterdam, Netherlands',   lat: 52.3676, lng: 4.9041 },
    { name: 'Dammam, Saudi Arabia',       lat: 26.4207, lng: 50.0888 }
  ];


  // Standard sea-freight corridor supplied for Amsterdam to King Abdulaziz Port, Dammam.
  // Coordinates are illustrative route points, not a live vessel/AIS track.
  const AMSTERDAM_DAMMAM_ROUTE = [
  {
    "name": "Port of Amsterdam",
    "country": "Netherlands",
    "lat": 52.3765,
    "lng": 4.897
  },
  {
    "name": "North Sea",
    "country": "International waters / bordering countries",
    "lat": 56.0,
    "lng": 3.0
  },
  {
    "name": "English Channel",
    "country": "UK / France",
    "lat": 50.2,
    "lng": -1.2
  },
  {
    "name": "Strait of Gibraltar",
    "country": "Spain / Morocco",
    "lat": 35.95,
    "lng": -5.6
  },
  {
    "name": "Mediterranean Sea",
    "country": "International waters / bordering countries",
    "lat": 35.0,
    "lng": 18.0
  },
  {
    "name": "Port Said",
    "country": "Egypt",
    "lat": 31.2653,
    "lng": 32.3019
  },
  {
    "name": "Suez Canal",
    "country": "Egypt",
    "lat": 30.5,
    "lng": 32.3
  },
  {
    "name": "Gulf of Suez",
    "country": "Egypt",
    "lat": 28.5,
    "lng": 33.0
  },
  {
    "name": "Red Sea",
    "country": "Between Africa and Arabian Peninsula",
    "lat": 22.0,
    "lng": 38.0
  },
  {
    "name": "Bab el-Mandeb Strait",
    "country": "Yemen / Djibouti / Eritrea region",
    "lat": 12.6,
    "lng": 43.3
  },
  {
    "name": "Gulf of Aden",
    "country": "Yemen / Somalia region",
    "lat": 12.0,
    "lng": 48.0
  },
  {
    "name": "Arabian Sea",
    "country": "Indian Ocean region",
    "lat": 15.0,
    "lng": 60.0
  },
  {
    "name": "Gulf of Oman",
    "country": "Oman / Iran region",
    "lat": 24.0,
    "lng": 58.0
  },
  {
    "name": "Strait of Hormuz",
    "country": "Oman / Iran",
    "lat": 26.5,
    "lng": 56.5
  },
  {
    "name": "Persian Gulf (Arabian Gulf)",
    "country": "Regional waters",
    "lat": 27.5,
    "lng": 51.5
  },
  {
    "name": "King Abdulaziz Port, Dammam",
    "country": "Saudi Arabia",
    "lat": 26.48,
    "lng": 50.1
  }
];

  function addCalendarDays(timestamp, days) {
    const date = new Date(timestamp);
    date.setDate(date.getDate() + days);
    return date.getTime();
  }

  function estimatedArrivalFromDeparture(timestamp) {
    return addCalendarDays(timestamp, 30);
  }

  function isAmsterdamDammam(shipment) {
    return !!shipment &&
      /amsterdam/i.test(shipment.originCity || '') &&
      /dammam/i.test(shipment.destinationCity || '') &&
      /netherlands/i.test(shipment.senderCountry || '') &&
      /saudi arabia/i.test(shipment.destinationCountry || '');
  }

  function migrateAmsterdamDammam(shipments) {
    let changed = false;
    const s = shipments.find(function (item) { return item.trackingNumber === 'AGL04220260001'; });
    if (s && /amsterdam/i.test(s.originCity || '') && /saudi arabia/i.test(s.destinationCountry || '') &&
        (!/dammam/i.test(s.destinationCity || '') || !s.route || s.route.length !== AMSTERDAM_DAMMAM_ROUTE.length)) {
      s.originCity = 'Amsterdam';
      s.senderCountry = 'Netherlands';
      s.destinationCity = 'Dammam';
      s.destinationCountry = 'Saudi Arabia';
      s.origin = { name: 'Port of Amsterdam, Netherlands', lat: AMSTERDAM_DAMMAM_ROUTE[0].lat, lng: AMSTERDAM_DAMMAM_ROUTE[0].lng };
      s.destination = { name: 'King Abdulaziz Port, Dammam, Saudi Arabia', lat: AMSTERDAM_DAMMAM_ROUTE[15].lat, lng: AMSTERDAM_DAMMAM_ROUTE[15].lng };
      s.route = AMSTERDAM_DAMMAM_ROUTE.map(function (point) { return Object.assign({}, point); });
      s.routeIndex = Math.min(5, s.route.length - 1);
      const wp = s.route[s.routeIndex];
      s.currentLocation = { name: wp.name, lat: wp.lat, lng: wp.lng, updatedAt: Date.now() };
      s.estimatedDelivery = estimatedArrivalFromDeparture(s.dateShipped || Date.now());
      s.status = 'In International Transit';
      s.simulated = true;
      changed = true;
    }
    if (changed) saveShipments(shipments);
    return shipments;
  }

  /* ------------------------------ storage ------------------------------ */

  function loadShipments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return migrateAmsterdamDammam(arr);
      }
    } catch (e) { /* fall through and reseed */ }
    const seed = defaultShipments();
    saveShipments(seed);
    return seed;
  }

  function saveShipments(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function getShipment(tn) {
    tn = (tn || '').trim().toUpperCase();
    return loadShipments().find(function (s) { return s.trackingNumber === tn; }) || null;
  }

  function upsertShipment(shipment) {
    const list = loadShipments();
    const i = list.findIndex(function (s) { return s.trackingNumber === shipment.trackingNumber; });
    if (i >= 0) list[i] = shipment; else list.push(shipment);
    saveShipments(list);
  }

  function removeShipment(tn) {
    saveShipments(loadShipments().filter(function (s) { return s.trackingNumber !== tn; }));
  }

  function resetDemoData() {
    localStorage.removeItem(STORAGE_KEY);
    return loadShipments();
  }

  /* ------------------------------ seed data ----------------------------- */

  function defaultShipments() {
    const now = Date.now();
    const day = 86400000;
    const hr = 3600000;

    return [
      {
        trackingNumber: 'AGL04220260001',
        trackingState: 'ACTIVE',
        status: 'In International Transit',
        transportMethod: 'Sea',
        description: 'Sea freight shipment from Amsterdam to King Abdulaziz Port, Dammam (demo tracking record)',
        senderCountry: 'Netherlands',
        destinationCountry: 'Saudi Arabia',
        originCity: 'Amsterdam',
        destinationCity: 'Dammam',
        origin: { name: 'Port of Amsterdam, Netherlands', lat: 52.3765, lng: 4.8970 },
        destination: { name: 'King Abdulaziz Port, Dammam, Saudi Arabia', lat: 26.4800, lng: 50.1000 },
        route: AMSTERDAM_DAMMAM_ROUTE.map(function (point) { return Object.assign({}, point); }),
        routeIndex: 5,
        currentLocation: { name: 'Port Said', lat: 31.2653, lng: 32.3019, updatedAt: now - 3 * hr },
        dateShipped: now - 5 * day,
        estimatedDelivery: estimatedArrivalFromDeparture(now - 5 * day),
        pauseInfo: null,
        simulated: true,
        timeline: [
          { stage: 'Shipment Registered', dateTime: now - 6 * day, location: 'Amsterdam, Netherlands', note: 'Demo shipment record created', status: 'completed' },
          { stage: 'Package Received', dateTime: now - 5 * day - 8 * hr, location: 'Port of Amsterdam', note: 'Cargo received at origin port', status: 'completed' },
          { stage: 'Departed Origin Country', dateTime: now - 5 * day, location: 'Port of Amsterdam', note: 'Departure date used to calculate the approximate 30-day delivery estimate', status: 'completed' },
          { stage: 'In International Transit', dateTime: now - 3 * hr, location: 'Port Said, Egypt', note: 'Illustrative milestone. Route position is simulated, not live vessel tracking.', status: 'current' }
        ]
      },
      {
        trackingNumber: 'AGL11502938475',
        trackingState: 'ACTIVE',
        status: 'In International Transit',
        transportMethod: 'Air',
        description: 'Commercial electronics — 42 cartons of consumer devices (simulated demo cargo)',
        senderCountry: 'China',
        destinationCountry: 'United States',
        originCity: 'Shanghai',
        destinationCity: 'Los Angeles',
        origin:      { name: 'Shanghai, China', lat: 31.2304, lng: 121.4737 },
        destination: { name: 'Los Angeles, USA', lat: 34.0522, lng: -118.2437 },
        route: [
          { name: 'Shanghai, China',             lat: 31.2304, lng: 121.4737 },
          { name: 'North Pacific (simulated)',   lat: 48.5000, lng: 178.0000 },
          { name: 'Central Pacific (simulated)', lat: 42.0000, lng: -152.0000 },
          { name: 'Los Angeles, USA',            lat: 34.0522, lng: -118.2437 }
        ],
        routeIndex: 1,
        currentLocation: { name: 'North Pacific (simulated)', lat: 48.5000, lng: 178.0000, updatedAt: now - 2 * hr },
        dateShipped: now - 3 * day,
        estimatedDelivery: now + 2 * day,
        pauseInfo: null,
        simulated: true,
        timeline: [
          { stage: 'Shipment Registered',          dateTime: now - 4 * day, location: 'Shanghai, China',                 note: 'Waybill created by sender',            status: 'completed' },
          { stage: 'Package Received',             dateTime: now - 3 * day - 12 * hr, location: 'Shanghai, China',       note: 'Collected from sender facility',       status: 'completed' },
          { stage: 'Processing at Origin Country', dateTime: now - 3 * day, location: 'Shanghai Pudong Cargo Hub',       note: 'Export security screening completed',  status: 'completed' },
          { stage: 'Departed Origin Country',      dateTime: now - 2 * day - 6 * hr, location: 'Shanghai Pudong Intl Airport', note: 'Flight departed origin',          status: 'completed' },
          { stage: 'In International Transit',     dateTime: now - 2 * hr, location: 'North Pacific (simulated position)', note: 'Airborne — position simulated, not live GPS', status: 'current' }
        ]
      },
      {
        trackingNumber: 'AGL77192833456',
        trackingState: 'ACTIVE',
        status: 'In International Transit',
        transportMethod: 'Sea',
        description: 'Industrial machinery parts — 2 x 40ft containers (simulated demo cargo)',
        senderCountry: 'Netherlands',
        destinationCountry: 'United States',
        originCity: 'Rotterdam',
        destinationCity: 'New York',
        origin:      { name: 'Rotterdam, Netherlands', lat: 51.9244, lng: 4.4777 },
        destination: { name: 'New York, USA',          lat: 40.7128, lng: -74.0060 },
        route: [
          { name: 'Rotterdam, Netherlands',    lat: 51.9244, lng: 4.4777 },
          { name: 'English Channel (simulated)', lat: 49.9000, lng: -2.5000 },
          { name: 'Mid-Atlantic (simulated)',  lat: 50.5000, lng: -30.0000 },
          { name: 'New York, USA',             lat: 40.7128, lng: -74.0060 }
        ],
        routeIndex: 2,
        currentLocation: { name: 'Mid-Atlantic (simulated)', lat: 50.5000, lng: -30.0000, updatedAt: now - 5 * hr },
        dateShipped: now - 9 * day,
        estimatedDelivery: now + 6 * day,
        pauseInfo: null,
        simulated: true,
        timeline: [
          { stage: 'Shipment Registered',          dateTime: now - 12 * day, location: 'Rotterdam, Netherlands',  note: 'Booking confirmed',                 status: 'completed' },
          { stage: 'Package Received',             dateTime: now - 11 * day, location: 'Rotterdam, Netherlands',  note: 'Containers gated in at terminal',   status: 'completed' },
          { stage: 'Processing at Origin Country', dateTime: now - 10 * day, location: 'Port of Rotterdam',       note: 'Loaded on vessel',                  status: 'completed' },
          { stage: 'Departed Origin Country',      dateTime: now - 9 * day,  location: 'Port of Rotterdam',       note: 'Vessel departed',                   status: 'completed' },
          { stage: 'In International Transit',     dateTime: now - 5 * hr,   location: 'Mid-Atlantic (simulated position)', note: 'Vessel at sea — position simulated', status: 'current' }
        ]
      },
      {
        trackingNumber: 'AGL99812047563',
        trackingState: 'DELIVERED',
        status: 'Delivered',
        transportMethod: 'Road',
        description: 'Automotive spare parts — 18 pallets (simulated demo cargo)',
        senderCountry: 'Germany',
        destinationCountry: 'Spain',
        originCity: 'Berlin',
        destinationCity: 'Madrid',
        origin:      { name: 'Berlin, Germany', lat: 52.5200, lng: 13.4050 },
        destination: { name: 'Madrid, Spain',   lat: 40.4168, lng: -3.7038 },
        route: [
          { name: 'Berlin, Germany',  lat: 52.5200, lng: 13.4050 },
          { name: 'Frankfurt, Germany', lat: 50.1109, lng: 8.6821 },
          { name: 'Lyon, France',     lat: 45.7640, lng: 4.8357 },
          { name: 'Madrid, Spain',    lat: 40.4168, lng: -3.7038 }
        ],
        routeIndex: 3,
        currentLocation: { name: 'Madrid, Spain', lat: 40.4168, lng: -3.7038, updatedAt: now - 1 * day },
        dateShipped: now - 6 * day,
        estimatedDelivery: now - 1 * day,
        pauseInfo: null,
        simulated: true,
        timeline: [
          { stage: 'Shipment Registered',          dateTime: now - 7 * day, location: 'Berlin, Germany',  note: 'Waybill created by sender',        status: 'completed' },
          { stage: 'Package Received',             dateTime: now - 6 * day - 6 * hr, location: 'Berlin, Germany', note: 'Collected by line-haul driver', status: 'completed' },
          { stage: 'Processing at Origin Country', dateTime: now - 6 * day, location: 'Berlin Hub',       note: 'Sorted and loaded',                status: 'completed' },
          { stage: 'Departed Origin Country',      dateTime: now - 6 * day + 2 * hr, location: 'Berlin, Germany', note: 'Truck departed',           status: 'completed' },
          { stage: 'In International Transit',     dateTime: now - 5 * day, location: 'Lyon, France',     note: 'Crossed German-French border',     status: 'completed' },
          { stage: 'Arrived at Destination Country', dateTime: now - 2 * day, location: 'Madrid, Spain',  note: 'Entered Spain',                    status: 'completed' },
          { stage: 'Customs Clearance',            dateTime: now - 2 * day + 4 * hr, location: 'Madrid, Spain', note: 'EU intra-community — cleared', status: 'completed' },
          { stage: 'Out for Delivery',             dateTime: now - 1 * day - 3 * hr, location: 'Madrid, Spain', note: 'With local courier',         status: 'completed' },
          { stage: 'Successfully Delivered',       dateTime: now - 1 * day, location: 'Madrid, Spain',    note: 'Signed for by receiver',           status: 'completed' }
        ]
      }
    ];
  }

  /* ------------------------------ helpers ------------------------------- */

  function generateTrackingNumber() {
    const time = String(Date.now()).slice(-7);
    const rand = String(Math.floor(100 + Math.random() * 900));
    return 'AGL' + time + rand; // e.g. AGL04220260001 (13 chars)
  }

  function formatDate(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function timeAgo(ts) {
    if (!ts) return '—';
    const diff = Date.now() - ts;
    const abs = Math.abs(diff);
    const min = Math.floor(abs / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return min + ' min ago';
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + ' hr ago';
    const d = Math.floor(hr / 24);
    if (d === 1) return 'yesterday';
    return d + ' days ago';
  }

  /* Convert a timestamp to a value for <input type="datetime-local"> */
  function toLocalInput(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
           'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* Convert a timestamp to a value for <input type="date"> */
  function toDateInput(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function dateInputToTs(value, endOfDay) {
    if (!value) return null;
    const d = new Date(value + (endOfDay ? 'T23:59:59' : 'T12:00:00'));
    return isNaN(d.getTime()) ? null : d.getTime();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function statusForProgress(s) {
    if (s.trackingState === 'DELIVERED') return 'Delivered';
    if (!s.route || s.route.length < 2) return s.status || 'Processing at Origin Country';
    if (s.routeIndex <= 0) return 'Processing at Origin Country';
    if (s.routeIndex >= s.route.length - 1) return 'Arrived at Destination Country';
    return 'In International Transit';
  }

  function routeProgress(s) {
    if (!s.route || s.route.length < 2) return 0;
    return Math.round((s.routeIndex / (s.route.length - 1)) * 100);
  }

  function resumeDateLabel(pauseInfo) {
    if (!pauseInfo) return '';
    if (!pauseInfo.resumeDate) return 'Indefinite — no resume date set';
    return 'Expected to resume: ' + formatDate(pauseInfo.resumeDate);
  }

  /* --------------------------- simulation tick -------------------------- */
  /* Advances ACTIVE shipments one waypoint along their simulated route.
     Does nothing for PAUSED or DELIVERED shipments — positions are frozen. */

  function tick() {
    const list = loadShipments();
    const now = Date.now();
    let changed = false;
    list.forEach(function (s) {
      if (s.trackingState !== 'ACTIVE') return;          // paused / delivered: freeze
      if (!s.route || s.route.length < 2) return;
      if (s.routeIndex >= s.route.length - 1) return;    // already at destination
      s.routeIndex += 1;
      const wp = s.route[s.routeIndex];
      s.currentLocation = { name: wp.name, lat: wp.lat, lng: wp.lng, updatedAt: now };
      s.status = statusForProgress(s);
      changed = true;
    });
    if (changed) saveShipments(list);
    return changed;
  }

  /* ------------------------- scroll reveal ------------------------------ */

  document.addEventListener('DOMContentLoaded', function () {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('visible'); });
    } else {
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('visible'); io.unobserve(en.target); }
        });
      }, { threshold: 0.12 });
      els.forEach(function (el) { io.observe(el); });
    }
    document.querySelectorAll('.js-year').forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
  });

  /* ------------------------------ exports ------------------------------- */

  window.EZT = {
    STORAGE_KEY: STORAGE_KEY,
    TICK_MS: TICK_MS,
    STAGES: STAGES,
    STATE_META: STATE_META,
    CITY_PRESETS: CITY_PRESETS,
    AMSTERDAM_DAMMAM_ROUTE: AMSTERDAM_DAMMAM_ROUTE,
    isAmsterdamDammam: isAmsterdamDammam,
    estimatedArrivalFromDeparture: estimatedArrivalFromDeparture,
    loadShipments: loadShipments,
    saveShipments: saveShipments,
    getShipment: getShipment,
    upsertShipment: upsertShipment,
    removeShipment: removeShipment,
    resetDemoData: resetDemoData,
    generateTrackingNumber: generateTrackingNumber,
    formatDate: formatDate,
    formatDateTime: formatDateTime,
    timeAgo: timeAgo,
    toLocalInput: toLocalInput,
    toDateInput: toDateInput,
    dateInputToTs: dateInputToTs,
    escapeHtml: escapeHtml,
    statusForProgress: statusForProgress,
    routeProgress: routeProgress,
    resumeDateLabel: resumeDateLabel,
    tick: tick
  };
})();
