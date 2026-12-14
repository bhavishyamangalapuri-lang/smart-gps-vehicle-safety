import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { isSupabaseConfigured, supabaseAdmin } from './supabaseClient.js';
import {
  addAuditLog,
  addNotification,
  classifyHazardSeverity,
  haversineMeters,
  store,
} from './store.js';
import type {
  AccidentAlert,
  FamilyPermission,
  FamilyShare,
  HazardSeverity,
  HazardType,
  ParkingSession,
  RoadHazard,
  SchoolBus,
  TelemetryPoint,
  Vehicle,
} from './types.js';

const PORT = Number(process.env.PORT || 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
app.use(cors({ origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',') }));
app.use(express.json({ limit: '2mb' }));

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(event: string, payload: unknown): void {
  const frame = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(frame);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(
    JSON.stringify({
      event: 'connected',
      payload: { supabaseConnected: isSupabaseConfigured },
      timestamp: new Date().toISOString(),
    })
  );
});

// Health & system status
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'smart-gps-backend',
    supabaseConnected: isSupabaseConfigured,
    wsClients: wss.clients.size,
    timestamp: new Date().toISOString(),
  });
});

// Full bootstrap snapshot
app.get('/api/dashboard/bootstrap', (_req, res) => {
  res.json({
    supabaseConnected: isSupabaseConfigured,
    vehicles: store.vehicles,
    telemetry: store.telemetry.slice(-120),
    hazards: store.hazards,
    emergencyContacts: store.emergencyContacts,
    accidentAlerts: store.accidentAlerts,
    parkingSessions: store.parkingSessions,
    schoolBuses: store.schoolBuses,
    studentAssignments: store.studentAssignments,
    familyShares: store.familyShares,
    accessAuditLogs: store.accessAuditLogs,
    notifications: store.notifications,
  });
});

// ---------------- A. VEHICLES & LIVE GPS TELEMETRY ----------------
app.get('/api/vehicles', (_req, res) => {
  res.json(store.vehicles);
});

app.post('/api/vehicles', async (req, res) => {
  const { name, make, model, plateNumber, deviceId, impactThresholdG } = req.body as Partial<Vehicle>;
  if (!name || !make || !model || !plateNumber) {
    return res.status(400).json({ error: 'name, make, model, and plateNumber are required' });
  }
  const vehicle: Vehicle = {
    id: `veh-${randomUUID().slice(0, 8)}`,
    ownerId: 'user-owner-1',
    name,
    make,
    model,
    plateNumber: plateNumber.toUpperCase(),
    deviceId: deviceId || `TCU-IOT-${Math.floor(1000 + Math.random() * 9000)}`,
    status: 'online',
    impactThresholdG: Number(impactThresholdG) || 3.5,
    lastLat: 17.4295,
    lastLng: 78.4310,
    lastSpeedKmh: 0,
    lastAccuracyM: 4.0,
    lastSeenAt: new Date().toISOString(),
  };
  store.vehicles.push(vehicle);
  broadcast('vehicle_added', vehicle);
  res.status(201).json(vehicle);
});

app.patch('/api/vehicles/:id/status', (req, res) => {
  const vehicle = store.vehicles.find((v) => v.id === req.params.id);
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  const { status, impactThresholdG } = req.body as {
    status?: Vehicle['status'];
    impactThresholdG?: number;
  };
  if (status) vehicle.status = status;
  if (typeof impactThresholdG === 'number' && impactThresholdG >= 1.5 && impactThresholdG <= 10) {
    vehicle.impactThresholdG = impactThresholdG;
  }
  broadcast('vehicle_updated', vehicle);
  res.json(vehicle);
});

app.get('/api/vehicles/:id/telemetry', (req, res) => {
  const points = store.telemetry.filter((t) => t.vehicleId === req.params.id);
  res.json(points.slice(-100));
});

function processTelemetryPoint(
  vehicle: Vehicle,
  input: {
    lat: number;
    lng: number;
    speedKmh?: number;
    headingDeg?: number;
    accuracyM?: number;
    accelX?: number;
    accelY?: number;
    accelZ?: number;
    vibrationRms?: number;
    isOfflineBuffered?: boolean;
    recordedAt?: string;
  }
) {
  const now = new Date().toISOString();
  const accelX = input.accelX ?? 0;
  const accelY = input.accelY ?? 0;
  const accelZ = input.accelZ ?? 9.81;
  const vibrationRms = input.vibrationRms ?? 0.25;

  const point: TelemetryPoint = {
    id: randomUUID(),
    vehicleId: vehicle.id,
    lat: input.lat,
    lng: input.lng,
    speedKmh: input.speedKmh ?? 0,
    headingDeg: input.headingDeg ?? 0,
    accuracyM: input.accuracyM ?? 4.5,
    accelX,
    accelY,
    accelZ,
    vibrationRms,
    isOfflineBuffered: Boolean(input.isOfflineBuffered),
    recordedAt: input.recordedAt || now,
    syncedAt: now,
  };

  store.telemetry.push(point);
  if (store.telemetry.length > 500) store.telemetry.shift();

  // Update vehicle's latest state if this packet is newer or live
  if (!input.isOfflineBuffered || new Date(point.recordedAt) >= new Date(vehicle.lastSeenAt)) {
    vehicle.lastLat = point.lat;
    vehicle.lastLng = point.lng;
    vehicle.lastSpeedKmh = point.speedKmh;
    vehicle.lastAccuracyM = point.accuracyM;
    vehicle.lastSeenAt = point.recordedAt;
    if (vehicle.status === 'offline') vehicle.status = 'online';
  }

  // B. Automatic Road Hazard Detection from Vibration RMS
  let autoHazard: RoadHazard | null = null;
  if (vibrationRms >= 1.35) {
    const nearbyExisting = store.hazards.find(
      (h) => h.active && haversineMeters(h.lat, h.lng, point.lat, point.lng) < 40
    );
    if (nearbyExisting) {
      nearbyExisting.verifiedCount += 1;
      broadcast('hazard_updated', nearbyExisting);
    } else {
      const severity = classifyHazardSeverity(vibrationRms);
      autoHazard = {
        id: `haz-${randomUUID().slice(0, 8)}`,
        reportedBy: `${vehicle.name} Vibration Sensor`,
        vehicleId: vehicle.id,
        hazardType: vibrationRms >= 2.1 ? 'pothole' : 'rough_road',
        severity,
        source: 'sensor',
        vibrationRms,
        lat: point.lat,
        lng: point.lng,
        description: `Auto-detected ${severity} road vibration (${vibrationRms.toFixed(2)}g RMS).`,
        verifiedCount: 1,
        active: true,
        createdAt: now,
      };
      store.hazards.unshift(autoHazard);
      const notif = addNotification({
        category: 'hazard',
        severity: severity === 'critical' || severity === 'high' ? 'warning' : 'info',
        title: `New ${severity.toUpperCase()} Road Hazard Detected`,
        message: `${autoHazard.hazardType.replace('_', ' ')} logged by ${vehicle.name} at ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}.`,
      });
      broadcast('hazard_detected', { hazard: autoHazard, notification: notif });
    }
  }

  // Proximity warning for approaching reported hazards (< 180m)
  const nearbyHazards = store.hazards.filter(
    (h) => h.active && haversineMeters(h.lat, h.lng, point.lat, point.lng) <= 180
  );

  // C. Smart Accident Alert from Impact G-Force (|accel| / 9.81)
  const totalG = Math.hypot(accelX, accelY, accelZ) / 9.81;
  let triggeredAccident: AccidentAlert | null = null;
  if (totalG >= vehicle.impactThresholdG) {
    const countdownSeconds = 15;
    triggeredAccident = {
      id: `acc-${randomUUID().slice(0, 8)}`,
      vehicleId: vehicle.id,
      vehicleName: `${vehicle.name} (${vehicle.plateNumber})`,
      impactG: Number(totalG.toFixed(2)),
      thresholdG: vehicle.impactThresholdG,
      status: 'possible_impact',
      lat: point.lat,
      lng: point.lng,
      countdownSeconds,
      expiresAt: new Date(Date.now() + countdownSeconds * 1000).toISOString(),
      notifiedContacts: [],
      detectedAt: now,
    };
    vehicle.status = 'alert';
    store.accidentAlerts.unshift(triggeredAccident);
    const notif = addNotification({
      category: 'accident',
      severity: 'critical',
      title: 'Possible Impact Detected — Countdown Started',
      message: `${vehicle.name} recorded ${triggeredAccident.impactG}G (threshold ${vehicle.impactThresholdG}G). Confirm safety within ${countdownSeconds}s.`,
    });
    broadcast('accident_alert', { alert: triggeredAccident, notification: notif });
  }

  return { point, autoHazard, nearbyHazards, triggeredAccident };
}

app.post('/api/telemetry', async (req, res) => {
  const { vehicleId, lat, lng, ...rest } = req.body;
  const vehicle = store.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'Valid numeric lat and lng are required' });
  }

  const result = processTelemetryPoint(vehicle, { lat, lng, ...rest });

  if (supabaseAdmin) {
    // Best-effort mirror to Supabase when configured
    supabaseAdmin.from('telemetry_logs').insert({
      vehicle_id: vehicle.id,
      lat: result.point.lat,
      lng: result.point.lng,
      speed_kmh: result.point.speedKmh,
      accuracy_m: result.point.accuracyM,
      vibration_rms: result.point.vibrationRms,
      is_offline_buffered: result.point.isOfflineBuffered,
      recorded_at: result.point.recordedAt,
    });
  }

  broadcast('telemetry_update', {
    vehicle,
    point: result.point,
    nearbyHazards: result.nearbyHazards,
  });

  res.status(201).json(result);
});

// D. Offline GPS History Batch Sync
app.post('/api/telemetry/batch', (req, res) => {
  const { vehicleId, packets } = req.body as {
    vehicleId: string;
    packets: Array<{
      lat: number;
      lng: number;
      speedKmh?: number;
      accuracyM?: number;
      vibrationRms?: number;
      recordedAt: string;
    }>;
  };

  const vehicle = store.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });
  if (!Array.isArray(packets) || packets.length === 0) {
    return res.status(400).json({ error: 'packets array is required' });
  }

  const sorted = [...packets].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  );

  const syncedPoints = sorted.map((pkt) =>
    processTelemetryPoint(vehicle, { ...pkt, isOfflineBuffered: true }).point
  );
  vehicle.status = 'online';

  const notif = addNotification({
    category: 'offline_sync',
    severity: 'info',
    title: 'Offline GPS History Synchronized',
    message: `Uploaded ${syncedPoints.length} locally buffered GPS packet(s) for ${vehicle.name}.`,
  });

  broadcast('offline_synced', { vehicle, count: syncedPoints.length, notification: notif });
  res.status(201).json({ syncedCount: syncedPoints.length, vehicle, syncedPoints });
});

// ---------------- B. SMART ROAD HAZARD DETECTION ----------------
app.get('/api/hazards', (_req, res) => {
  res.json(store.hazards);
});

app.post('/api/hazards', (req, res) => {
  const { hazardType, severity, lat, lng, description, reportedBy, vehicleId } = req.body as {
    hazardType: HazardType;
    severity: HazardSeverity;
    lat: number;
    lng: number;
    description?: string;
    reportedBy?: string;
    vehicleId?: string;
  };

  if (!hazardType || !severity || typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'hazardType, severity, lat, and lng are required' });
  }

  const hazard: RoadHazard = {
    id: `haz-${randomUUID().slice(0, 8)}`,
    reportedBy: reportedBy || 'Authorized Driver',
    vehicleId,
    hazardType,
    severity,
    source: 'manual',
    lat,
    lng,
    description: description || `${hazardType.replace('_', ' ')} reported manually.`,
    verifiedCount: 1,
    active: true,
    createdAt: new Date().toISOString(),
  };

  store.hazards.unshift(hazard);
  const notif = addNotification({
    category: 'hazard',
    severity: severity === 'critical' || severity === 'high' ? 'warning' : 'info',
    title: `Manual Hazard Report (${severity.toUpperCase()})`,
    message: `${hazard.hazardType.replace('_', ' ')} reported at ${lat.toFixed(4)}, ${lng.toFixed(4)}.`,
  });

  broadcast('hazard_detected', { hazard, notification: notif });
  res.status(201).json(hazard);
});

app.patch('/api/hazards/:id/resolve', (req, res) => {
  const hazard = store.hazards.find((h) => h.id === req.params.id);
  if (!hazard) return res.status(404).json({ error: 'Hazard not found' });
  hazard.active = false;
  broadcast('hazard_updated', hazard);
  res.json(hazard);
});

// ---------------- C. SMART ACCIDENT ALERT ----------------
app.get('/api/accidents', (_req, res) => {
  res.json({ alerts: store.accidentAlerts, contacts: store.emergencyContacts });
});

app.post('/api/accidents/contacts', (req, res) => {
  const { name, phone, email, relation } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'name and phone are required' });
  const contact = {
    id: `ec-${randomUUID().slice(0, 8)}`,
    name,
    phone,
    email: email || '',
    relation: relation || 'Emergency Contact',
  };
  store.emergencyContacts.push(contact);
  res.status(201).json(contact);
});

app.post('/api/accidents/:id/confirm', (req, res) => {
  const alert = store.accidentAlerts.find((a) => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Accident alert not found' });
  alert.status = 'confirmed';
  alert.resolvedAt = new Date().toISOString();
  alert.notifiedContacts = store.emergencyContacts.map((c) => `${c.name} (${c.phone})`);

  const notif = addNotification({
    category: 'accident',
    severity: 'critical',
    title: 'CONFIRMED ACCIDENT — Emergency Contacts Notified',
    message: `${alert.vehicleName} confirmed impact at ${alert.lat.toFixed(4)}, ${alert.lng.toFixed(4)}. Dispatched to ${alert.notifiedContacts.length} contact(s).`,
  });

  broadcast('accident_updated', { alert, notification: notif });
  res.json(alert);
});

app.post('/api/accidents/:id/cancel', (req, res) => {
  const alert = store.accidentAlerts.find((a) => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Accident alert not found' });
  alert.status = 'cancelled_false_alarm';
  alert.resolvedAt = new Date().toISOString();
  const vehicle = store.vehicles.find((v) => v.id === alert.vehicleId);
  if (vehicle && vehicle.status === 'alert') vehicle.status = 'online';

  const notif = addNotification({
    category: 'accident',
    severity: 'info',
    title: 'Impact Alert Cancelled (False Alarm)',
    message: `Driver cancelled possible-impact countdown for ${alert.vehicleName}.`,
  });

  broadcast('accident_updated', { alert, vehicle, notification: notif });
  res.json(alert);
});

// ---------------- E. SMART SCHOOL TRANSPORT TRACKING ----------------
app.get('/api/school-transport', (_req, res) => {
  res.json({
    buses: store.schoolBuses,
    assignments: store.studentAssignments,
  });
});

app.post('/api/school-transport/buses', (req, res) => {
  const { busNumber, routeName, driverName } = req.body;
  if (!busNumber || !routeName) {
    return res.status(400).json({ error: 'busNumber and routeName are required' });
  }
  const bus: SchoolBus = {
    id: `bus-${randomUUID().slice(0, 6)}`,
    busNumber,
    routeName,
    driverName: driverName || 'Assigned Driver',
    currentLat: 17.4240,
    currentLng: 78.4260,
    etaMinutes: 12,
    status: 'on_route',
    updatedAt: new Date().toISOString(),
    stops: [
      { id: randomUUID(), stopName: 'Main Gate Pickup', stopOrder: 1, lat: 17.4240, lng: 78.4260 },
      { id: randomUUID(), stopName: 'Campus North Gate', stopOrder: 2, lat: 17.4385, lng: 78.4460 },
    ],
  };
  store.schoolBuses.push(bus);
  broadcast('bus_update', { bus });
  res.status(201).json(bus);
});

app.patch('/api/school-transport/buses/:id', (req, res) => {
  const bus = store.schoolBuses.find((b) => b.id === req.params.id);
  if (!bus) return res.status(404).json({ error: 'Bus not found' });
  const { currentLat, currentLng, etaMinutes, status } = req.body as Partial<SchoolBus>;
  if (typeof currentLat === 'number') bus.currentLat = currentLat;
  if (typeof currentLng === 'number') bus.currentLng = currentLng;
  if (typeof etaMinutes === 'number') bus.etaMinutes = etaMinutes;
  if (status) bus.status = status;
  bus.updatedAt = new Date().toISOString();

  let notification = null;
  if (bus.status === 'arriving' || bus.etaMinutes <= 5) {
    notification = addNotification({
      category: 'school_bus',
      severity: 'info',
      title: `School Bus ${bus.busNumber} Arriving Soon`,
      message: `${bus.busNumber} (${bus.routeName}) is ~${bus.etaMinutes} min away.`,
    });
  }

  broadcast('bus_update', { bus, notification });
  res.json(bus);
});

app.patch('/api/school-transport/students/:id', (req, res) => {
  const student = store.studentAssignments.find((s) => s.id === req.params.id);
  if (!student) return res.status(404).json({ error: 'Student assignment not found' });
  const { pickupStatus } = req.body;
  if (pickupStatus) student.pickupStatus = pickupStatus;
  student.updatedAt = new Date().toISOString();

  const notification = addNotification({
    category: 'school_bus',
    severity: 'info',
    title: 'Student Pickup / Drop-off Updated',
    message: `${student.studentAlias} status changed to ${student.pickupStatus.replace('_', ' ')} at ${student.stopName}.`,
  });

  broadcast('student_status_update', { student, notification });
  res.json(student);
});

// ---------------- F. INTELLIGENT PARKING ASSISTANT ----------------
app.get('/api/parking', (_req, res) => {
  res.json(store.parkingSessions);
});

app.post('/api/parking', (req, res) => {
  const { vehicleId, lat, lng, zoneLabel, reminderMinutes } = req.body as {
    vehicleId: string;
    lat?: number;
    lng?: number;
    zoneLabel?: string;
    reminderMinutes?: number;
  };
  const vehicle = store.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

  // End any active session for this vehicle
  for (const s of store.parkingSessions) {
    if (s.vehicleId === vehicleId && s.active) {
      s.active = false;
      s.endedAt = new Date().toISOString();
    }
  }

  const session: ParkingSession = {
    id: `park-${randomUUID().slice(0, 8)}`,
    vehicleId,
    lat: lat ?? vehicle.lastLat,
    lng: lng ?? vehicle.lastLng,
    zoneLabel: zoneLabel || 'Saved Parking Location',
    parkedAt: new Date().toISOString(),
    reminderAt:
      typeof reminderMinutes === 'number' && reminderMinutes > 0
        ? new Date(Date.now() + reminderMinutes * 60_000).toISOString()
        : undefined,
    reminderSent: false,
    active: true,
  };

  vehicle.status = 'parked';
  store.parkingSessions.unshift(session);
  broadcast('parking_updated', { session, vehicle });
  res.status(201).json(session);
});

app.post('/api/parking/:id/end', (req, res) => {
  const session = store.parkingSessions.find((s) => s.id === req.params.id);
  if (!session) return res.status(404).json({ error: 'Parking session not found' });
  session.active = false;
  session.endedAt = new Date().toISOString();
  const vehicle = store.vehicles.find((v) => v.id === session.vehicleId);
  if (vehicle && vehicle.status === 'parked') vehicle.status = 'online';
  broadcast('parking_updated', { session, vehicle });
  res.json(session);
});

// ---------------- G. PRIVACY-BASED FAMILY TRACKING ----------------
app.get('/api/family-sharing', (_req, res) => {
  res.json({
    shares: store.familyShares,
    auditLogs: store.accessAuditLogs,
  });
});

app.post('/api/family-sharing', (req, res) => {
  const { vehicleId, memberEmail, memberName, permission, expiresInHours, ownerConsentGranted } =
    req.body as {
      vehicleId: string;
      memberEmail: string;
      memberName: string;
      permission: FamilyPermission;
      expiresInHours?: number;
      ownerConsentGranted?: boolean;
    };

  if (!ownerConsentGranted) {
    return res.status(403).json({
      error: 'Covert tracking is prohibited. Explicit vehicle-owner consent is required.',
    });
  }
  if (!vehicleId || !memberEmail || !memberName || !permission) {
    return res
      .status(400)
      .json({ error: 'vehicleId, memberEmail, memberName, and permission are required' });
  }

  const share: FamilyShare = {
    id: `fam-${randomUUID().slice(0, 8)}`,
    vehicleId,
    memberEmail,
    memberName,
    permission,
    ownerConsentGranted: true,
    expiresAt:
      typeof expiresInHours === 'number' && expiresInHours > 0
        ? new Date(Date.now() + expiresInHours * 3600_000).toISOString()
        : undefined,
    createdAt: new Date().toISOString(),
  };

  store.familyShares.unshift(share);
  const audit = addAuditLog(
    vehicleId,
    'owner@autopulse.app',
    'CONSENT_GRANTED',
    `Invited ${memberName} (${memberEmail}) with ${permission} access${
      share.expiresAt ? ` for ${expiresInHours}h` : ''
    }.`
  );

  broadcast('family_access_changed', { share, audit });
  res.status(201).json({ share, audit });
});

app.post('/api/family-sharing/:id/revoke', (req, res) => {
  const share = store.familyShares.find((s) => s.id === req.params.id);
  if (!share) return res.status(404).json({ error: 'Share not found' });
  share.revokedAt = new Date().toISOString();
  const audit = addAuditLog(
    share.vehicleId,
    'owner@autopulse.app',
    'ACCESS_REVOKED',
    `Revoked location sharing for ${share.memberName} (${share.memberEmail}).`
  );
  broadcast('family_access_changed', { share, audit });
  res.json({ share, audit });
});

// ---------------- BACKGROUND PROCESSING WORKER ----------------
setInterval(() => {
  const now = Date.now();

  // 1. Escalate unanswered accident alerts after countdown expires
  for (const alert of store.accidentAlerts) {
    if (alert.status === 'possible_impact' && new Date(alert.expiresAt).getTime() <= now) {
      alert.status = 'escalated_unanswered';
      alert.resolvedAt = new Date().toISOString();
      alert.notifiedContacts = store.emergencyContacts.map((c) => `${c.name} (${c.phone})`);
      const notif = addNotification({
        category: 'accident',
        severity: 'critical',
        title: 'UNANSWERED IMPACT ESCALATED — Contacts Alerted',
        message: `No response from ${alert.vehicleName} after ${alert.countdownSeconds}s. Sent GPS (${alert.lat.toFixed(4)}, ${alert.lng.toFixed(4)}) to emergency contacts.`,
      });
      broadcast('accident_updated', { alert, notification: notif });
    }
  }

  // 2. Check parking reminders
  for (const session of store.parkingSessions) {
    if (
      session.active &&
      !session.reminderSent &&
      session.reminderAt &&
      new Date(session.reminderAt).getTime() <= now
    ) {
      session.reminderSent = true;
      const vehicle = store.vehicles.find((v) => v.id === session.vehicleId);
      const notif = addNotification({
        category: 'parking',
        severity: 'warning',
        title: 'Parking Meter / Duration Reminder',
        message: `${vehicle?.name || 'Vehicle'} parking reminder triggered at ${session.zoneLabel}.`,
      });
      broadcast('parking_reminder', { session, notification: notif });
    }
  }
}, 1000);

server.listen(PORT, () => {
  console.log(`[smart-gps-backend] HTTP + WebSocket server listening on http://localhost:${PORT}`);
  console.log(
    `[smart-gps-backend] Mode: ${isSupabaseConfigured ? 'Supabase PostgreSQL + Realtime' : 'Local Stateful Engine (set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY for cloud DB)'}`
  );
});
