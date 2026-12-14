export type UserRole = 'owner' | 'family' | 'parent' | 'driver' | 'admin';

export type VehicleStatus = 'online' | 'offline' | 'parked' | 'alert';

export type HazardType =
  | 'pothole'
  | 'rough_road'
  | 'speed_bump'
  | 'waterlogging'
  | 'debris'
  | 'construction';

export type HazardSeverity = 'low' | 'medium' | 'high' | 'critical';

export type AccidentStatus =
  | 'possible_impact'
  | 'confirmed'
  | 'cancelled_false_alarm'
  | 'escalated_unanswered';

export interface Vehicle {
  id: string;
  ownerId: string;
  name: string;
  make: string;
  model: string;
  plateNumber: string;
  deviceId: string;
  status: VehicleStatus;
  impactThresholdG: number;
  lastLat: number;
  lastLng: number;
  lastSpeedKmh: number;
  lastAccuracyM: number;
  lastSeenAt: string;
}

export interface TelemetryPoint {
  id: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  headingDeg: number;
  accuracyM: number;
  accelX: number;
  accelY: number;
  accelZ: number;
  vibrationRms: number;
  isOfflineBuffered: boolean;
  recordedAt: string;
  syncedAt: string;
}

export interface RoadHazard {
  id: string;
  reportedBy: string;
  vehicleId?: string;
  hazardType: HazardType;
  severity: HazardSeverity;
  source: 'sensor' | 'manual';
  vibrationRms?: number;
  lat: number;
  lng: number;
  description: string;
  verifiedCount: number;
  active: boolean;
  createdAt: string;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  email: string;
  relation: string;
}

export interface AccidentAlert {
  id: string;
  vehicleId: string;
  vehicleName: string;
  impactG: number;
  thresholdG: number;
  status: AccidentStatus;
  lat: number;
  lng: number;
  countdownSeconds: number;
  expiresAt: string;
  notifiedContacts: string[];
  detectedAt: string;
  resolvedAt?: string;
}

export interface ParkingSession {
  id: string;
  vehicleId: string;
  lat: number;
  lng: number;
  zoneLabel: string;
  parkedAt: string;
  reminderAt?: string;
  reminderSent: boolean;
  active: boolean;
  endedAt?: string;
}

export interface BusStop {
  id: string;
  stopName: string;
  stopOrder: number;
  lat: number;
  lng: number;
}

export interface SchoolBus {
  id: string;
  busNumber: string;
  routeName: string;
  driverName: string;
  currentLat: number;
  currentLng: number;
  etaMinutes: number;
  status: 'idle' | 'on_route' | 'arriving' | 'completed' | 'delayed';
  stops: BusStop[];
  updatedAt: string;
}

export interface StudentAssignment {
  id: string;
  busId: string;
  stopName: string;
  studentAlias: string;
  pickupStatus: 'waiting' | 'boarded' | 'dropped_off' | 'absent';
  updatedAt: string;
}

export type FamilyPermission = 'view_live' | 'view_history' | 'emergency_only';

export interface FamilyShare {
  id: string;
  vehicleId: string;
  memberEmail: string;
  memberName: string;
  permission: FamilyPermission;
  ownerConsentGranted: boolean;
  expiresAt?: string;
  revokedAt?: string;
  createdAt: string;
}

export interface AccessAuditLog {
  id: string;
  vehicleId: string;
  actorEmail: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface SystemNotification {
  id: string;
  category: 'hazard' | 'accident' | 'school_bus' | 'parking' | 'offline_sync' | 'privacy';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  createdAt: string;
}

export interface OfflineBufferedPacket {
  id: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  accuracyM: number;
  vibrationRms: number;
  recordedAt: string;
}
