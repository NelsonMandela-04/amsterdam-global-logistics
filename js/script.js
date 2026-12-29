(function () {
    'use strict';

    const STORAGE_KEY = 'agl_shipments_v1';
    const TICK_MS = null; // Manual tracking only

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
        ACTIVE: { label: 'Tracking Active', badge: 'success' },
        PAUSED: { label: 'Tracking Paused', badge: 'warning text-dark' },
        DELIVERED: { label: 'Delivered', badge: 'primary' }
    };



    const CITY_PRESETS = [
        {
            name: 'Port of Amsterdam, Netherlands',
            lat: 52.3765,
            lng: 4.897
        },
        {
            name: 'Port of Busan, South Korea',
            lat: 26.48,
            lng: 50.1
        }
    ];

    // These are approximate port/map coordinates, suitable for plotting demonstration checkpoints. They are not live vessel positions. Sources include the Port of Rotterdam, Port of Southampton, Port of Singapore, Hai Phong Port, and Port of Busan.

const AMSTERDAM_BUSAN_ROUTE = [
    {
        name: 'Port of Amsterdam (NLAMS)',
        country: 'Netherlands',
        code: 'NLAMS',
        lat: 52.3765,
        lng: 4.8970
    },
    // {
    //     name: 'Port of Rotterdam (NLRTM)',
    //     country: 'Netherlands',
    //     code: 'NLRTM',
    //     lat: 51.9000,
    //     lng: 4.4833
    // },
    // {
    //     name: 'Port of Southampton (GBSOU)',
    //     country: 'United Kingdom',
    //     code: 'GBSOU',
    //     lat: 50.8965,
    //     lng: -1.3968
    // },
    // {
    //     name: 'Port of Singapore (SGSIN)',
    //     country: 'Singapore',
    //     code: 'SGSIN',
    //     lat: 1.2640,
    //     lng: 103.8400
    // },
    // {
    //     name: 'Laem Chabang Port (THLCH)',
    //     country: 'Thailand',
    //     code: 'THLCH',
    //     lat: 13.0833,
    //     lng: 100.8833
    // },
    // {
    //     name: 'Vung Tau / Cai Mep (VNVUT)',
    //     country: 'Vietnam',
    //     code: 'VNVUT',
    //     lat: 10.3500,
    //     lng: 107.0667
    // },
    // {
    //     name: 'Port of Hai Phong (VNHPH)',
    //     country: 'Vietnam',
    //     code: 'VNHPH',
    //     lat: 20.8667,
    //     lng: 106.6833
    // },
    // {
    //     name: 'Yantian Port, Shenzhen (CNYTN)',
    //     country: 'China',
    //     code: 'CNYTN',
    //     lat: 22.5833,
    //     lng: 114.2667
    // },
    {
        name: 'Port of Busan (KRPUS)',
        country: 'South Korea',
        code: 'KRPUS',
        lat: 35.10389,
        lng: 129.07889
    }
];

    // const AMSTERDAM_BUSAN_ROUTE = [
    //     {
    //         "name": "Port of Amsterdam",
    //         "country": "Netherlands",
    //         "lat": 52.3765,
    //         "lng": 4.897
    //     },
    //     {
    //         "name": "North Sea",
    //         "country": "International waters / bordering countries",
    //         "lat": 56.0,
    //         "lng": 3.0
    //     },
    //     {
    //         "name": "English Channel",
    //         "country": "UK / France",
    //         "lat": 50.2,
    //         "lng": -1.2
    //     },
    //     {
    //         "name": "Strait of Gibraltar",
    //         "country": "Spain / Morocco",
    //         "lat": 35.95,
    //         "lng": -5.6
    //     },
    //     {
    //         "name": "Mediterranean Sea",
    //         "country": "International waters / bordering countries",
    //         "lat": 35.0,
    //         "lng": 18.0
    //     },
    //     {
    //         "name": "Port Said",
    //         "country": "Egypt",
    //         "lat": 31.2653,
    //         "lng": 32.3019
    //     },
    //     {
    //         "name": "Suez Canal",
    //         "country": "Egypt",
    //         "lat": 30.5,
    //         "lng": 32.3
    //     },
    //     {
    //         "name": "Gulf of Suez",
    //         "country": "Egypt",
    //         "lat": 28.5,
    //         "lng": 33.0
    //     },
    //     {
    //         "name": "Red Sea",
    //         "country": "Between Africa and Arabian Peninsula",
    //         "lat": 22.0,
    //         "lng": 38.0
    //     },
    //     {
    //         "name": "Bab el-Mandeb Strait",
    //         "country": "Yemen / Djibouti / Eritrea region",
    //         "lat": 12.6,
    //         "lng": 43.3
    //     },
    //     {
    //         "name": "Gulf of Aden",
    //         "country": "Yemen / Somalia region",
    //         "lat": 12.0,
    //         "lng": 48.0
    //     },
    //     {
    //         "name": "Arabian Sea",
    //         "country": "Indian Ocean region",
    //         "lat": 15.0,
    //         "lng": 60.0
    //     },
    //     {
    //         "name": "Gulf of Oman",
    //         "country": "Oman / Iran region",
    //         "lat": 24.0,
    //         "lng": 58.0
    //     },
    //     {
    //         "name": "Strait of Hormuz",
    //         "country": "Oman / Iran",
    //         "lat": 26.5,
    //         "lng": 56.5
    //     },
    //     {
    //         "name": "Persian Gulf (Arabian Gulf)",
    //         "country": "Regional waters",
    //         "lat": 27.5,
    //         "lng": 51.5
    //     },
    //     {
    //         "name": "King Abdulaziz Port, Busan",
    //         "country": "South Korea",
    //         "lat": 26.48,
    //         "lng": 50.1
    //     }
    // ];

    function addCalendarDays(timestamp, days) {
        const date = new Date(timestamp);
        date.setDate(date.getDate() + days);
        return date.getTime();
    }

    function estimatedArrivalFromDeparture(timestamp) {
        return addCalendarDays(timestamp, 30);
    }

    function isAmsterdamBusan(shipment) {
        return !!shipment &&
            /amsterdam/i.test(shipment.originCity || '') &&
            /busan/i.test(shipment.destinationCity || '') &&
            /netherlands/i.test(shipment.senderCountry || '') &&
            /south korea/i.test(shipment.destinationCountry || '');
    }


    // The routeVersion is important. It allows the old shipment to be converted once without forcing it back to Amsterdam every time you manually update its location.

function migrateAmsterdamBusan(shipments) {
    const s = shipments.find(function (item) {
        return item.trackingNumber === 'AGL04220260001';
    });

    if (!s || s.routeVersion === 2) {
        return shipments;
    }

    const now = Date.now();

    s.originCity = 'Amsterdam';
    s.senderCountry = 'Netherlands';

    s.destinationCity = 'Busan';
    s.destinationCountry = 'South Korea';

    s.origin = {
        name: 'Port of Amsterdam, Netherlands (NLAMS)',
        lat: AMSTERDAM_BUSAN_ROUTE[0].lat,
        lng: AMSTERDAM_BUSAN_ROUTE[0].lng
    };

    s.destination = {
        name: 'Port of Busan, South Korea (KRPUS)',
        lat: AMSTERDAM_BUSAN_ROUTE[8].lat,
        lng: AMSTERDAM_BUSAN_ROUTE[8].lng
    };

    s.route = AMSTERDAM_BUSAN_ROUTE.map(function (point) {
        return Object.assign({}, point);
    });

    // Start at the Port of Amsterdam.
    s.routeIndex = 0;

    s.currentLocation = {
        name: s.route[0].name,
        lat: s.route[0].lat,
        lng: s.route[0].lng,
        updatedAt: now
    };

    s.status = 'Processing at Origin Country';

    s.description =
        'Sea freight shipment from Port of Amsterdam, Netherlands to Port of Busan, South Korea.';

    // Mark this migration as completed.
    // This prevents future admin updates from being overwritten.
    s.routeVersion = 2;

    s.timeline = [
        {
            stage: 'Shipment Registered',
            dateTime: now,
            location: 'Port of Amsterdam, Netherlands',
            note: 'Shipment tracking record created.',
            status: 'completed'
        },
        {
            stage: 'Package Received',
            dateTime: now,
            location: 'Port of Amsterdam, Netherlands',
            note: 'Cargo received at the origin port.',
            status: 'current'
        }
    ];

    saveShipments(shipments);

    return shipments;
}

// function migrateAmsterdamBusan(shipments) {
//     let changed = false;

//     const s = shipments.find(function (item) {
//         return item.trackingNumber === 'AGL04220260001';
//     });

//     if (!s) return shipments;

//     // Preserve the existing shipment information.
//     s.originCity = 'Amsterdam';
//     s.senderCountry = 'Netherlands';
//     s.destinationCity = 'Busan';
//     s.destinationCountry = 'South Korea';

//     s.origin = {
//         name: 'Port of Amsterdam, Netherlands',
//         lat: AMSTERDAM_BUSAN_ROUTE[0].lat,
//         lng: AMSTERDAM_BUSAN_ROUTE[0].lng
//     };

//     s.destination = {
//         name: 'King Abdulaziz Port, Busan, South Korea',
//         lat: AMSTERDAM_BUSAN_ROUTE[8].lat,
//         lng: AMSTERDAM_BUSAN_ROUTE[8].lng
//     };

//     // Ensure the complete route is available.
//     if (!Array.isArray(s.route) || s.route.length !== 9) {
//         s.route = AMSTERDAM_BUSAN_ROUTE.map(function (point) {
//             return Object.assign({}, point);
//         });
//         changed = true;
//     }

//     // Publish the intended demonstration checkpoint.
//     if (s.routeIndex !== 13) {
//         s.routeIndex = 13;
//         changed = true;
//     }

//     const point = s.route[13];

//     if (
//         !s.currentLocation ||
//         s.currentLocation.name !== point.name
//     ) {
//         s.currentLocation = {
//             name: point.name,
//             lat: point.lat,
//             lng: point.lng,
//             updatedAt: Date.now()
//         };
//         changed = true;
//     }

//     if (s.status !== 'In International Transit') {
//         s.status = 'In International Transit';
//         changed = true;
//     }

//     // Preserve existing pause and delivery details.
//     if (changed) {
//         saveShipments(shipments);
//     }

//     return shipments;
// }


    // function migrateAmsterdamBusan(shipments) {
    //     let changed = false;

    //     const s = shipments.find(function (item) {
    //         return item.trackingNumber === 'AGL04220260001';
    //     });

    //     if (s && /amsterdam/i.test(s.originCity || '') &&
    //         /south korea/i.test(s.destinationCountry || '') &&
    //         (!/busan/i.test(s.destinationCity || '') ||
    //             !s.route ||
    //             s.route.length !== AMSTERDAM_BUSAN_ROUTE.length)) {

    //         // SENDER LOCATION
    //         s.originCity = 'Amsterdam';
    //         s.senderCountry = 'Netherlands';

    //         s.origin = {
    //             name: 'Port of Amsterdam, Netherlands',
    //             lat: AMSTERDAM_BUSAN_ROUTE[0].lat,
    //             lng: AMSTERDAM_BUSAN_ROUTE[0].lng
    //         };

    //         // TRANSIT DESTINATION: STRAIT OF HORMUZ
    //         s.transitDestination = {
    //             name: 'Strait of Hormuz',
    //             country: 'Oman / Iran',
    //             lat: AMSTERDAM_BUSAN_ROUTE[13].lat,
    //             lng: AMSTERDAM_BUSAN_ROUTE[13].lng
    //         };

    //         // FINAL DESTINATION
    //         s.destinationCity = 'Busan';
    //         s.destinationCountry = 'South Korea';

    //         s.destination = {
    //             name: 'Port of Busan, South Korea',
    //             lat: AMSTERDAM_BUSAN_ROUTE[8].lat,
    //             lng: AMSTERDAM_BUSAN_ROUTE[8].lng
    //         };

    //         // COMPLETE SHIPPING ROUTE
    //         s.route = AMSTERDAM_BUSAN_ROUTE.map(function (point) {
    //             return Object.assign({}, point);
    //         });

    //         // CURRENT POSITION: STRAIT OF HORMUZ
    //         s.routeIndex = 13;

    //         const wp = s.route[s.routeIndex];

    //         s.currentLocation = {
    //             name: wp.name,
    //             lat: wp.lat,
    //             lng: wp.lng,
    //             updatedAt: Date.now()
    //         };

    //         // DELIVERY INFORMATION
    //         s.estimatedDelivery = estimatedArrivalFromDeparture(
    //             s.dateShipped || Date.now()
    //         );

    //         s.status = 'In International Transit';
    //         s.holdReason = 'A shipping document requires clarification and verification before the vessel can continue its journey.';
    //         s.holdLocation = 'Strait of Hormuz, Oman / Iran';
    //         s.holdStatus = 'Documentation Review';
    //         s.isOnHold = true;

    //         changed = true;
    //     }

    //     if (changed) {
    //         saveShipments(shipments);
    //     }

    //     return shipments;
    // }




    
    /* ------------------------------ storage ------------------------------ */

    function loadShipments() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) return migrateAmsterdamBusan(arr);
                // if (Array.isArray(arr)) return migrateAmsterdamBusan(arr);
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

    /* the updated Amsterdam-to-Busan shipment.*/

    function defaultShipments() {
        const now = Date.now();
        const day = 86400000;
        const hr = 3600000;

        return [

{
    trackingNumber: 'AGL04220260001',

    trackingState: 'ACTIVE',
    status: 'Processing at Origin Country',
    transportMethod: 'Sea',

    description: 'Sea freight shipment from Port of Amsterdam, Netherlands to Port of Busan, South Korea.',

    senderCountry: 'Netherlands',
    destinationCountry: 'South Korea',

    originCity: 'Amsterdam',
    destinationCity: 'Busan',

    origin: {
        name: 'Port of Amsterdam, Netherlands (NLAMS)',
        lat: 52.3765,
        lng: 4.8970
    },

    destination: {
        name: 'Port of Busan, South Korea (KRPUS)',
        lat: 35.10389,
        lng: 129.07889
    },

    route: AMSTERDAM_BUSAN_ROUTE.map(function (point) {
        return Object.assign({}, point);
    }),

    routeIndex: 0,
    routeVersion: 2,

    currentLocation: {
        name: 'Port of Amsterdam (NLAMS)',
        lat: 52.3765,
        lng: 4.8970,
        updatedAt: now
    },

    dateShipped: now,
    estimatedDelivery: estimatedArrivalFromDeparture(now),

    pauseInfo: null,
    simulated: true,

    timeline: [
        {
            stage: 'Shipment Registered',
            dateTime: now,
            location: 'Port of Amsterdam, Netherlands',
            note: 'Shipment tracking record created.',
            status: 'completed'
        },
        {
            stage: 'Package Received',
            dateTime: now,
            location: 'Port of Amsterdam, Netherlands',
            note: 'Cargo received at the origin port.',
            status: 'current'
        }
    ]
},

            // {
            //     trackingNumber: 'AGL04220260001',
            //     trackingState: 'ACTIVE',
            //     status: 'In International Transit',
            //     transportMethod: 'Sea',
            //     description: 'Sea freight shipment from Amsterdam to King Abdulaziz Port, Busan (amsterdam tracking record)',
            //     senderCountry: 'Netherlands',
            //     destinationCountry: 'South Korea',
            //     originCity: 'Amsterdam',
            //     destinationCity: 'Busan',
            //     origin: { name: 'Port of Amsterdam, Netherlands', lat: 52.3765, lng: 4.8970 },
            //     destination: { name: 'King Abdulaziz Port, Busan, South Korea', lat: 26.4800, lng: 50.1000 },
            //     route: AMSTERDAM_BUSAN_ROUTE.map(function (point) { return Object.assign({}, point); }),
            //     routeIndex: 5,
            //     currentLocation: { name: 'Strait of Hormuz, Oman / Iran', lat: 26.4800, lng: 50.1000, updatedAt: now - 3 * hr },
            //     dateShipped: now - 5 * day,
            //     estimatedDelivery: estimatedArrivalFromDeparture(now - 5 * day),
            //     pauseInfo: null,
            //     simulated: true,
            //     timeline: [
            //         { stage: 'Shipment Registered', dateTime: now - 6 * day, location: 'Amsterdam, Netherlands', note: 'Amsterdam shipment record created', status: 'completed' },
            //         { stage: 'Package Received', dateTime: now - 5 * day - 8 * hr, location: 'Port of Amsterdam', note: 'Cargo received at origin port', status: 'completed' },
            //         { stage: 'Departed Origin Country', dateTime: now - 5 * day, location: 'Port of Amsterdam', note: 'Departure date used to calculate the approximate 30-day delivery estimate', status: 'completed' },
            //         { stage: 'In International Transit', dateTime: now - 3 * hr, location: 'Strait of Hormuz, Oman / Iran', note: 'Illustrative milestone. Route position is simulated.', status: 'current' }
            //     ]
            // },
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


    /* ------------------------------ manual tracking ------------------------------ */

    // Automatic movement is disabled.
    // Shipment locations and milestones change only when an administrator
    // manually updates the shipment through the admin dashboard.

    function tick() {
        return false;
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


    /* -------------------------- manual shipment update -------------------------- */

    function manuallyUpdateShipment(trackingNumber, update) {
        const list = loadShipments();

        const shipment = list.find(function (s) {
            return s.trackingNumber === String(trackingNumber || '').trim().toUpperCase();
        });

        if (!shipment) {
            return {
                success: false,
                message: 'Shipment not found.'
            };
        }

        if (!update || typeof update !== 'object') {
            return {
                success: false,
                message: 'Invalid shipment update.'
            };
        }

        if (update.status) {
            shipment.status = String(update.status);
        }

        if (update.location) {
            shipment.currentLocation = {
                name: String(update.location.name || 'Location not specified'),
                lat: Number(update.location.lat) || null,
                lng: Number(update.location.lng) || null,
                updatedAt: Date.now()
            };
        }

        if (update.routeIndex !== undefined) {
            const index = Number(update.routeIndex);

            if (
                Number.isInteger(index) &&
                shipment.route &&
                index >= 0 &&
                index < shipment.route.length
            ) {
                shipment.routeIndex = index;
            }
        }

        if (update.note) {
            if (!Array.isArray(shipment.timeline)) {
                shipment.timeline = [];
            }

            shipment.timeline.push({
                stage: shipment.status || 'Shipment Updated',
                dateTime: Date.now(),
                location: shipment.currentLocation
                    ? shipment.currentLocation.name
                    : 'Location not specified',
                note: String(update.note),
                status: 'current'
            });
        }

        shipment.simulated = true;
        saveShipments(list);

        return {
            success: true,
            message: 'Shipment updated successfully.',
            shipment: shipment
        };
    }

    /* Update the exported route name...AMSTERDAM_BUSAN_ROUTE: AMSTERDAM_BUSAN_ROUTE,*/

    window.EZT = {
        STORAGE_KEY: STORAGE_KEY,
        TICK_MS: TICK_MS,
        STAGES: STAGES,
        STATE_META: STATE_META,
        CITY_PRESETS: CITY_PRESETS,
        AMSTERDAM_BUSAN_ROUTE: AMSTERDAM_BUSAN_ROUTE,
        // AMSTERDAM_BUSAN_ROUTE: AMSTERDAM_BUSAN_ROUTE,
        isAmsterdamBusan: isAmsterdamBusan,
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
        tick: tick,
        manuallyUpdateShipment: manuallyUpdateShipment
    };
})();
