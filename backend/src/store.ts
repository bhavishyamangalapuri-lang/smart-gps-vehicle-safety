import { randomUUID } from 'node:crypto';
import type {
  AccessAuditLog,
  AccidentAlert,
  EmergencyContact,
  FamilyShare,
  HazardSeverity,
  HazardType,
  ParkingSession,
  RoadHazard,
  SchoolBus,
  StudentAssignment,
  SystemNotification,
  TelemetryPoint,
  Vehicle,
} from './types.js';

const nowIso = () => new Date().toISOString();
const minutesAgoIso = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function classifyHazardSeverity(vibrationRms: number): HazardSeverity {
  if (vibrationRms >= 2.8) return 'critical';
  if (vibrationRms >= 2.0) return 'high';
  if (vibrationRms >= 1.3) return 'medium';
  return 'low';
}

export const store = {
  vehicles: [
    {
      id: 'veh-1',
      ownerId: 'user-owner-1',
      name: 'Family SUV',
      make: 'Hyundai',
      model: 'Creta SX(O)',
      plateNumber: 'TS 09 EX 4821',
      deviceId: 'TCU-IOT-9081',
      status: 'online',
      impactThresholdG: 3.5,
      lastLat: 17.4295,
      lastLng: 78.4310,
      lastSpeedKmh: 42,
      lastAccuracyM: 3.8,
      lastSeenAt: nowIso(),
    },
    {
      id: 'veh-2',
      ownerId: 'user-owner-1',
      name: 'City EV',
      make: 'Tata',
      model: 'Nexon.ev LR',
      plateNumber: 'KA 01 MG 9034',
      deviceId: 'TCU-IOT-4412',
      status: 'parked',
      impactThresholdG: 3.2,
      lastLat: 17.4392,
      lastLng: 78.4485,
      lastSpeedKmh: 0,
      lastAccuracyM: 4.5,
      lastSeenAt: minutesAgoIso(4),
    },
    {
      id: 'veh-3',
      ownerId: 'user-owner-1',
      name: 'Highway Sedan',
      make: 'Kia',
      model: 'Seltos GTX+',
      plateNumber: 'MH 12 TR 7710',
      deviceId: 'TCU-IOT-3190',
      status: 'online',
      impactThresholdG: 3.8,
      lastLat: 17.4165,
      lastLng: 78.4120,
      lastSpeedKmh: 58,
      lastAccuracyM: 5.2,
      lastSeenAt: nowIso(),
    },
  ] as Vehicle[],

  telemetry: [
    {
      id: randomUUID(),
      vehicleId: 'veh-1',
      lat: 17.4184,
      lng: 78.4148,
      speedKmh: 36,
      headingDeg: 45,
      accuracyM: 4.2,
      accelX: 0.1,
      accelY: 0.05,
      accelZ: 9.81,
      vibrationRms: 0.25,
      isOfflineBuffered: false,
      recordedAt: minutesAgoIso(12),
      syncedAt: minutesAgoIso(12),
    },
    {
      id: randomUUID(),
      vehicleId: 'veh-1',
      lat: 17.4239,
      lng: 78.4221,
      speedKmh: 48,
      headingDeg: 52,
      accuracyM: 4.0,
      accelX: 0.14,
      accelY: 0.08,
      accelZ: 9.85,
      vibrationRms: 0.42,
      isOfflineBuffered: false,
      recordedAt: minutesAgoIso(6),
      syncedAt: minutesAgoIso(6),
    },
    {
      id: randomUUID(),
      vehicleId: 'veh-1',
      lat: 17.4295,
      lng: 78.4310,
      speedKmh: 42,
      headingDeg: 60,
      accuracyM: 3.8,
      accelX: 0.08,
      accelY: 0.04,
      accelZ: 9.81,
      vibrationRms: 0.22,
      isOfflineBuffered: false,
      recordedAt: nowIso(),
      syncedAt: nowIso(),
    },
  ] as TelemetryPoint[],

  hazards: [
    {
      id: 'haz-1',
      reportedBy: 'TCU Vibration Sensor',
      vehicleId: 'veh-1',
      hazardType: 'pothole' as HazardType,
      severity: 'high' as HazardSeverity,
      source: 'sensor' as const,
      vibrationRms: 2.35,
      lat: 17.4328,
      lng: 78.4362,
      description: 'Deep pothole detected on Outer Ring approach lane (2.35g RMS vibration spike).',
      verifiedCount: 4,
      active: true,
      createdAt: minutesAgoIso(45),
    },
    {
      id: 'haz-2',
      reportedBy: 'M. Manasa (Verified Driver)',
      hazardType: 'rough_road' as HazardType,
      severity: 'medium' as HazardSeverity,
      source: 'manual' as const,
      vibrationRms: 1.55,
      lat: 17.4215,
      lng: 78.4240,
      description: 'Uneven milled asphalt surface near Metro Underpass exit.',
      verifiedCount: 2,
      active: true,
      createdAt: minutesAgoIso(110),
    },
    {
      id: 'haz-3',
      reportedBy: 'TCU Vibration Sensor',
      vehicleId: 'veh-3',
      hazardType: 'waterlogging' as HazardType,
      severity: 'critical' as HazardSeverity,
      source: 'manual' as const,
      lat: 17.4148,
      lng: 78.4455,
      description: 'Standing water & submerged curb near Lakefront Boulevard.',
      verifiedCount: 3,
      active: true,
      createdAt: minutesAgoIso(25),
    },
  ] as RoadHazard[],

  emergencyContacts: [
    {
      id: 'ec-1',
      name: 'M. Bhavishya',
      phone: '+91 98480 11223',
      email: 'bhavishya@example.com',
      relation: 'Primary Family Contact',
    },
    {
      id: 'ec-2',
      name: 'Highway Emergency Desk',
      phone: '112',
      email: 'dispatch@emergency.local',
      relation: 'Emergency Services',
    },
  ] as EmergencyContact[],

  accidentAlerts: [
    {
      id: 'acc-hist-1',
      vehicleId: 'veh-3',
      vehicleName: 'Highway Sedan (MH 12 TR 7710)',
      impactG: 3.9,
      thresholdG: 3.8,
      status: 'cancelled_false_alarm',
      lat: 17.4190,
      lng: 78.4165,
      countdownSeconds: 15,
      expiresAt: minutesAgoIso(180),
      notifiedContacts: [],
      detectedAt: minutesAgoIso(181),
      resolvedAt: minutesAgoIso(180),
    },
  ] as AccidentAlert[],

  parkingSessions: [
    {
      id: 'park-1',
      vehicleId: 'veh-2',
      lat: 17.4392,
      lng: 78.4485,
      zoneLabel: 'P2 Mall Parking Deck — Bay B14',
      parkedAt: minutesAgoIso(32),
      reminderAt: new Date(Date.now() + 28 * 60_000).toISOString(),
      reminderSent: false,
      active: true,
    },
  ] as ParkingSession[],

  schoolBuses: [
    {
      id: 'bus-101',
      busNumber: 'SB-101',
      routeName: 'Jubilee Hills → Campus North',
      driverName: 'R. Prakash',
      currentLat: 17.4255,
      currentLng: 78.4260,
      etaMinutes: 7,
      status: 'on_route',
      updatedAt: nowIso(),
      stops: [
        { id: 'st-1', stopName: 'Jubilee Gate 1', stopOrder: 1, lat: 17.4160, lng: 78.4110 },
        { id: 'st-2', stopName: 'Civic Square Stop', stopOrder: 2, lat: 17.4295, lng: 78.4310 },
        { id: 'st-3', stopName: 'Campus North Gate', stopOrder: 3, lat: 17.4385, lng: 78.4460 },
      ],
    },
    {
      id: 'bus-204',
      busNumber: 'SB-204',
      routeName: 'Lakefront → Campus North',
      driverName: 'S. Naresh',
      currentLat: 17.4150,
      currentLng: 78.4440,
      etaMinutes: 14,
      status: 'arriving',
      updatedAt: nowIso(),
      stops: [
        { id: 'st-4', stopName: 'Lakefront East', stopOrder: 1, lat: 17.4130, lng: 78.4480 },
        { id: 'st-5', stopName: 'Expo Plaza Stop', stopOrder: 2, lat: 17.4318, lng: 78.4562 },
        { id: 'st-6', stopName: 'Campus North Gate', stopOrder: 3, lat: 17.4385, lng: 78.4460 },
      ],
    },
  ] as SchoolBus[],

  studentAssignments: [
    {
      id: 'stu-1',
      busId: 'bus-101',
      stopName: 'Civic Square Stop',
      studentAlias: 'Student #A-14 (Grade 6)',
      pickupStatus: 'boarded',
      updatedAt: minutesAgoIso(5),
    },
    {
      id: 'stu-2',
      busId: 'bus-204',
      stopName: 'Expo Plaza Stop',
      studentAlias: 'Student #B-07 (Grade 4)',
      pickupStatus: 'waiting',
      updatedAt: minutesAgoIso(2),
    },
  ] as StudentAssignment[],

  familyShares: [
    {
      id: 'fam-1',
      vehicleId: 'veh-1',
      memberEmail: 'siri.family@example.com',
      memberName: 'M. Siri',
      permission: 'view_live',
      ownerConsentGranted: true,
      expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      createdAt: minutesAgoIso(120),
    },
    {
      id: 'fam-2',
      vehicleId: 'veh-1',
      memberEmail: 'preethi.emergency@example.com',
      memberName: 'M. Preethi',
      permission: 'emergency_only',
      ownerConsentGranted: true,
      createdAt: minutesAgoIso(360),
    },
  ] as FamilyShare[],

  accessAuditLogs: [
    {
      id: 'aud-1',
      vehicleId: 'veh-1',
      actorEmail: 'owner@autopulse.app',
      action: 'CONSENT_GRANTED',
      details: 'Granted 24h temporary live location access to siri.family@example.com (view_live).',
      createdAt: minutesAgoIso(120),
    },
    {
      id: 'aud-2',
      vehicleId: 'veh-1',
      actorEmail: 'siri.family@example.com',
      action: 'VIEWED_LIVE_LOCATION',
      details: 'Viewed live GPS coordinates with explicit owner consent.',
      createdAt: minutesAgoIso(18),
    },
  ] as AccessAuditLog[],

  notifications: [
    {
      id: 'not-1',
      category: 'hazard',
      severity: 'warning',
      title: 'Road Hazard Reported Ahead',
      message: 'High-severity pothole flagged 380m ahead near Outer Ring approach.',
      createdAt: minutesAgoIso(10),
    },
    {
      id: 'not-2',
      category: 'school_bus',
      severity: 'info',
      title: 'School Bus SB-101 Update',
      message: 'Student #A-14 boarded at Civic Square Stop. ETA to Campus: 7 min.',
      createdAt: minutesAgoIso(5),
    },
  ] as SystemNotification[],
};

export function addNotification(
  n: Omit<SystemNotification, 'id' | 'createdAt'>
): SystemNotification {
  const item: SystemNotification = {
    ...n,
    id: randomUUID(),
    createdAt: nowIso(),
  };
  store.notifications.unshift(item);
  if (store.notifications.length > 50) store.notifications.pop();
  return item;
}

export function addAuditLog(
  vehicleId: string,
  actorEmail: string,
  action: string,
  details: string
): AccessAuditLog {
  const entry: AccessAuditLog = {
    id: randomUUID(),
    vehicleId,
    actorEmail,
    action,
    details,
    createdAt: nowIso(),
  };
  store.accessAuditLogs.unshift(entry);
  return entry;
}
