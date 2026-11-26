(function () {
  'use strict';

  const E = window.EZT;
  const els = {
    form: document.getElementById('trackForm'),
    input: document.getElementById('trackInput'),
    error: document.getElementById('trackError'),
    errorText: document.getElementById('trackErrorText'),
    empty: document.getElementById('trackEmpty'),
    result: document.getElementById('trackResult')
  };

  let map = null;
  let layers = { current: null, origin: null, dest: null, routeFull: null, routeDone: null };
  let currentTn = null;

  /* ------------------------------- map --------------------------------- */

  function ensureMap() {
    if (map) return;
    map = L.map('shipmentMap', { scrollWheelZoom: true, worldCopyJump: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    window.addEventListener('resize', function () { map.invalidateSize(); });
  }

  function currentIcon() {
    return L.divIcon({
      className: 'ez-marker-wrap',
      html: '<span class="ez-marker-pulse"></span><span class="ez-marker-core"></span>' +
            '<span class="ez-marker-label" style="position:absolute; top:-26px; left:50%; transform:translateX(-50%);">Last reported</span>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });
  }

  function dotIcon(cls, label) {
    return L.divIcon({
      className: 'ez-marker-wrap',
      html: '<span class="ez-dot ' + cls + '"></span>' +
            '<span class="ez-marker-label" style="position:absolute; top:-24px; left:50%; transform:translateX(-50%);">' + E.escapeHtml(label) + '</span>',
      iconSize: [14, 14],
      iconAnchor: [7, 7]
    });
  }

  function drawMap(s) {
    ensureMap();
    Object.keys(layers).forEach(function (k) {
      if (layers[k]) { map.removeLayer(layers[k]); layers[k] = null; }
    });

    const originLatLng = [s.origin.lat, s.origin.lng];
    const destLatLng = [s.destination.lat, s.destination.lng];
    const cur = s.currentLocation || s.origin;
    const curLatLng = [cur.lat, cur.lng];

    const routeLatLngs = (s.route && s.route.length >= 2)
      ? s.route.map(function (w) { return [w.lat, w.lng]; })
      : [originLatLng, destLatLng];

    layers.routeFull = L.polyline(routeLatLngs, {
      color: '#173659', weight: 3, opacity: .45, dashArray: '6 8'
    }).addTo(map);

    const doneIdx = Math.max(0, Math.min(s.routeIndex || 0, routeLatLngs.length - 1));
    layers.routeDone = L.polyline(routeLatLngs.slice(0, doneIdx + 1), {
      color: '#c9a227', weight: 4, opacity: .95
    }).addTo(map);

    layers.origin = L.marker(originLatLng, { icon: dotIcon('ez-dot-origin', 'Origin') }).addTo(map);
    layers.dest = L.marker(destLatLng, { icon: dotIcon('ez-dot-dest', 'Destination') }).addTo(map);
    layers.current = L.marker(curLatLng, { icon: currentIcon() }).addTo(map);

    map.fitBounds(L.latLngBounds(routeLatLngs).pad(0.25));
    setTimeout(function () { map.invalidateSize(); }, 120);
  }

  /* ----------------------------- rendering ------------------------------ */

  function setText(id, txt) { document.getElementById(id).textContent = txt; }

  function bannerFor(s) {
    const b = document.getElementById('stateBanner');
    b.classList.remove('active', 'paused', 'delivered');
    const icon = document.getElementById('bannerIcon');
    const text = document.getElementById('bannerText');
    const sub = document.getElementById('bannerSub');

    if (s.trackingState === 'PAUSED') {
      b.classList.add('paused');
      icon.className = 'bi bi-pause-circle me-2';
      text.textContent = 'Tracking Temporarily Paused';
      sub.textContent = (s.pauseInfo && s.pauseInfo.reason ? s.pauseInfo.reason + ' — ' : '') + E.resumeDateLabel(s.pauseInfo);
    } else if (s.trackingState === 'DELIVERED') {
      b.classList.add('delivered');
      icon.className = 'bi bi-check2-circle me-2';
      text.textContent = 'Shipment Delivered';
      sub.textContent = 'Delivered on ' + E.formatDate(s.currentLocation && s.currentLocation.updatedAt);
    } else {
      b.classList.add('active');
      icon.className = 'bi bi-broadcast me-2';
      text.textContent = 'Tracking Active — last reported position shown';
      sub.textContent = 'Location updated ' + E.timeAgo(s.currentLocation && s.currentLocation.updatedAt);
    }
  }

  function timelineHtml(s) {
    const events = (s.timeline || []).slice().sort(function (a, b) { return b.dateTime - a.dateTime; });
    if (!events.length) return '<p class="text-muted-ez small">No timeline events yet.</p>';
    return events.map(function (ev, idx) {
      const isCurrent = s.trackingState !== 'DELIVERED' && ev.status === 'current';
      const cls = isCurrent ? 'current' : (ev.status === 'current' ? 'current' : 'done');
      const icon = isCurrent ? '<i class="bi bi-arrow-right-short"></i>' : '<i class="bi bi-check-lg"></i>';
      return '' +
        '<div class="tl-item ' + cls + '">' +
          '<span class="tl-dot">' + icon + '</span>' +
          '<div class="tl-title">' + E.escapeHtml(ev.stage) + '</div>' +
          '<div class="tl-meta">' +
            '<i class="bi bi-clock me-1"></i>' + E.formatDateTime(ev.dateTime) +
            (ev.location ? ' &nbsp;<i class="bi bi-geo-alt me-1"></i>' + E.escapeHtml(ev.location) : '') +
          '</div>' +
          (ev.note ? '<div class="tl-note">' + E.escapeHtml(ev.note) + '</div>' : '') +
        '</div>';
    }).join('');
  }


  function routeCheckpointsHtml(s) {
    if (!s.route || !s.route.length) return '';
    const current = Math.max(0, Math.min(Number(s.routeIndex) || 0, s.route.length - 1));
    return s.route.map(function (point, index) {
      const state = s.trackingState === 'DELIVERED' || index < current ? 'completed' :
        (index === current ? 'current' : 'upcoming');
      const label = state === 'completed' ? 'Passed' : (state === 'current' ? 'Current demo milestone' : 'Upcoming');
      return '<div class="route-checkpoint ' + state + '">' +
        '<span class="route-checkpoint-number">' + (index + 1) + '</span>' +
        '<div class="route-checkpoint-copy">' +
          '<div class="route-checkpoint-name">' + E.escapeHtml(point.name) + '</div>' +
          '<div class="route-checkpoint-region">' + E.escapeHtml(point.country || '') + '</div>' +
        '</div>' +
        '<span class="route-checkpoint-state">' + label + '</span>' +
      '</div>';
    }).join('');
  }

  function renderShipment(s) {
    currentTn = s.trackingNumber;
    localStorage.setItem('agl_last_search', s.trackingNumber);

    els.error.classList.add('d-none');
    els.empty.classList.add('d-none');
    els.result.classList.remove('d-none');

    setText('d-tn', s.trackingNumber);
    setText('d-status', s.status);
    setText('d-senderCountry', s.senderCountry);
    setText('d-destCountry', s.destinationCountry);
    setText('d-originCity', s.originCity);
    setText('d-destCity', s.destinationCity);
    setText('d-description', s.description || '—');
    setText('d-dateShipped', E.formatDate(s.dateShipped));
    setText('d-estimated', E.formatDate(s.estimatedDelivery));
    setText('d-currentLoc', (s.currentLocation && s.currentLocation.name) || '—');
    setText('d-updated', E.formatDateTime(s.currentLocation && s.currentLocation.updatedAt) +
      ' (' + E.timeAgo(s.currentLocation && s.currentLocation.updatedAt) + ')');
    setText('d-method', s.transportMethod);
    setText('routeFrom', s.originCity);
    setText('routeTo', s.destinationCity);

    const meta = E.STATE_META[s.trackingState] || E.STATE_META.ACTIVE;
    const badge = document.getElementById('d-stateBadge');
    badge.className = 'badge badge-state px-3 py-2 text-bg-' + meta.badge.replace(' text-dark', '');
    if (meta.badge.indexOf('text-dark') > -1) badge.classList.add('text-dark');
    badge.style.fontSize = '.8rem';
    badge.textContent = meta.label;

    bannerFor(s);

    const pct = s.trackingState === 'DELIVERED' ? 100 : E.routeProgress(s);
    document.getElementById('progressBar').style.width = pct + '%';
    document.getElementById('progressPct').textContent = pct + '% of route';

    drawMap(s);
    document.getElementById('timelineWrap').innerHTML = timelineHtml(s);
    const routeList = document.getElementById('routeCheckpoints');
    if (routeList) routeList.innerHTML = routeCheckpointsHtml(s);

    els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function showError(msg) {
    currentTn = null;
    els.result.classList.add('d-none');
    els.empty.classList.add('d-none');
    els.errorText.textContent = msg;
    els.error.classList.remove('d-none');
  }

  function search(tn) {
    tn = (tn || '').trim().toUpperCase();
    if (!tn) { els.empty.classList.remove('d-none'); els.error.classList.add('d-none'); els.result.classList.add('d-none'); return; }
    const s = E.getShipment(tn);
    if (!s) {
      showError('No shipment found for "' + tn + '". Please check the tracking number and try again.');
      return;
    }
    els.input.value = tn;
    renderShipment(s);
  }

  /* ------------------------------ events -------------------------------- */

  els.form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    search(els.input.value);
  });

  document.querySelectorAll('.demo-chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      window.location.href = 'tracking.html?tn=' + encodeURIComponent(chip.dataset.demo);
    });
  });

  /* Live refresh: re-read LocalStorage so admin-side changes (including the
     simulation tick) appear here without reloading the page. */
  setInterval(function () {
    if (!currentTn) return;
    const s = E.getShipment(currentTn);
    if (!s) return;
    // smooth marker move
    if (map && layers.current && s.currentLocation) {
      layers.current.setLatLng([s.currentLocation.lat, s.currentLocation.lng]);
    }
    bannerFor(s);
    setText('d-status', s.status);
    setText('d-currentLoc', (s.currentLocation && s.currentLocation.name) || '—');
    setText('d-updated', E.formatDateTime(s.currentLocation && s.currentLocation.updatedAt) +
      ' (' + E.timeAgo(s.currentLocation && s.currentLocation.updatedAt) + ')');
    const pct = s.trackingState === 'DELIVERED' ? 100 : E.routeProgress(s);
    document.getElementById('progressBar').style.width = pct + '%';
    document.getElementById('progressPct').textContent = pct + '% of route';
    document.getElementById('timelineWrap').innerHTML = timelineHtml(s);
    const routeList = document.getElementById('routeCheckpoints');
    if (routeList) routeList.innerHTML = routeCheckpointsHtml(s);
  }, 5000);

  /* ------------------------------- init --------------------------------- */

  E.loadShipments(); // seed on first visit
  const params = new URLSearchParams(window.location.search);
  const q = params.get('tn') || localStorage.getItem('agl_last_search') || '';
  if (q) search(q); else els.empty.classList.remove('d-none');
})();
