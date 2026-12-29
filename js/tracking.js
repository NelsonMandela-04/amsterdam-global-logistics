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
    let layers = {
        current: null,
        origin: null,
        dest: null,
        transit: null,
        routeFull: null,
        routeDone: null,
        waypoints: null
    };

    let currentTn = null;
    let lastMapSnapshot = '';

    //route percentage
    function calculateProgress(s) {
        if (!s || !s.route || s.route.length < 2) {
            return 0;
        }

        if (s.trackingState === 'DELIVERED') {
            return 100;
        }

        const routeIndex = Math.max(
            0,
            Math.min(
                Number(s.routeIndex) || 0,
                s.route.length - 1
            )
        );

        return Math.round(
            (routeIndex / (s.route.length - 1)) * 100
        );
    }


    /* ------------------------------- map --------------------------------- */

    function ensureMap() {
        if (map) return;
        map = L.map('shipmentMap', {
            scrollWheelZoom: true,
            worldCopyJump: true
        }).setView([52.3765, 4.8970], 5);
        // map = L.map('shipmentMap', { scrollWheelZoom: true, worldCopyJump: true });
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

        const originLatLng = [s.origin.lat, s.origin.lng];
        const destLatLng = [s.destination.lat, s.destination.lng];

        const cur = s.currentLocation || s.origin;
        const curLatLng = [cur.lat, cur.lng];

        const route = (s.route && s.route.length >= 2)
            ? s.route
            : [
                { lat: s.origin.lat, lng: s.origin.lng },
                { lat: s.destination.lat, lng: s.destination.lng }
            ];

        const routeLatLngs = route.map(function (point) {
            return [point.lat, point.lng];
        });

        // ....make the change carefully so the map still displays the complete route, but initially focuses on the current checkpoint.
        const transit = s.transitDestination || null;

        const transitLatLng = transit
            ? [Number(transit.lat), Number(transit.lng)]
            : null;

        // const routeTransit = route.find(function (point) {
        //     return point.name &&
        //         point.name.toLowerCase().includes('strait of hormuz');
        // });

        // const transit = s.transitDestination || routeTransit || {
        //     name: 'Strait of Hormuz',
        //     country: 'Oman / Iran',
        //     lat: 26.5,
        //     lng: 56.5
        // };

        // const transitLatLng = [
        //     Number(transit.lat) || 26.5,
        //     Number(transit.lng) || 56.5
        // ];

        // ....Update the map snapshot to determine if we need to redraw the map. This prevents unnecessary redraws when the shipment state hasn't changed.
        const mapSnapshot = JSON.stringify({
            routeIndex: s.routeIndex,
            currentName: cur.name,
            currentLat: Number(cur.lat),
            currentLng: Number(cur.lng),
            transitLat: transitLatLng ? transitLatLng[0] : null,
            transitLng: transitLatLng ? transitLatLng[1] : null,
            trackingState: s.trackingState
        });
        // const mapSnapshot = JSON.stringify({
        //     routeIndex: s.routeIndex,
        //     currentLat: cur.lat,
        //     currentLng: cur.lng,
        //     transitLat: transitLatLng[0],
        //     transitLng: transitLatLng[1],
        //     trackingState: s.trackingState
        // });

        if (mapSnapshot === lastMapSnapshot) return;

        Object.keys(layers).forEach(function (key) {
            if (layers[key]) {
                map.removeLayer(layers[key]);
                layers[key] = null;
            }
        });

        const doneIdx = Math.max(
            0,
            Math.min(Number(s.routeIndex) || 0, route.length - 1)
        );

        layers.routeFull = L.polyline(routeLatLngs, {
            color: '#173659',
            weight: 3,
            opacity: 0.45,
            dashArray: '6 8'
        }).addTo(map);

        layers.routeDone = L.polyline(
            routeLatLngs.slice(0, doneIdx + 1),
            {
                color: '#c9a227',
                weight: 4,
                opacity: 0.95
            }
        ).addTo(map);

        layers.origin = L.marker(originLatLng, {
            icon: dotIcon('ez-dot-origin', 'Sender: Amsterdam')
        }).addTo(map);

        layers.origin.bindPopup(
            '<strong>Sender Location</strong>' +
            '<br>Port of Amsterdam' +
            '<br>Netherlands'
        );

        layers.dest = L.marker(destLatLng, {
            icon: dotIcon('ez-dot-dest', 'Final Destination')
        }).addTo(map);

        layers.dest.bindPopup(
            '<strong>Final Destination</strong>' +
            '<br>Port of Busan' +
            '<br>South Korea (KRPUS)'
        );

        // layers.dest.bindPopup(
        //     '<strong>Final Destination</strong>' +
        //     '<br>King Abdulaziz Port' +
        //     '<br>Busan, South Korea'
        // );


        // .....the unconditional transit marker
        if (transitLatLng) {
            layers.transit = L.circleMarker(transitLatLng, {
                radius: 11,
                color: '#c2410c',
                fillColor: '#f97316',
                fillOpacity: 1,
                weight: 4
            }).addTo(map);

            layers.transit.bindPopup(
                '<strong>Current Transit Destination</strong>' +
                '<br>' + E.escapeHtml(transit.name) +
                '<br>' + E.escapeHtml(transit.country || '')
            );

            layers.transit.bindTooltip(
                'Transit Destination: ' + E.escapeHtml(transit.name),
                {
                    permanent: true,
                    direction: 'top',
                    offset: [0, -12],
                    className: 'transit-map-label'
                }
            );
        }

        // layers.transit = L.circleMarker(transitLatLng, {
        //     radius: 11,
        //     color: '#c2410c',
        //     fillColor: '#f97316',
        //     fillOpacity: 1,
        //     weight: 4
        // }).addTo(map);

        // layers.transit.bindPopup(
        //     '<strong>Current Transit Destination</strong>' +
        //     '<br>Strait of Hormuz' +
        //     '<br>Oman / Iran' +
        //     '<br><small>Status: Documentation Review</small>'
        // );

        // layers.transit.bindTooltip(
        //     'Transit Destination: Strait of Hormuz',
        //     {
        //         permanent: true,
        //         direction: 'top',
        //         offset: [0, -12],
        //         className: 'transit-map-label'
        //     }
        // );

        layers.waypoints = L.layerGroup().addTo(map);

        route.forEach(function (point, index) {
            const completed =
                s.trackingState === 'DELIVERED' || index < doneIdx;

            const isCurrent =
                s.trackingState !== 'DELIVERED' && index === doneIdx;

            const markerColor = completed
                ? '#2e9e5b'
                : (isCurrent ? '#c9a227' : '#173659');

            const marker = L.circleMarker(
                [point.lat, point.lng],
                {
                    radius: isCurrent ? 8 : 5,
                    color: markerColor,
                    fillColor: markerColor,
                    fillOpacity: 0.95,
                    weight: 2
                }
            );

            marker.bindPopup(
                '<strong>' + E.escapeHtml(point.name) + '</strong>' +
                '<br>' + E.escapeHtml(point.country || '') +
                '<br><small>Route point ' + (index + 1) +
                ' of ' + route.length + '</small>'
            );

            marker.addTo(layers.waypoints);
        });

        layers.current = L.marker(curLatLng, {
            icon: currentIcon()
        }).addTo(map);

        layers.current.bindPopup(
            '<strong>Last reported location</strong>' +
            '<br>' + E.escapeHtml(cur.name || 'Location unavailable')
        );

        // ...Focus the map on the current shipment location.
        // map.setView(curLatLng, 6);

        // Automatically follow the administrator's selected waypoint.
        const selectedIndex = Math.max(
            0,
            Math.min(Number(s.routeIndex) || 0, route.length - 1)
        );

        const selectedWaypoint = route[selectedIndex];

        if (selectedWaypoint) {
            map.flyTo(
                [
                    Number(selectedWaypoint.lat),
                    Number(selectedWaypoint.lng)
                ],
                7,
                {
                    animate: true,
                    duration: 1.5
                }
            );
        }

        // const allMapPoints = routeLatLngs.concat([
        //     originLatLng,
        //     destLatLng,
        //     transitLatLng,
        //     curLatLng
        // ]);

        // map.fitBounds(
        //     L.latLngBounds(allMapPoints).pad(0.15)
        // );

        setTimeout(function () {
            map.invalidateSize();
        }, 120);

        lastMapSnapshot = mapSnapshot;
    }


    /* ----------------------------- rendering ------------------------------ */
    function setText(id, txt) {
        const element = document.getElementById(id);

        if (!element) {
            console.warn('Tracking HTML element not found:', id);
            return;
        }

        element.textContent = txt ?? '';
    }
    // function setText(id, txt) { document.getElementById(id).textContent = txt; }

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
    if (!s || !Array.isArray(s.route) || s.route.length < 2) {
        return '<p class="text-muted">Route information unavailable.</p>';
    }

    const origin = s.route[0];
    const destination = s.route[s.route.length - 1];

    return `
        <div class="route-checkpoint-item">
            <div class="route-checkpoint-marker">
                <i class="bi bi-circle-fill text-success"></i>
            </div>
            <div class="route-checkpoint-content">
                <span class="badge text-bg-success mb-1">Origin</span>
                <div class="fw-semibold">${E.escapeHtml(origin.name)}</div>
                <small class="text-muted">${E.escapeHtml(origin.country || '')}</small>
            </div>
        </div>

        <div class="route-checkpoint-item">
            <div class="route-checkpoint-marker">
                <i class="bi bi-geo-alt-fill text-danger"></i>
            </div>
            <div class="route-checkpoint-content">
                <span class="badge text-bg-danger mb-1">Destination</span>
                <div class="fw-semibold">${E.escapeHtml(destination.name)}</div>
                <small class="text-muted">${E.escapeHtml(destination.country || '')}</small>
            </div>
        </div>
    `;
}


    // function routeCheckpointsHtml(s) {
    //     if (!s.route || !s.route.length) return '';

    //     const current = Math.max(
    //         0,
    //         Math.min(Number(s.routeIndex) || 0, s.route.length - 1)
    //     );


    //     // Automatically calculate journey days for any number of checkpoints.
    //     const journeyDays = s.route.map(function (_, index) {
    //         return Math.round(
    //             index * 34 / Math.max(s.route.length - 1, 1)
    //         ) + 1;
    //     });

    //     // Planned journey days for the 16 route checkpoints.
    //     // const journeyDays = [
    //     //     1, 3, 5, 7, 9, 11, 13, 15,
    //     //     17, 19, 21, 23, 25, 27, 29, 30
    //     // ];

    //     return s.route.map(function (point, index) {

    //         const state =
    //             s.trackingState === 'DELIVERED' || index < current
    //                 ? 'completed'
    //                 : (index === current ? 'current' : 'upcoming');

    //         const label =
    //             state === 'completed'
    //                 ? 'Previously passed'
    //                 : (state === 'current'
    //                     ? 'Checkpoint'
    //                     : 'Upcoming');

    //         // Use the planned schedule, with a fallback for other route lengths.
    //         const day = journeyDays[index] !== undefined
    //             ? journeyDays[index]
    //             : Math.round(
    //                 index * 29 / Math.max(s.route.length - 1, 1)
    //             ) + 1;

    //         return `
    //         <div class="route-checkpoint ${state}">
    //             <span class="route-checkpoint-number">
    //                 ${index + 1}
    //             </span>

    //             <div class="route-checkpoint-copy">
    //                 <div class="route-checkpoint-name">
    //                     ${E.escapeHtml(point.name)}
    //                 </div>

    //                 <div class="route-checkpoint-region">
    //                     ${E.escapeHtml(point.country || '')}
    //                 </div>

    //                 <div class="route-checkpoint-day">
    //                     Day ${day}
    //                 </div>
    //             </div>

    //             <span class="route-checkpoint-state">
    //                 ${label}
    //             </span>
    //         </div>
    //     `;

    //     }).join('');
    // }


    // ---search & render  */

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
        // Display the currently selected route checkpoint.
        const currentPoint = s.currentLocation || s.route?.[s.routeIndex];

        const currentLocationName = currentPoint
            ? currentPoint.name + (currentPoint.code ? ' (' + currentPoint.code + ')' : '')
            : 'Location not available';

        setText('d-currentLoc', currentLocationName);

        // Display the date and time of the latest location update.
        const locationUpdatedAt = currentPoint && currentPoint.updatedAt;

        if (locationUpdatedAt) {
            setText(
                'd-updated',
                E.formatDateTime(locationUpdatedAt) +
                ' (' + E.timeAgo(locationUpdatedAt) + ')'
            );
        } else {
            setText('d-updated', 'Update time not available');
        }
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

        const pct = calculateProgress(s);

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
        // Refresh map only when an administrator changes the route or location.
        drawMap(s);

        bannerFor(s);
        setText('d-status', s.status);
        setText('d-currentLoc', (s.currentLocation && s.currentLocation.name) || '—');
        setText('d-updated', E.formatDateTime(s.currentLocation && s.currentLocation.updatedAt) +
            ' (' + E.timeAgo(s.currentLocation && s.currentLocation.updatedAt) + ')');
        const pct = calculateProgress(s);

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
