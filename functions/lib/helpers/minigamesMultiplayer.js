"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MINIGAME_ROOM_CODE_ALPHABET = exports.MINIGAME_VENUES = exports.MAX_REWARDED_MINIGAME_MATCHES_PER_DAY = void 0;
exports.getMinigameVenueById = getMinigameVenueById;
exports.getRaceRouteWaypoints = getRaceRouteWaypoints;
exports.getMinigameVenuesInZone = getMinigameVenuesInZone;
exports.getMinigameWibDayKey = getMinigameWibDayKey;
exports.detectFutsalGoal = detectFutsalGoal;
exports.stepSportsBallPhysics = stepSportsBallPhysics;
exports.getBasketTargetHoop = getBasketTargetHoop;
exports.computeBasketShotOutcome = computeBasketShotOutcome;
exports.pointToSegmentDistance2D = pointToSegmentDistance2D;
exports.advanceRaceCheckpoint = advanceRaceCheckpoint;
exports.isNpcParticipantUid = isNpcParticipantUid;
exports.hasNpcParticipants = hasNpcParticipants;
exports.buildMinigameNpcRoster = buildMinigameNpcRoster;
exports.computeMinigameReward = computeMinigameReward;
exports.generateMinigameRoomCode = generateMinigameRoomCode;
exports.extractRoomJoinToken = extractRoomJoinToken;
exports.isShortRoomCode = isShortRoomCode;
exports.getEffectiveRoomCode = getEffectiveRoomCode;
exports.buildMinigameInviteUrl = buildMinigameInviteUrl;
const CICALENGKA_RING_WAYPOINTS = [
    { x: 30, z: 90 },
    { x: 60, z: 90 },
    { x: 90, z: 90 },
    { x: 96, z: 90, isCorner: true },
    { x: 96, z: 82 },
    { x: 96, z: 50 },
    { x: 96, z: 15 },
    { x: 96, z: -20 },
    { x: 96, z: -34 },
    { x: 96, z: -40, isCorner: true },
    { x: 88, z: -40 },
    { x: 40, z: -40 },
    { x: 0, z: -40 },
    { x: -40, z: -40 },
    { x: -88, z: -40 },
    { x: -96, z: -40, isCorner: true },
    { x: -96, z: -32 },
    { x: -96, z: -20 },
    { x: -96, z: 15 },
    { x: -96, z: 50 },
    { x: -96, z: 82 },
    { x: -96, z: 90, isCorner: true },
    { x: -88, z: 90 },
    { x: -30, z: 90 },
    { x: 0, z: 90 },
];
const INTERCITY_RING_WAYPOINTS = [
    { x: 28, z: 90 },
    { x: 58, z: 90 },
    { x: 82, z: 90 },
    { x: 88, z: 90, isCorner: true },
    { x: 88, z: 82 },
    { x: 88, z: 52 },
    { x: 88, z: 20 },
    { x: 88, z: -10 },
    { x: 88, z: -22 },
    { x: 88, z: -28, isCorner: true },
    { x: 80, z: -28 },
    { x: 46, z: -28 },
    { x: 0, z: -28 },
    { x: -46, z: -28 },
    { x: -80, z: -28 },
    { x: -88, z: -28, isCorner: true },
    { x: -88, z: -20 },
    { x: -88, z: -10 },
    { x: -88, z: 20 },
    { x: -88, z: 52 },
    { x: -88, z: 82 },
    { x: -88, z: 90, isCorner: true },
    { x: -80, z: 90 },
    { x: -28, z: 90 },
    { x: 0, z: 90 },
];
exports.MAX_REWARDED_MINIGAME_MATCHES_PER_DAY = 10;
exports.MINIGAME_VENUES = [
    // Cicalengka (Spawn Zone - Selatan Ring Road)
    {
        id: 'futsal_cicalengka',
        kind: 'futsal',
        zone: 'cicalengka',
        name: 'Lapangan Futsal Alun-Alun Cicalengka',
        shortName: 'Futsal Cicalengka',
        description: 'Lapangan rumput sintetis standar 5v5 lengkap dengan gawang dan tribun selatan.',
        center: { x: -36, z: 105 },
        kioskPos: { x: -36, z: 97.5 },
        yaw: 0,
        length: 24,
        width: 14,
        durationSec: 120,
        maxPlayers: 10,
    },
    {
        id: 'basket_cicalengka',
        kind: 'basket',
        zone: 'cicalengka',
        name: 'Gelanggang Streetball Cicalengka',
        shortName: 'Basket Cicalengka',
        description: 'Lapangan streetball outdoor berstandar ring 3.05m dengan garis 3 poin.',
        center: { x: 36, z: 105 },
        kioskPos: { x: 36, z: 97.5 },
        yaw: 0,
        length: 22,
        width: 14,
        durationSec: 120,
        maxPlayers: 8,
    },
    {
        id: 'balap_cicalengka',
        kind: 'balap_motor',
        zone: 'cicalengka',
        name: 'Sirkuit Jalan Raya Cicalengka',
        shortName: 'Balap Motor Cicalengka',
        description: 'Balap 2 putaran mengelilingi jalur arteri & lingkar luar Cicalengka. Motor sirkuit disediakan gratis.',
        center: { x: 0, z: 90 },
        kioskPos: { x: 0, z: 97.5 },
        paddockPos: { x: 0, z: 103.5 },
        yaw: Math.PI / 2,
        length: 14,
        width: 10,
        durationSec: 180,
        maxPlayers: 8,
        totalLaps: 2,
        startGrid: [
            { x: -6, z: 88.4, rotY: Math.PI / 2 },
            { x: -6, z: 91.6, rotY: Math.PI / 2 },
            { x: -11, z: 88.4, rotY: Math.PI / 2 },
            { x: -11, z: 91.6, rotY: Math.PI / 2 },
            { x: -16, z: 88.4, rotY: Math.PI / 2 },
            { x: -16, z: 91.6, rotY: Math.PI / 2 },
            { x: -21, z: 88.4, rotY: Math.PI / 2 },
            { x: -21, z: 91.6, rotY: Math.PI / 2 },
        ],
        checkpoints: [
            { id: 'cp_1', label: 'Tikungan Lingkar Tenggara', x: 60, z: 90, rotY: Math.PI / 2, width: 8 },
            { id: 'cp_2', label: 'Lintasan Lingkar Timur', x: 96, z: 50, rotY: 0, width: 8 },
            { id: 'cp_3', label: 'Tikungan Stasiun Timur', x: 96, z: -20, rotY: 0, width: 8 },
            { id: 'cp_4', label: 'Jalan Stasiun Utara', x: 40, z: -40, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_5', label: 'Tikungan Stasiun Barat', x: -40, z: -40, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_6', label: 'Lintasan Lingkar Barat', x: -96, z: -20, rotY: Math.PI, width: 8 },
            { id: 'cp_7', label: 'Tikungan Lingkar Barat Daya', x: -96, z: 50, rotY: Math.PI, width: 8 },
        ],
        routeWaypoints: CICALENGKA_RING_WAYPOINTS,
    },
    // Bandung
    {
        id: 'futsal_bandung',
        kind: 'futsal',
        zone: 'bandung',
        name: 'Bandung Arena Futsal Buah Batu',
        shortName: 'Futsal Bandung',
        description: 'Arena futsal kota di sisi selatan kawasan Dago - Buah Batu Bandung.',
        center: { x: -36, z: 105 },
        kioskPos: { x: -36, z: 97.5 },
        yaw: 0,
        length: 24,
        width: 14,
        durationSec: 120,
        maxPlayers: 10,
    },
    {
        id: 'basket_bandung',
        kind: 'basket',
        zone: 'bandung',
        name: 'GOR Basket Saparua Bandung',
        shortName: 'Basket Bandung',
        description: 'Lapangan basket jalanan legendaris bergaya urban Bandung.',
        center: { x: 36, z: 105 },
        kioskPos: { x: 36, z: 97.5 },
        yaw: 0,
        length: 22,
        width: 14,
        durationSec: 120,
        maxPlayers: 8,
    },
    {
        id: 'balap_bandung',
        kind: 'balap_motor',
        zone: 'bandung',
        name: 'Sirkuit Jalanan Asia Afrika Bandung',
        shortName: 'Balap Motor Bandung',
        description: 'Balapan malam/siang melintasi koridor utama Asia Afrika dan Jalan Raya Bandung.',
        center: { x: 0, z: 90 },
        kioskPos: { x: 0, z: 97.5 },
        paddockPos: { x: 0, z: 103.5 },
        yaw: Math.PI / 2,
        length: 14,
        width: 10,
        durationSec: 180,
        maxPlayers: 8,
        totalLaps: 2,
        startGrid: [
            { x: -6, z: 88.4, rotY: Math.PI / 2 },
            { x: -6, z: 91.6, rotY: Math.PI / 2 },
            { x: -11, z: 88.4, rotY: Math.PI / 2 },
            { x: -11, z: 91.6, rotY: Math.PI / 2 },
            { x: -16, z: 88.4, rotY: Math.PI / 2 },
            { x: -16, z: 91.6, rotY: Math.PI / 2 },
            { x: -21, z: 88.4, rotY: Math.PI / 2 },
            { x: -21, z: 91.6, rotY: Math.PI / 2 },
        ],
        checkpoints: [
            { id: 'cp_1', label: 'Buah Batu Timur', x: 58, z: 90, rotY: Math.PI / 2, width: 8 },
            { id: 'cp_2', label: 'Simpang Gatot Subroto', x: 88, z: 52, rotY: 0, width: 8 },
            { id: 'cp_3', label: 'Sisi Timur Gedung Sate', x: 88, z: -10, rotY: 0, width: 8 },
            { id: 'cp_4', label: 'Jalan Raya Timur', x: 46, z: -28, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_5', label: 'Jalan Raya Barat', x: -46, z: -28, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_6', label: 'Sisi Barat Alun-Alun', x: -88, z: -10, rotY: Math.PI, width: 8 },
            { id: 'cp_7', label: 'Simpang Kebon Jati', x: -88, z: 52, rotY: Math.PI, width: 8 },
        ],
        routeWaypoints: INTERCITY_RING_WAYPOINTS,
    },
    // Rancaekek
    {
        id: 'basket_rancaekek',
        kind: 'basket',
        zone: 'rancaekek',
        name: 'Lapangan Basket Kencana Rancaekek',
        shortName: 'Basket Rancaekek',
        description: 'Gelanggang basket outdoor kawasan industri & hunian Rancaekek Kencana.',
        center: { x: -36, z: 105 },
        kioskPos: { x: -36, z: 97.5 },
        yaw: 0,
        length: 22,
        width: 14,
        durationSec: 120,
        maxPlayers: 8,
    },
    {
        id: 'futsal_rancaekek',
        kind: 'futsal',
        zone: 'rancaekek',
        name: 'Arena Futsal Kencana Rancaekek',
        shortName: 'Futsal Rancaekek',
        description: 'Pusat olahraga karyawan pabrik dan warga Rancaekek Kencana.',
        center: { x: 36, z: 105 },
        kioskPos: { x: 36, z: 97.5 },
        yaw: 0,
        length: 24,
        width: 14,
        durationSec: 120,
        maxPlayers: 10,
    },
    {
        id: 'balap_rancaekek',
        kind: 'balap_motor',
        zone: 'rancaekek',
        name: 'Sirkuit Jalan Raya Rancaekek',
        shortName: 'Balap Motor Rancaekek',
        description: 'Lintasan cepat 2 putaran mengelilingi jalur industri & lingkar sawah Rancaekek.',
        center: { x: 0, z: 90 },
        kioskPos: { x: 0, z: 97.5 },
        paddockPos: { x: 0, z: 103.5 },
        yaw: Math.PI / 2,
        length: 14,
        width: 10,
        durationSec: 180,
        maxPlayers: 8,
        totalLaps: 2,
        startGrid: [
            { x: -6, z: 88.4, rotY: Math.PI / 2 },
            { x: -6, z: 91.6, rotY: Math.PI / 2 },
            { x: -11, z: 88.4, rotY: Math.PI / 2 },
            { x: -11, z: 91.6, rotY: Math.PI / 2 },
            { x: -16, z: 88.4, rotY: Math.PI / 2 },
            { x: -16, z: 91.6, rotY: Math.PI / 2 },
            { x: -21, z: 88.4, rotY: Math.PI / 2 },
            { x: -21, z: 91.6, rotY: Math.PI / 2 },
        ],
        checkpoints: [
            { id: 'cp_1', label: 'Lingkar Sawah Timur', x: 58, z: 90, rotY: Math.PI / 2, width: 8 },
            { id: 'cp_2', label: 'Simpang Majalaya Selatan', x: 88, z: 52, rotY: 0, width: 8 },
            { id: 'cp_3', label: 'Koridor Pabrik Timur', x: 88, z: -10, rotY: 0, width: 8 },
            { id: 'cp_4', label: 'Jalan Raya Rancaekek Timur', x: 46, z: -28, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_5', label: 'Jalan Raya Rancaekek Barat', x: -46, z: -28, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_6', label: 'Simpang Dangdeur Barat', x: -88, z: -10, rotY: Math.PI, width: 8 },
            { id: 'cp_7', label: 'Lingkar Sawah Barat', x: -88, z: 52, rotY: Math.PI, width: 8 },
        ],
        routeWaypoints: INTERCITY_RING_WAYPOINTS,
    },
    // Nagreg
    {
        id: 'futsal_nagreg',
        kind: 'futsal',
        zone: 'nagreg',
        name: 'Lapangan Futsal Puncak Nagreg',
        shortName: 'Futsal Nagreg',
        description: 'Lapangan futsal rumput sintetis berhawa sejuk di kaki pegunungan Nagreg.',
        center: { x: -36, z: 105 },
        kioskPos: { x: -36, z: 97.5 },
        yaw: 0,
        length: 24,
        width: 14,
        durationSec: 120,
        maxPlayers: 10,
    },
    {
        id: 'basket_nagreg',
        kind: 'basket',
        zone: 'nagreg',
        name: 'Arena Basket Lembah Cikaledong',
        shortName: 'Basket Nagreg',
        description: 'Lapangan streetball pegunungan dengan pemandangan bukit Nagreg.',
        center: { x: 36, z: 105 },
        kioskPos: { x: 36, z: 97.5 },
        yaw: 0,
        length: 22,
        width: 14,
        durationSec: 120,
        maxPlayers: 8,
    },
    {
        id: 'balap_nagreg',
        kind: 'balap_motor',
        zone: 'nagreg',
        name: 'Sirkuit Lingkar Pegunungan Nagreg',
        shortName: 'Balap Motor Nagreg',
        description: 'Trek cepat menyusuri jalur lingkar dataran tinggi Nagreg.',
        center: { x: 0, z: 90 },
        kioskPos: { x: 0, z: 97.5 },
        paddockPos: { x: 0, z: 103.5 },
        yaw: Math.PI / 2,
        length: 14,
        width: 10,
        durationSec: 180,
        maxPlayers: 8,
        totalLaps: 2,
        startGrid: [
            { x: -6, z: 88.4, rotY: Math.PI / 2 },
            { x: -6, z: 91.6, rotY: Math.PI / 2 },
            { x: -11, z: 88.4, rotY: Math.PI / 2 },
            { x: -11, z: 91.6, rotY: Math.PI / 2 },
            { x: -16, z: 88.4, rotY: Math.PI / 2 },
            { x: -16, z: 91.6, rotY: Math.PI / 2 },
            { x: -21, z: 88.4, rotY: Math.PI / 2 },
            { x: -21, z: 91.6, rotY: Math.PI / 2 },
        ],
        checkpoints: [
            { id: 'cp_1', label: 'Tanjakan Selatan Timur', x: 58, z: 90, rotY: Math.PI / 2, width: 8 },
            { id: 'cp_2', label: 'Kelokan Bukit Timur', x: 88, z: 52, rotY: 0, width: 8 },
            { id: 'cp_3', label: 'Lereng Utara Timur', x: 88, z: -10, rotY: 0, width: 8 },
            { id: 'cp_4', label: 'Jalan Raya Nagreg Timur', x: 46, z: -28, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_5', label: 'Jalan Raya Nagreg Barat', x: -46, z: -28, rotY: -Math.PI / 2, width: 8 },
            { id: 'cp_6', label: 'Lereng Utara Barat', x: -88, z: -10, rotY: Math.PI, width: 8 },
            { id: 'cp_7', label: 'Turunan Bukit Barat', x: -88, z: 52, rotY: Math.PI, width: 8 },
        ],
        routeWaypoints: INTERCITY_RING_WAYPOINTS,
    },
];
function getMinigameVenueById(venueId) {
    return exports.MINIGAME_VENUES.find((v) => v.id === venueId) ?? null;
}
function getRaceRouteWaypoints(venue) {
    if (venue.routeWaypoints && venue.routeWaypoints.length > 0) {
        return venue.routeWaypoints;
    }
    const cps = venue.checkpoints ?? [];
    return [
        ...cps.map((cp) => ({ x: cp.x, z: cp.z })),
        { x: venue.center.x, z: venue.center.z },
    ];
}
function getMinigameVenuesInZone(zone) {
    return exports.MINIGAME_VENUES.filter((v) => v.zone === zone);
}
function getMinigameWibDayKey(nowMs = Date.now()) {
    const wibMs = nowMs + 7 * 3_600_000;
    return new Date(wibMs).toISOString().slice(0, 10);
}
function detectFutsalGoal(venue, ballX, ballZ, ballRadius = 0.24) {
    if (venue.kind !== 'futsal')
        return { scoredTeam: null };
    const halfLen = venue.length / 2; // 12
    const goalHalfWidth = 2.15;
    const dz = Math.abs(ballZ - venue.center.z);
    if (dz <= goalHalfWidth) {
        // West goal line (minX) belongs to Team A defending -> Team B scores
        if (ballX - ballRadius <= venue.center.x - halfLen + 0.35) {
            return { scoredTeam: 'b' };
        }
        // East goal line (maxX) belongs to Team B defending -> Team A scores
        if (ballX + ballRadius >= venue.center.x + halfLen - 0.35) {
            return { scoredTeam: 'a' };
        }
    }
    return { scoredTeam: null };
}
function stepSportsBallPhysics(venue, ball, dtSec) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const next = { ...ball };
    // Gravity & vertical bounce
    const groundY = next.radius;
    if (next.y > groundY || next.vy !== 0) {
        next.vy -= 21 * dt;
        next.y += next.vy * dt;
        if (next.y <= groundY) {
            next.y = groundY;
            if (Math.abs(next.vy) > 1.2) {
                next.vy = -next.vy * (venue.kind === 'basket' ? 0.68 : 0.45);
            }
            else {
                next.vy = 0;
            }
        }
    }
    else {
        next.y = groundY;
    }
    // Horizontal integration
    next.x += next.vx * dt;
    next.z += next.vz * dt;
    // Surface rolling damping
    const damp = Math.exp(-(next.y > groundY + 0.08 ? 0.45 : 2.35) * dt);
    next.vx *= damp;
    next.vz *= damp;
    if (Math.hypot(next.vx, next.vz) < 0.04) {
        next.vx = 0;
        next.vz = 0;
    }
    const halfLen = venue.length / 2 - next.radius - 0.12;
    const halfWid = venue.width / 2 - next.radius - 0.12;
    const minX = venue.center.x - halfLen;
    const maxX = venue.center.x + halfLen;
    const minZ = venue.center.z - halfWid;
    const maxZ = venue.center.z + halfWid;
    // Side walls (z bounds)
    if (next.z < minZ) {
        next.z = minZ;
        next.vz = Math.abs(next.vz) * 0.72;
    }
    else if (next.z > maxZ) {
        next.z = maxZ;
        next.vz = -Math.abs(next.vz) * 0.72;
    }
    // Futsal goalposts rebound (4 posts at x = center.x +- (halfLen - 0.2), z = center.z +- 2.0)
    if (venue.kind === 'futsal' && next.y <= 2.15) {
        const postOffsetX = venue.length / 2 - 0.2;
        const postRadius = next.radius + 0.08;
        const posts = [
            [venue.center.x - postOffsetX, venue.center.z - 2.0],
            [venue.center.x - postOffsetX, venue.center.z + 2.0],
            [venue.center.x + postOffsetX, venue.center.z - 2.0],
            [venue.center.x + postOffsetX, venue.center.z + 2.0],
        ];
        for (const [px, pz] of posts) {
            const dx = next.x - px;
            const dz = next.z - pz;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.0001 && dist < postRadius) {
                const nx = dx / dist;
                const nz = dz / dist;
                next.x = px + nx * postRadius;
                next.z = pz + nz * postRadius;
                const vn = next.vx * nx + next.vz * nz;
                if (vn < 0) {
                    next.vx = (next.vx - 2 * vn * nx) * 0.78;
                    next.vz = (next.vz - 2 * vn * nz) * 0.78;
                }
            }
        }
    }
    // End walls (x bounds) - allow futsal ball inside goal mouth
    const inFutsalMouth = venue.kind === 'futsal' && Math.abs(next.z - venue.center.z) <= 1.96 && next.y <= 2.15;
    if (!inFutsalMouth) {
        if (next.x < minX) {
            next.x = minX;
            next.vx = Math.abs(next.vx) * 0.72;
        }
        else if (next.x > maxX) {
            next.x = maxX;
            next.vx = -Math.abs(next.vx) * 0.72;
        }
    }
    else {
        // Clamp inside goal net walls (back & sides)
        const netDepth = 1.05;
        if (Math.abs(next.x - venue.center.x) > venue.length / 2 - 0.1) {
            const maxNetZ = venue.center.z + 1.82;
            const minNetZ = venue.center.z - 1.82;
            if (next.z > maxNetZ) {
                next.z = maxNetZ;
                next.vz = -Math.abs(next.vz) * 0.35;
            }
            else if (next.z < minNetZ) {
                next.z = minNetZ;
                next.vz = Math.abs(next.vz) * 0.35;
            }
        }
        if (next.x < venue.center.x - venue.length / 2 - netDepth) {
            next.x = venue.center.x - venue.length / 2 - netDepth;
            next.vx = 0;
            next.vz *= 0.3;
        }
        if (next.x > venue.center.x + venue.length / 2 + netDepth) {
            next.x = venue.center.x + venue.length / 2 + netDepth;
            next.vx = 0;
            next.vz *= 0.3;
        }
    }
    return next;
}
function getBasketTargetHoop(venue, shooterTeam) {
    const hoopOffsetX = venue.length / 2 - 1.35; // 9.65m from center
    // Team 'a' attacks +X hoop; Team 'b' attacks -X hoop
    const targetX = shooterTeam === 'b' ? venue.center.x - hoopOffsetX : venue.center.x + hoopOffsetX;
    return {
        x: targetX,
        y: 3.05,
        z: venue.center.z,
    };
}
function computeBasketShotOutcome(params) {
    const hoopPos = getBasketTargetHoop(params.venue, params.shooterTeam);
    const distToHoop = Math.hypot(params.shooterX - hoopPos.x, params.shooterZ - hoopPos.z);
    const isThreePointer = distToHoop >= 6.2;
    // Sweet spot narrows slightly beyond the arc & at very long range
    const baseHalfWindow = distToHoop > 13 ? 0.08 : isThreePointer ? 0.12 : 0.16;
    const accuracyDelta = Math.abs(Math.max(0, Math.min(1, params.meterValue)) - 0.5);
    const scored = distToHoop <= 17 && accuracyDelta <= baseHalfWindow;
    return {
        scored,
        points: scored ? (isThreePointer ? 3 : 2) : 0,
        isThreePointer,
        hoopPos,
        accuracyDelta: Number(accuracyDelta.toFixed(3)),
    };
}
function pointToSegmentDistance2D(px, pz, ax, az, bx, bz) {
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz;
    if (lenSq <= 0.00001)
        return Math.hypot(px - ax, pz - az);
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
    return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}
function advanceRaceCheckpoint(params) {
    const { venue, posX, posZ, prevPosX, prevPosZ, progress, nowMs } = params;
    const checkpoints = venue.checkpoints ?? [];
    const totalLaps = venue.totalLaps ?? 2;
    if (progress.finishedAtMs != null || checkpoints.length === 0) {
        return {
            ...progress,
            event: 'none',
            nextTargetLabel: 'Selesai',
        };
    }
    // If checkpoint < checkpoints.length, next target is checkpoints[checkpoint].
    // Otherwise, next target is Start/Finish line at venue.center!
    const isTargetingFinishLine = progress.checkpoint >= checkpoints.length;
    const target = isTargetingFinishLine
        ? { x: venue.center.x, z: venue.center.z, label: 'Garis Finis / Start' }
        : checkpoints[progress.checkpoint];
    const dist = typeof prevPosX === 'number' && typeof prevPosZ === 'number'
        ? pointToSegmentDistance2D(target.x, target.z, prevPosX, prevPosZ, posX, posZ)
        : Math.hypot(posX - target.x, posZ - target.z);
    const hitRadius = 7.6;
    if (dist > hitRadius) {
        return {
            ...progress,
            event: 'none',
            nextTargetLabel: target.label,
        };
    }
    if (!isTargetingFinishLine) {
        const nextCp = progress.checkpoint + 1;
        const nextLabel = nextCp >= checkpoints.length
            ? 'Garis Finis / Start'
            : checkpoints[nextCp].label;
        return {
            lap: progress.lap,
            checkpoint: nextCp,
            finishedAtMs: null,
            event: 'checkpoint',
            nextTargetLabel: nextLabel,
        };
    }
    // Crossed Start/Finish line after hitting all checkpoints for this lap!
    if (progress.lap >= totalLaps) {
        return {
            lap: totalLaps,
            checkpoint: checkpoints.length,
            finishedAtMs: nowMs,
            event: 'finished',
            nextTargetLabel: 'Finis!',
        };
    }
    return {
        lap: progress.lap + 1,
        checkpoint: 0,
        finishedAtMs: null,
        event: 'lap_complete',
        nextTargetLabel: checkpoints[0]?.label ?? 'Garis Finis',
    };
}
function isNpcParticipantUid(uid) {
    return typeof uid === 'string' && uid.startsWith('npc_');
}
function hasNpcParticipants(participants) {
    if (!participants || typeof participants !== 'object')
        return false;
    return Object.entries(participants).some(([id, p]) => isNpcParticipantUid(id) || Boolean(p?.isNpc));
}
const ZONE_NPC_NAMES = {
    cicalengka: ['Mang Ujang', 'Teh Sinta', 'Kang Dedi', 'Asep Kencur', 'Neng Rina', 'Kang Dadan'],
    bandung: ['Bima Dago', 'Sari Braga', 'Rian Antapani', 'Tania Lembang', 'Fajar Cihampelas', 'Dimas Cibiru'],
    rancaekek: ['Kang Hendra', 'Teh Lilis', 'Dani Kencana', 'Eka Bojong', 'Rudi Dangdeur', 'Yudi Cipasir'],
    nagreg: ['Kang Tatang', 'Neng Dewi', 'Bagas Cikaledong', 'Arif Limbangan', 'Putri Mandalawangi', 'Ucep Gan'],
};
const NPC_SKIN_PALETTE = ['#E8B88E', '#D9A077', '#C98A63', '#F1C6A3'];
const NPC_HAIR_PALETTE = ['#1F2937', '#3B2314', '#111827', '#4B2E1E'];
const NPC_RACE_MOTORS = ['motor_sport', 'motor_trail', 'motor_matic', 'motor_bebek'];
const NPC_RACE_COLORS = ['#0EA5E9', '#F59E0B', '#10B981', '#A855F7'];
function buildMinigameNpcRoster(params) {
    const { venue, humanTeam = 'a' } = params;
    const names = ZONE_NPC_NAMES[venue.zone] ?? ZONE_NPC_NAMES.cicalengka;
    if (venue.kind === 'balap_motor') {
        const speeds = [0.84, 0.9, 0.95, 1.0];
        return [0, 1, 2, 3].map((idx) => ({
            uid: `npc_racer_${idx + 1}`,
            name: `${names[idx % names.length]} (NPC)`,
            team: 'racer',
            role: 'racer',
            gender: idx % 2 === 1 ? 'perempuan' : 'laki-laki',
            skinColor: NPC_SKIN_PALETTE[idx % NPC_SKIN_PALETTE.length],
            hairColor: NPC_HAIR_PALETTE[idx % NPC_HAIR_PALETTE.length],
            shirtColor: NPC_RACE_COLORS[idx % NPC_RACE_COLORS.length],
            pantsColor: '#1E293B',
            motorModelId: NPC_RACE_MOTORS[idx % NPC_RACE_MOTORS.length],
            motorColor: NPC_RACE_COLORS[idx % NPC_RACE_COLORS.length],
            speedFactor: speeds[idx],
        }));
    }
    const myTeam = humanTeam === 'b' ? 'b' : 'a';
    const oppTeam = myTeam === 'a' ? 'b' : 'a';
    const myShirt = myTeam === 'a' ? '#DC2626' : '#2563EB';
    const oppShirt = oppTeam === 'a' ? '#DC2626' : '#2563EB';
    if (venue.kind === 'futsal') {
        return [
            {
                uid: `npc_${myTeam}_gk`,
                name: `Kiper ${names[0]} (NPC)`,
                team: myTeam,
                role: 'keeper',
                gender: 'laki-laki',
                skinColor: NPC_SKIN_PALETTE[0],
                hairColor: NPC_HAIR_PALETTE[0],
                shirtColor: '#F59E0B',
                pantsColor: '#0F172A',
            },
            {
                uid: `npc_${myTeam}_fw`,
                name: `${names[1]} (NPC)`,
                team: myTeam,
                role: 'striker',
                gender: 'perempuan',
                skinColor: NPC_SKIN_PALETTE[1],
                hairColor: NPC_HAIR_PALETTE[1],
                shirtColor: myShirt,
                pantsColor: '#1E293B',
            },
            {
                uid: `npc_${oppTeam}_gk`,
                name: `Kiper ${names[2]} (NPC)`,
                team: oppTeam,
                role: 'keeper',
                gender: 'laki-laki',
                skinColor: NPC_SKIN_PALETTE[2],
                hairColor: NPC_HAIR_PALETTE[2],
                shirtColor: '#10B981',
                pantsColor: '#0F172A',
            },
            {
                uid: `npc_${oppTeam}_fw1`,
                name: `${names[3]} (NPC)`,
                team: oppTeam,
                role: 'striker',
                gender: 'laki-laki',
                skinColor: NPC_SKIN_PALETTE[3],
                hairColor: NPC_HAIR_PALETTE[3],
                shirtColor: oppShirt,
                pantsColor: '#0F172A',
            },
            {
                uid: `npc_${oppTeam}_fw2`,
                name: `${names[4]} (NPC)`,
                team: oppTeam,
                role: 'forward',
                gender: 'perempuan',
                skinColor: NPC_SKIN_PALETTE[0],
                hairColor: NPC_HAIR_PALETTE[1],
                shirtColor: oppShirt,
                pantsColor: '#0F172A',
            },
        ];
    }
    // Basket Streetball 2v2 vs NPC
    return [
        {
            uid: `npc_${myTeam}_mate`,
            name: `${names[1]} (NPC)`,
            team: myTeam,
            role: 'forward',
            gender: 'perempuan',
            skinColor: NPC_SKIN_PALETTE[1],
            hairColor: NPC_HAIR_PALETTE[0],
            shirtColor: myShirt,
            pantsColor: '#1E293B',
        },
        {
            uid: `npc_${oppTeam}_1`,
            name: `${names[2]} (NPC)`,
            team: oppTeam,
            role: 'guard',
            gender: 'laki-laki',
            skinColor: NPC_SKIN_PALETTE[2],
            hairColor: NPC_HAIR_PALETTE[2],
            shirtColor: oppShirt,
            pantsColor: '#0F172A',
        },
        {
            uid: `npc_${oppTeam}_2`,
            name: `${names[3]} (NPC)`,
            team: oppTeam,
            role: 'forward',
            gender: 'laki-laki',
            skinColor: NPC_SKIN_PALETTE[3],
            hairColor: NPC_HAIR_PALETTE[3],
            shirtColor: oppShirt,
            pantsColor: '#0F172A',
        },
    ];
}
function computeMinigameReward(params) {
    const { kind, mode, hasNpcOpponents = false, uid, participantTeam, scoreA, scoreB, raceStandings, } = params;
    const isCompetitiveMatch = mode === 'multiplayer' || hasNpcOpponents;
    if (kind === 'balap_motor') {
        const ordered = [...(raceStandings ?? [])].sort((left, right) => {
            if (left.finishedAtMs != null && right.finishedAtMs != null) {
                return left.finishedAtMs - right.finishedAtMs;
            }
            if (left.finishedAtMs != null)
                return -1;
            if (right.finishedAtMs != null)
                return 1;
            if (left.lap !== right.lap)
                return right.lap - left.lap;
            return right.checkpoint - left.checkpoint;
        });
        const idx = ordered.findIndex((p) => p.uid === uid);
        const rank = idx >= 0 ? idx + 1 : 1;
        const total = Math.max(1, ordered.length);
        const isFinished = idx >= 0 && ordered[idx].finishedAtMs != null;
        if (!isCompetitiveMatch) {
            return {
                moneyReward: isFinished ? 12_000 : 4_000,
                moodGain: isFinished ? 12 : 5,
                fisikGain: isFinished ? 1.0 : 0.3,
                placementLabel: isFinished ? 'Latihan Sirkuit Tuntas' : 'Latihan Sirkuit',
                isWinner: isFinished,
            };
        }
        if (rank === 1 && total > 1) {
            return {
                moneyReward: 32_000,
                moodGain: 18,
                fisikGain: 1.5,
                placementLabel: hasNpcOpponents ? 'Juara 1 vs Pembalap NPC' : 'Juara 1 Balap Motor',
                isWinner: true,
            };
        }
        if (rank === 2 && total >= 3) {
            return {
                moneyReward: 20_000,
                moodGain: 12,
                fisikGain: 1.0,
                placementLabel: hasNpcOpponents ? 'Juara 2 vs Pembalap NPC' : 'Juara 2 Balap Motor',
                isWinner: false,
            };
        }
        return {
            moneyReward: isFinished ? 12_000 : 6_000,
            moodGain: 8,
            fisikGain: 0.7,
            placementLabel: `Peringkat ${rank} dari ${total}`,
            isWinner: false,
        };
    }
    // Team sport (futsal / basket)
    if (!isCompetitiveMatch) {
        const totalScore = scoreA + scoreB;
        return {
            moneyReward: totalScore > 0 ? 10_000 : 5_000,
            moodGain: 10,
            fisikGain: 1.0,
            placementLabel: 'Latihan Solo Selesai',
            isWinner: totalScore > 0,
        };
    }
    const myScore = participantTeam === 'a' ? scoreA : scoreB;
    const oppScore = participantTeam === 'a' ? scoreB : scoreA;
    const vsSuffix = hasNpcOpponents ? ' vs NPC' : '';
    if (myScore > oppScore) {
        return {
            moneyReward: 25_000,
            moodGain: 16,
            fisikGain: 1.5,
            placementLabel: `Menang${vsSuffix} (${scoreA} - ${scoreB})`,
            isWinner: true,
        };
    }
    if (myScore === oppScore) {
        return {
            moneyReward: 14_000,
            moodGain: 11,
            fisikGain: 1.0,
            placementLabel: `Seri${vsSuffix} (${scoreA} - ${scoreB})`,
            isWinner: false,
        };
    }
    return {
        moneyReward: 9_000,
        moodGain: 7,
        fisikGain: 0.8,
        placementLabel: `Partisipasi${vsSuffix} (${scoreA} - ${scoreB})`,
        isWinner: false,
    };
}
exports.MINIGAME_ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateMinigameRoomCode(length = 6) {
    const targetLen = Math.max(4, Math.min(12, Math.round(length)));
    const chars = [];
    const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
        const buf = new Uint32Array(targetLen);
        cryptoObj.getRandomValues(buf);
        for (let i = 0; i < targetLen; i += 1) {
            chars.push(exports.MINIGAME_ROOM_CODE_ALPHABET[buf[i] % exports.MINIGAME_ROOM_CODE_ALPHABET.length]);
        }
        return chars.join('');
    }
    for (let i = 0; i < targetLen; i += 1) {
        const idx = Math.floor(Math.random() * exports.MINIGAME_ROOM_CODE_ALPHABET.length);
        chars.push(exports.MINIGAME_ROOM_CODE_ALPHABET[idx]);
    }
    return chars.join('');
}
function extractRoomJoinToken(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed)
        return '';
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?room=') || trimmed.includes('&room=')) {
        try {
            const normalized = /^https?:\/\//i.test(trimmed)
                ? trimmed
                : `https://example.invalid/${trimmed.replace(/^\/+/, '')}`;
            const parsed = new URL(normalized);
            const param = parsed.searchParams.get('room');
            if (param && param.trim().length > 0) {
                return param.trim();
            }
        }
        catch {
            const match = trimmed.match(/[?&]room=([^&#]+)/i);
            if (match?.[1]) {
                try {
                    return decodeURIComponent(match[1]).trim();
                }
                catch {
                    return match[1].trim();
                }
            }
        }
    }
    return trimmed;
}
function isShortRoomCode(token) {
    const clean = String(token || '').trim().toUpperCase();
    return /^[A-Z0-9]{4,12}$/.test(clean) && !clean.startsWith('MG_');
}
function getEffectiveRoomCode(room) {
    const code = typeof room.roomCode === 'string' ? room.roomCode.trim().toUpperCase() : '';
    if (/^[A-Z0-9]{4,12}$/.test(code))
        return code;
    return room.id;
}
function buildMinigameInviteUrl(origin, codeOrId) {
    const base = String(origin || '').replace(/\/+$/, '');
    const token = String(codeOrId || '').trim();
    if (!base)
        return `/?room=${encodeURIComponent(token)}`;
    return `${base}/?room=${encodeURIComponent(token)}`;
}
//# sourceMappingURL=minigamesMultiplayer.js.map