(function () {
  'use strict';

  const E = window.EZT;
  const $ = function (id) { return document.getElementById(id); };

  const editModal = new bootstrap.Modal($('editModal'));
  const pauseModal = new bootstrap.Modal($('pauseModal'));
  let editing = null;   // working copy while the edit modal is open
  let pauseTn = null;   // tracking number being paused


  function renderStats() {
    const list = E.loadShipments();
    $('statTotal').textContent = list.length;
    $('statActive').textContent = list.filter(function (s) { return s.trackingState === 'ACTIVE'; }).length;
    $('statPaused').textContent = list.filter(function (s) { return s.trackingState === 'PAUSED'; }).length;
    $('statDelivered').textContent = list.filter(function (s) { return s.trackingState === 'DELIVERED'; }).length;
  }

  function actionButtons(s) {
    let html = '<div class="btn-group btn-group-sm" role="group">';
    html += '<button class="btn btn-ez-outline" data-action="view" data-tn="' + s.trackingNumber + '" title="Open public tracking page"><i class="bi bi-box-arrow-up-right"></i></button>';
    html += '<button class="btn btn-ez" data-action="edit" data-tn="' + s.trackingNumber + '" title="Edit shipment"><i class="bi bi-pencil-square"></i></button>';
    if (s.trackingState === 'ACTIVE') {
      html += '<button class="btn btn-warning" data-action="pause" data-tn="' + s.trackingNumber + '" title="Pause tracking"><i class="bi bi-pause-fill"></i></button>';
    }
    if (s.trackingState === 'PAUSED') {
      html += '<button class="btn btn-success" data-action="resume" data-tn="' + s.trackingNumber + '" title="Resume tracking"><i class="bi bi-play-fill"></i></button>';
    }
    if (s.trackingState !== 'DELIVERED') {
      html += '<button class="btn btn-primary" data-action="deliver" data-tn="' + s.trackingNumber + '" title="Mark as delivered"><i class="bi bi-check2"></i></button>';
    }
    html += '<button class="btn btn-outline-danger" data-action="delete" data-tn="' + s.trackingNumber + '" title="Delete shipment"><i class="bi bi-trash"></i></button>';
    html += '</div>';
    return html;
  }

  function renderTable() {
    const list = E.loadShipments();
    const tbody = $('shipmentTbody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted-ez py-4">No shipments yet — create one above.</td></tr>';
      return;
    }
    tbody.innerHTML = list.map(function (s) {
      const meta = E.STATE_META[s.trackingState] || E.STATE_META.ACTIVE;
      const badgeCls = 'text-bg-' + meta.badge.split(' ')[0];
      const dark = meta.badge.indexOf('text-dark') > -1 ? ' text-dark' : '';
      const updated = s.currentLocation && s.currentLocation.updatedAt;
      return '' +
        '<tr>' +
        '<td class="ps-4"><span class="tn-code">' + E.escapeHtml(s.trackingNumber) + '</span></td>' +
        '<td><span class="small">' + E.escapeHtml(s.originCity) + ', ' + E.escapeHtml(s.senderCountry) +
        ' <i class="bi bi-arrow-right mx-1 text-muted"></i> ' +
        E.escapeHtml(s.destinationCity) + ', ' + E.escapeHtml(s.destinationCountry) + '</span></td>' +
        '<td><span class="badge text-bg-light border">' + E.escapeHtml(s.transportMethod) + '</span></td>' +
        '<td><span class="badge ' + badgeCls + dark + ' badge-state">' + meta.label + '</span>' +
        '<div class="small text-muted-ez mt-1">' + E.escapeHtml(s.status) + '</div></td>' +
        '<td class="small text-muted-ez text-nowrap">' + (updated ? E.timeAgo(updated) : '—') + '</td>' +
        '<td class="text-end pe-4">' + actionButtons(s) + '</td>' +
        '</tr>';
    }).join('');
  }

  function renderAll() { renderStats(); renderTable(); }

  /* ============================ create form ============================== */

  function fillPresets(selectId, nameId, latId, lngId) {
    const sel = $(selectId);
    E.CITY_PRESETS.forEach(function (c, i) {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () {
      if (sel.value === '') return;
      const c = E.CITY_PRESETS[Number(sel.value)];
      $(nameId).value = c.name;
      $(latId).value = c.lat;
      $(lngId).value = c.lng;
    });
  }

  $('btnGenTn').addEventListener('click', function () {
    $('c-tn').value = E.generateTrackingNumber();
  });

  $('createForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    const tn = $('c-tn').value.trim().toUpperCase();
    const origin = { name: $('c-originName').value || ($('c-originCity').value + ', ' + $('c-senderCountry').value), lat: parseFloat($('c-originLat').value), lng: parseFloat($('c-originLng').value) };
    const dest = { name: $('c-destName').value || ($('c-destCity').value + ', ' + $('c-destCountry').value), lat: parseFloat($('c-destLat').value), lng: parseFloat($('c-destLng').value) };
    if (isNaN(origin.lat) || isNaN(origin.lng) || isNaN(dest.lat) || isNaN(dest.lng)) {
      alert('Please provide valid latitude/longitude for origin and destination (use the quick-fill dropdowns).');
      return;
    }
    if (E.getShipment(tn)) { alert('That tracking number already exists.'); return; }

    const now = Date.now();
    const shipment = {
      trackingNumber: tn,
      trackingState: 'ACTIVE',
      status: 'Processing at Origin Country',
      transportMethod: $('c-method').value,
      description: $('c-desc').value,
      senderCountry: $('c-senderCountry').value,
      destinationCountry: $('c-destCountry').value,
      originCity: $('c-originCity').value,
      destinationCity: $('c-destCity').value,
      origin: origin,
      destination: dest,
      route: (function () {
        const candidate = {
          originCity: $('c-originCity').value,
          senderCountry: $('c-senderCountry').value,
          destinationCity: $('c-destCity').value,
          destinationCountry: $('c-destCountry').value
        };
        return E.isAmsterdamDammam(candidate)
          ? E.AMSTERDAM_DAMMAM_ROUTE.map(function (point) { return Object.assign({}, point); })
          : [{ name: origin.name, lat: origin.lat, lng: origin.lng }, { name: dest.name, lat: dest.lat, lng: dest.lng }];
      })(),
      routeIndex: 0,

      currentLocation: {
        name: origin.name,
        lat: origin.lat,
        lng: origin.lng,
        updatedAt: now
      },
      // routeIndex: 13,
      // currentLocation: {
      //   name: 'Strait of Hormuz',
      //   lat: 26.5,
      //   lng: 56.5,
      //   updatedAt: Date.now()
      // },
      dateShipped: E.dateInputToTs($('c-dateShipped').value) || now,
      estimatedDelivery: E.dateInputToTs($('c-estimated').value, true) ||
        (E.isAmsterdamDammam({
          originCity: $('c-originCity').value, senderCountry: $('c-senderCountry').value,
          destinationCity: $('c-destCity').value, destinationCountry: $('c-destCountry').value
        }) ? E.estimatedArrivalFromDeparture(E.dateInputToTs($('c-dateShipped').value) || now) : (now + 7 * 86400000)),
      pauseInfo: null,
      simulated: true,
      timeline: [
        { stage: 'Shipment Registered', dateTime: now, location: origin.name, note: 'Waybill created by administrator', status: 'completed' },
        { stage: 'Package Received', dateTime: now, location: origin.name, note: 'Shipment received at origin facility', status: 'current' }
      ]
    };
    E.upsertShipment(shipment);

    const msg = $('createMsg');
    msg.classList.remove('d-none');
    msg.style.color = '#1c6b3a';
    msg.innerHTML = 'Created &nbsp;<span class="tn-code">' + tn + '</span> — <a href="tracking.html?tn=' + tn + '" target="_blank">view on tracking page</a>';
    $('createForm').reset();
    $('c-tn').value = E.generateTrackingNumber();
    $('c-dateShipped').value = E.toDateInput(Date.now());
    renderAll();
  });

  /* ============================ table actions ============================ */

  $('shipmentTbody').addEventListener('click', function (ev) {
    const btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    const tn = btn.dataset.tn;
    const action = btn.dataset.action;
    const s = E.getShipment(tn);
    if (!s) return;

    if (action === 'view') {
      window.open('tracking.html?tn=' + encodeURIComponent(tn), '_blank');
    } else if (action === 'edit') {
      openEdit(tn);
    } else if (action === 'pause') {
      pauseTn = tn;
      $('pauseReason').value = '';
      document.querySelector('input[name="pauseDur"][value="1w"]').checked = true;
      $('pauseCustomWrap').classList.add('d-none');
      pauseModal.show();
    } else if (action === 'resume') {
      resumeShipment(s);
    } else if (action === 'deliver') {
      deliverShipment(s);
    } else if (action === 'delete') {
      if (confirm('Delete shipment ' + tn + '? This cannot be undone.')) {
        E.removeShipment(tn);
        renderAll();
      }
    }
  });

  /* ============================ pause / resume =========================== */

  document.querySelectorAll('input[name="pauseDur"]').forEach(function (r) {
    r.addEventListener('change', function () {
      $('pauseCustomWrap').classList.toggle('d-none', r.value !== 'custom' || !r.checked);
    });
  });

  $('btnConfirmPause').addEventListener('click', function () {
    const s = E.getShipment(pauseTn);
    if (!s) { pauseModal.hide(); return; }
    const now = Date.now();
    const dur = document.querySelector('input[name="pauseDur"]:checked').value;
    const day = 86400000;
    let resumeDate = null;
    if (dur === '1w') resumeDate = now + 7 * day;
    else if (dur === '1m') resumeDate = now + 30 * day;
    else if (dur === '2m') resumeDate = now + 61 * day;
    else if (dur === '3m') resumeDate = now + 92 * day;
    else if (dur === 'custom') resumeDate = E.dateInputToTs($('pauseCustomDate').value, true);
    // 'indefinite' -> null

    s.trackingState = 'PAUSED';                    // freeze simulation + marker
    s.pauseInfo = { pausedAt: now, resumeDate: resumeDate, reason: $('pauseReason').value.trim() };
    E.upsertShipment(s);
    pauseModal.hide();
    renderAll();
  });

  function resumeShipment(s) {
    s.trackingState = 'ACTIVE';
    s.pauseInfo = null;
    s.status = E.statusForProgress(s);
    E.upsertShipment(s);
    renderAll();
  }

  function deliverShipment(s) {
    if (!confirm('Mark ' + s.trackingNumber + ' as DELIVERED? The destination will be recorded as the final location.')) return;
    const now = Date.now();
    s.trackingState = 'DELIVERED';
    s.status = 'Delivered';
    s.routeIndex = (s.route && s.route.length >= 2) ? s.route.length - 1 : 0;
    s.currentLocation = { name: s.destination.name, lat: s.destination.lat, lng: s.destination.lng, updatedAt: now };
    (s.timeline || []).forEach(function (ev) { if (ev.status === 'current') ev.status = 'completed'; });
    s.timeline.push({ stage: 'Successfully Delivered', dateTime: now, location: s.destination.name, note: 'Signed for by receiver', status: 'completed' });
    E.upsertShipment(s);
    renderAll();
  }

  /* ============================== edit modal ============================= */

  function openEdit(tn) {
    const s = E.getShipment(tn);
    if (!s) return;
    editing = JSON.parse(JSON.stringify(s)); // working copy

    $('e-tnTitle').textContent = s.trackingNumber;
    $('e-tn').value = s.trackingNumber;
    $('e-method').value = s.transportMethod;
    $('e-statusText').value = s.status;
    $('e-desc').value = s.description || '';
    $('e-senderCountry').value = s.senderCountry;
    $('e-originCity').value = s.originCity;
    $('e-destCountry').value = s.destinationCountry;
    $('e-destCity').value = s.destinationCity;
    $('e-dateShipped').value = E.toDateInput(s.dateShipped);
    $('e-estimated').value = E.toDateInput(s.estimatedDelivery);
    $('e-originName').value = s.origin.name;
    $('e-originLat').value = s.origin.lat;
    $('e-originLng').value = s.origin.lng;
    $('e-destName').value = s.destination.name;
    $('e-destLat').value = s.destination.lat;
    $('e-destLng').value = s.destination.lng;
    $('e-curName').value = s.currentLocation ? s.currentLocation.name : '';
    $('e-curLat').value = s.currentLocation ? s.currentLocation.lat : '';
    $('e-curLng').value = s.currentLocation ? s.currentLocation.lng : '';
    $('e-evDateTime').value = E.toLocalInput(Date.now());
    $('e-evLocation').value = '';
    $('e-evNote').value = '';

    renderTimelineEditor();
    renderRouteEditor();
    editModal.show();
  }

  function renderTimelineEditor() {
    const events = (editing.timeline || []).slice().sort(function (a, b) { return b.dateTime - a.dateTime; });
    $('e-timelineList').innerHTML = events.map(function (ev) {
      const isCurrent = ev.status === 'current';
      return '' +
        '<div class="d-flex justify-content-between align-items-start gap-2 p-2 rounded-3 border" style="border-color: var(--ez-border) !important;">' +
        '<div class="small">' +
        '<div class="fw-semibold" style="color: var(--ez-navy);">' + E.escapeHtml(ev.stage) +
        (isCurrent ? ' <span class="badge text-bg-warning badge-state text-dark ms-1">Current</span>' : '') + '</div>' +
        '<div class="text-muted-ez">' + E.formatDateTime(ev.dateTime) + (ev.location ? ' · ' + E.escapeHtml(ev.location) : '') + '</div>' +
        (ev.note ? '<div class="text-muted-ez fst-italic">' + E.escapeHtml(ev.note) + '</div>' : '') +
        '</div>' +
        '<div class="btn-group btn-group-sm flex-shrink-0">' +
        '<button class="btn btn-ez-outline" data-ev-current="' + E.escapeHtml(ev.stage) + '|' + ev.dateTime + '" title="Mark as current milestone"><i class="bi bi-geo-alt"></i></button>' +
        '<button class="btn btn-outline-danger" data-ev-del="' + E.escapeHtml(ev.stage) + '|' + ev.dateTime + '" title="Delete event"><i class="bi bi-x-lg"></i></button>' +
        '</div>' +
        '</div>';
    }).join('') || '<p class="text-muted-ez small">No events yet.</p>';
  }

  function findEvent(key) {
    const parts = key.split('|');
    const stage = parts.slice(0, -1).join('|');
    const dt = Number(parts[parts.length - 1]);
    return (editing.timeline || []).find(function (ev) { return ev.stage === stage && ev.dateTime === dt; });
  }

  $('e-timelineList').addEventListener('click', function (ev) {
    const curBtn = ev.target.closest('button[data-ev-current]');
    const delBtn = ev.target.closest('button[data-ev-del]');
    if (curBtn) {
      const t = findEvent(curBtn.dataset.evCurrent);
      if (t) {
        editing.timeline.forEach(function (x) { x.status = 'completed'; });
        t.status = 'current';
        renderTimelineEditor();
      }
    } else if (delBtn) {
      const t = findEvent(delBtn.dataset.evDel);
      if (t) {
        editing.timeline = editing.timeline.filter(function (x) { return x !== t; });
        renderTimelineEditor();
      }
    }
  });

  $('btnAddEvent').addEventListener('click', function () {
    const dt = new Date($('e-evDateTime').value).getTime();
    if (!dt) { alert('Please choose a date and time for the event.'); return; }
    editing.timeline = editing.timeline || [];
    editing.timeline.push({
      stage: $('e-evStage').value,
      dateTime: dt,
      location: $('e-evLocation').value.trim(),
      note: $('e-evNote').value.trim(),
      status: 'completed'
    });
    $('e-evLocation').value = '';
    $('e-evNote').value = '';
    renderTimelineEditor();
  });


  function renderRouteEditor() {
    const wps = editing.route || [];

    $('e-routeList').innerHTML = wps.map(function (w, i) {
      const label = i === 0
        ? 'Origin'
        : (i === wps.length - 1 ? 'Destination' : 'Waypoint ' + i);

      const isCurrent = i === Number(editing.routeIndex || 0);

      return '' +
        '<div class="d-flex justify-content-between align-items-center gap-2 p-2 rounded-3 border mb-2" ' +
        'style="border-color:' + (isCurrent ? '#0d6efd' : 'var(--ez-border)') + ' !important;' +
        (isCurrent ? 'background:rgba(13,110,253,.06);' : '') + '">' +

        '<div class="small flex-grow-1">' +
        '<span class="badge text-bg-light border me-2">' + label + '</span>' +
        '<span class="fw-semibold" style="color:var(--ez-navy);">' +
        E.escapeHtml(w.name) +
        '</span>' +
        '<div class="text-muted-ez mt-1">' +
        E.escapeHtml(w.country || '') +
        ' · ' + Number(w.lat).toFixed(4) +
        ', ' + Number(w.lng).toFixed(4) +
        '</div>' +
        (isCurrent
          ? '<span class="badge text-bg-primary mt-1">Current checkpoint</span>'
          : '') +
        '</div>' +

        '<div class="btn-group btn-group-sm flex-shrink-0">' +
        '<button class="btn btn-ez-outline" data-wp-current="' + i + '" ' +
        (isCurrent ? 'disabled' : '') +
        ' title="Set as current location">' +
        '<i class="bi bi-geo-alt"></i>' +
        '</button>' +

        '<button class="btn btn-outline-primary" data-wp-edit="' + i + '" ' +
        'title="Edit checkpoint">' +
        '<i class="bi bi-pencil"></i>' +
        '</button>' +

        '<button class="btn btn-outline-danger" data-wp-del="' + i + '" ' +
        (wps.length <= 2 ? 'disabled' : '') +
        ' title="Delete waypoint">' +
        '<i class="bi bi-x-lg"></i>' +
        '</button>' +
        '</div>' +

        '</div>';
    }).join('') || '<p class="text-muted-ez small">No route checkpoints.</p>';

    $('e-routeList').dataset.activeIdx = editing.routeIndex;
  }


  function setRouteCheckpoint(index) {
    if (!editing || !Array.isArray(editing.route)) return;

    if (index < 0 || index >= editing.route.length) return;

    const point = editing.route[index];
    const now = Date.now();

    editing.routeIndex = index;

    editing.currentLocation = {
      name: point.name,
      lat: Number(point.lat),
      lng: Number(point.lng),
      updatedAt: now
    };

    // Keep the editable current-location fields synchronized.
    $('e-curName').value = point.name;
    $('e-curLat').value = point.lat;
    $('e-curLng').value = point.lng;

    editing.status = E.statusForProgress(editing);

    $('e-statusText').value = editing.status;

    renderRouteEditor();
  }

  // .....Add the editing functionality for the route list buttons
  $('e-routeList').addEventListener('click', function (ev) {

    const currentBtn = ev.target.closest('button[data-wp-current]');
    const deleteBtn = ev.target.closest('button[data-wp-del]');
    const editBtn = ev.target.closest('button[data-wp-edit]');

    if (editBtn) {
      const index = Number(editBtn.dataset.wpEdit);
      const point = editing.route[index];

      if (!point) return;

      const name = prompt('Enter checkpoint name:', point.name);
      if (name === null || !name.trim()) return;

      const country = prompt('Enter country:', point.country || '');
      if (country === null) return;

      const code = prompt('Enter port code:', point.code || '');
      if (code === null) return;

      const lat = parseFloat(prompt('Enter latitude:', point.lat));
      const lng = parseFloat(prompt('Enter longitude:', point.lng));

      if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
        lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        alert('Please enter valid latitude and longitude coordinates.');
        return;
      }

      point.name = name.trim();
      point.country = country.trim();
      point.code = code.trim();
      point.lat = lat;
      point.lng = lng;

      if (index === 0) {
        editing.origin = {
          name: point.name,
          lat: lat,
          lng: lng
        };

        $('e-originName').value = point.name;
        $('e-originLat').value = lat;
        $('e-originLng').value = lng;
      }

      if (index === editing.route.length - 1) {
        editing.destination = {
          name: point.name,
          lat: lat,
          lng: lng
        };

        $('e-destName').value = point.name;
        $('e-destLat').value = lat;
        $('e-destLng').value = lng;
      }

      if (index === Number(editing.routeIndex || 0)) {
        setRouteCheckpoint(index);
      } else {
        renderRouteEditor();
      }

      return;
    }

    if (currentBtn) {
      const index = Number(currentBtn.dataset.wpCurrent);
      setRouteCheckpoint(index);
      return;
    }

    if (deleteBtn) {
      const index = Number(deleteBtn.dataset.wpDel);

      if (!editing.route || editing.route.length <= 2) return;
      if (!Number.isInteger(index)) return;

      const oldCurrentIndex = Number(editing.routeIndex || 0);

      editing.route.splice(index, 1);

      let newCurrentIndex = oldCurrentIndex;

      if (index < oldCurrentIndex) {
        newCurrentIndex--;
      } else if (index === oldCurrentIndex) {
        newCurrentIndex = Math.min(index, editing.route.length - 1);
      }

      newCurrentIndex = Math.max(
        0,
        Math.min(newCurrentIndex, editing.route.length - 1)
      );

      setRouteCheckpoint(newCurrentIndex);
    }
  });

const addWaypointButton = $('btnAddWaypoint');

if (addWaypointButton) {
    addWaypointButton.addEventListener('click', function () {

        if (!editing) {
            alert('Please select a shipment first.');
            return;
        }

        const name = $('e-wpName').value.trim();
        const country = $('e-wpCountry').value.trim();
        const code = $('e-wpCode').value.trim().toUpperCase();
        const lat = parseFloat($('e-wpLat').value);
        const lng = parseFloat($('e-wpLng').value);

        if (!name || !country || !code) {
            alert('Enter the port name, country and port code.');
            return;
        }

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            lat < -90 || lat > 90 ||
            lng < -180 || lng > 180
        ) {
            alert('Enter valid latitude and longitude coordinates.');
            return;
        }

        editing.route = editing.route || [];

        editing.route.splice(
            Math.max(editing.route.length - 1, 0),
            0,
            { name, country, code, lat, lng }
        );

        $('e-wpName').value = '';
        $('e-wpCountry').value = '';
        $('e-wpCode').value = '';
        $('e-wpLat').value = '';
        $('e-wpLng').value = '';

        renderRouteEditor();
    });
}

// $('btnAddWaypoint').addEventListener('click', function () {

//     const name = $('e-wpName').value.trim();
//     const country = $('e-wpCountry').value.trim();
//     const code = $('e-wpCode').value.trim().toUpperCase();
//     const lat = parseFloat($('e-wpLat').value);
//     const lng = parseFloat($('e-wpLng').value);

//     if (!name || !country || !code) {
//         alert('Enter the port name, country and port code.');
//         return;
//     }

//     if (
//         !Number.isFinite(lat) ||
//         !Number.isFinite(lng) ||
//         lat < -90 || lat > 90 ||
//         lng < -180 || lng > 180
//     ) {
//         alert('Enter valid latitude and longitude coordinates.');
//         return;
//     }

//     editing.route = editing.route || [];

//     editing.route.splice(
//         editing.route.length - 1,
//         0,
//         {
//             name: name,
//             country: country,
//             code: code,
//             lat: lat,
//             lng: lng
//         }
//     );

//     $('e-wpName').value = '';
//     $('e-wpCountry').value = '';
//     $('e-wpCode').value = '';
//     $('e-wpLat').value = '';
//     $('e-wpLng').value = '';

//     renderRouteEditor();

// });


  // $('btnAddWaypoint').addEventListener('click', function () {
  //   const name = $('e-wpName').value.trim();
  //   const lat = parseFloat($('e-wpLat').value);
  //   const lng = parseFloat($('e-wpLng').value);
  //   if (!name || isNaN(lat) || isNaN(lng)) { alert('Enter a waypoint name and valid coordinates.'); return; }
  //   editing.route = editing.route || [];
  //   editing.route.splice(editing.route.length - 1, 0, { name: name, lat: lat, lng: lng }); 
  //   $('e-wpName').value = ''; $('e-wpLat').value = ''; $('e-wpLng').value = '';
  //   renderRouteEditor();
  // });

  const resetRouteButton = $('btnResetRoute');

if (resetRouteButton) {
    resetRouteButton.addEventListener('click', function () {

        if (!editing || !editing.route || editing.route.length < 2) return;

        setRouteCheckpoint(0);

        alert('Simulation reset to the origin. Save changes to apply.');
    });
}

  // $('btnResetRoute').addEventListener('click', function () {

  //   if (!editing.route || editing.route.length < 2) return;

  //   setRouteCheckpoint(0);

  //   alert('Simulation reset to the origin. Save changes to apply.');

  // });


  $('btnSaveEdit').addEventListener('click', function () {
    if (!editing) return;
    const old = E.getShipment(editing.trackingNumber);
    const s = editing;

    s.transportMethod = $('e-method').value;
    s.status = $('e-statusText').value.trim() || E.statusForProgress(s);
    s.description = $('e-desc').value;
    s.senderCountry = $('e-senderCountry').value;
    s.originCity = $('e-originCity').value;
    s.destinationCountry = $('e-destCountry').value;
    s.destinationCity = $('e-destCity').value;
    s.dateShipped = E.dateInputToTs($('e-dateShipped').value) || s.dateShipped;
    s.estimatedDelivery = E.dateInputToTs($('e-estimated').value, true) || s.estimatedDelivery;
    if (E.isAmsterdamDammam(s)) {
      const manuallyEnteredEta = $('e-estimated').value;
      const previousEta = E.toDateInput(old && old.estimatedDelivery);
      const newDeparture = E.dateInputToTs($('e-dateShipped').value) || s.dateShipped;
      if (!manuallyEnteredEta || manuallyEnteredEta === previousEta) {
        s.estimatedDelivery = E.estimatedArrivalFromDeparture(newDeparture);
      }
    }

    const oLat = parseFloat($('e-originLat').value), oLng = parseFloat($('e-originLng').value);
    const dLat = parseFloat($('e-destLat').value), dLng = parseFloat($('e-destLng').value);
    const cLat = parseFloat($('e-curLat').value), cLng = parseFloat($('e-curLng').value);
    if (isNaN(oLat) || isNaN(oLng) || isNaN(dLat) || isNaN(dLng)) { alert('Origin/destination coordinates must be valid numbers.'); return; }

    s.origin = { name: $('e-originName').value || s.originCity + ', ' + s.senderCountry, lat: oLat, lng: oLng };
    s.destination = { name: $('e-destName').value || s.destinationCity + ', ' + s.destinationCountry, lat: dLat, lng: dLng };

    // manual location update (only if changed)
    const curName = $('e-curName').value.trim();
    if (!isNaN(cLat) && !isNaN(cLng)) {
      const changed = !old || !old.currentLocation ||
        old.currentLocation.lat !== cLat || old.currentLocation.lng !== cLng ||
        old.currentLocation.name !== curName;
      if (changed) {
        s.currentLocation = { name: curName || 'Manual update', lat: cLat, lng: cLng, updatedAt: Date.now() };
      }
    }

    if (s.route && s.route.length >= 2) {

      const preservePlannedNames =
        E.isAmsterdamDammam(s) &&
        s.route.length === E.AMSTERDAM_DAMMAM_ROUTE.length;

      s.route[0] = Object.assign({}, s.route[0], {
        name: preservePlannedNames ? s.route[0].name : s.origin.name,
        lat: s.origin.lat,
        lng: s.origin.lng
      });

      const lastIndex = s.route.length - 1;

      s.route[lastIndex] = Object.assign({}, s.route[lastIndex], {
        name: preservePlannedNames
          ? s.route[lastIndex].name
          : s.destination.name,
        lat: s.destination.lat,
        lng: s.destination.lng
      });

      s.routeIndex = Math.max(
        0,
        Math.min(Number(s.routeIndex) || 0, lastIndex)
      );
    }


    E.upsertShipment(s);
    editModal.hide();
    renderAll();
  });

  /* ============================ maintenance ============================== */

  $('btnResetDemo').addEventListener('click', function () {
    if (!confirm('Reset all data to the original demo shipments? Your changes will be lost.')) return;
    E.resetDemoData();
    renderAll();
  });

  if (typeof E.TICK_MS === 'number' && E.TICK_MS > 0) {
    setInterval(function () {
      if (E.tick()) renderAll();
    }, E.TICK_MS);
  }
  /* ================================ init ================================= */

  E.STAGES.forEach(function (st) {
    const opt = document.createElement('option');
    opt.value = st; opt.textContent = st;
    $('e-evStage').appendChild(opt);
  });

  fillPresets('c-originPreset', 'c-originName', 'c-originLat', 'c-originLng');
  fillPresets('c-destPreset', 'c-destName', 'c-destLat', 'c-destLng');
  fillPresets('e-originPreset', 'e-originName', 'e-originLat', 'e-originLng');
  fillPresets('e-destPreset', 'e-destName', 'e-destLat', 'e-destLng');

  function updateCreateEta() {
    const candidate = {
      originCity: $('c-originCity').value,
      senderCountry: $('c-senderCountry').value,
      destinationCity: $('c-destCity').value,
      destinationCountry: $('c-destCountry').value
    };
    if (!E.isAmsterdamDammam(candidate)) return;
    const departure = E.dateInputToTs($('c-dateShipped').value) || Date.now();
    $('c-estimated').value = E.toDateInput(E.estimatedArrivalFromDeparture(departure));
  }

  ['c-originCity', 'c-senderCountry', 'c-destCity', 'c-destCountry', 'c-dateShipped'].forEach(function (id) {
    $(id).addEventListener('change', updateCreateEta);
  });

  // Prefill the create form for the requested Amsterdam-to-Dammam route.
  $('c-senderCountry').value = 'Netherlands';
  $('c-originCity').value = 'Amsterdam';
  $('c-destCountry').value = 'Saudi Arabia';
  $('c-destCity').value = 'Dammam';
  $('c-originName').value = 'Port of Amsterdam, Netherlands';
  $('c-originLat').value = '52.3765';
  $('c-originLng').value = '4.8970';
  $('c-destName').value = 'King Abdulaziz Port, Dammam, Saudi Arabia';
  $('c-destLat').value = '26.4800';
  $('c-destLng').value = '50.1000';
  $('c-dateShipped').value = E.toDateInput(Date.now());
  updateCreateEta();

  E.loadShipments(); // seed demo data on first visit
  $('c-tn').value = E.generateTrackingNumber();
  $('c-dateShipped').value = E.toDateInput(Date.now());
  renderAll();
})();
