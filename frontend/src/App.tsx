import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bus,
  Car,
  CloudOff,
  CloudUpload,
  Navigation,
  ParkingCircle,
  Pause,
  Play,
  Plus,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiRequest, connectRealtimeSocket } from './lib/api';
import { isSupabaseEnabled } from './lib/supabase';
import { MapPanel } from './components/MapPanel';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import { HazardsAndAccidentView } from './components/HazardsAndAccidentView';
import { SchoolTransportView } from './components/SchoolTransportView';
import { ParkingAndFamilyView } from './components/ParkingAndFamilyView';
import type {
  AccessAuditLog,
  AccidentAlert,
  EmergencyContact,
  FamilyPermission,
  FamilyShare,
  HazardSeverity,
  HazardType,
  OfflineBufferedPacket,
  ParkingSession,
  RoadHazard,
  SchoolBus,
  StudentAssignment,
  SystemNotification,
  TelemetryPoint,
  UserRole,
  Vehicle,
} from './types';

type TabId = 'tracking' | 'hazards' | 'accidents' | 'school' | 'parking' | 'family';

const OFFLINE_STORAGE_KEY = 'smart_gps_offline_buffer_v1';

const PRESET_DESTINATIONS = [
  { label: 'Campus North Gate', lat: 17.4385, lng: 78.4460 },
  { label: 'Expo Convention Plaza', lat: 17.4318, lng: 78.4562 },
  { label: 'Jubilee Hills Checkpost', lat: 17.4286, lng: 78.4126 },
  { label: 'Airport Expressway Hub', lat: 17.3982, lng: 78.4415 },
];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface BootstrapPayload {
  supabaseConnected: boolean;
  vehicles: Vehicle[];
  telemetry: TelemetryPoint[];
  hazards: RoadHazard[];
  emergencyContacts: EmergencyContact[];
  accidentAlerts: AccidentAlert[];
  parkingSessions: ParkingSession[];
  schoolBuses: SchoolBus[];
  studentAssignments: StudentAssignment[];
  familyShares: FamilyShare[];
  accessAuditLogs: AccessAuditLog[];
  notifications: SystemNotification[];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('tracking');
  const [role, setRole] = useState<UserRole>('owner');
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string>('');
  const [wsConnected, setWsConnected] = useState(false);
  const [supabaseBackend, setSupabaseBackend] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('veh-1');
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [hazards, setHazards] = useState<RoadHazard[]>([]);
  const [nearbyHazards, setNearbyHazards] = useState<RoadHazard[]>([]);
  const [accidentAlerts, setAccidentAlerts] = useState<AccidentAlert[]>([]);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [parkingSessions, setParkingSessions] = useState<ParkingSession[]>([]);
  const [schoolBuses, setSchoolBuses] = useState<SchoolBus[]>([]);
  const [studentAssignments, setStudentAssignments] = useState<StudentAssignment[]>([]);
  const [familyShares, setFamilyShares] = useState<FamilyShare[]>([]);
  const [auditLogs, setAuditLogs] = useState<AccessAuditLog[]>([]);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);

  const [isDriving, setIsDriving] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineBufferedPacket[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OfflineBufferedPacket[]) : [];
    } catch {
      return [];
    }
  });
  const [pendingMapCoords, setPendingMapCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [walkingOrigin, setWalkingOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [destination, setDestination] = useState<{ label: string; lat: number; lng: number } | null>(
    PRESET_DESTINATIONS[0]
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [newVehName, setNewVehName] = useState('');
  const [newVehMake, setNewVehMake] = useState('');
  const [newVehModel, setNewVehModel] = useState('');
  const [newVehPlate, setNewVehPlate] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // Ignore storage quota errors
    }
  }, [offlineQueue]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapPayload>('/api/dashboard/bootstrap');
      setVehicles(data.vehicles);
      setTelemetry(data.telemetry);
      setHazards(data.hazards);
      setEmergencyContacts(data.emergencyContacts);
      setAccidentAlerts(data.accidentAlerts);
      setParkingSessions(data.parkingSessions);
      setSchoolBuses(data.schoolBuses);
      setStudentAssignments(data.studentAssignments);
      setFamilyShares(data.familyShares);
      setAuditLogs(data.accessAuditLogs);
      setNotifications(data.notifications);
      setSupabaseBackend(data.supabaseConnected);
      setBackendError('');
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Unable to reach backend API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
    const disconnect = connectRealtimeSocket((event, payload) => {
      setWsConnected(true);
      const data = payload as Record<string, unknown>;
      if (event === 'telemetry_update') {
        const v = data.vehicle as Vehicle;
        const p = data.point as TelemetryPoint;
        const near = (data.nearbyHazards as RoadHazard[]) || [];
        setVehicles((prev) => prev.map((x) => (x.id === v.id ? v : x)));
        setTelemetry((prev) => [...prev.slice(-150), p]);
        if (v.id === selectedVehicleId) setNearbyHazards(near);
      } else if (event === 'hazard_detected') {
        const h = data.hazard as RoadHazard;
        const n = data.notification as SystemNotification | undefined;
        setHazards((prev) => (prev.some((x) => x.id === h.id) ? prev : [h, ...prev]));
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      } else if (event === 'hazard_updated') {
        const h = payload as RoadHazard;
        setHazards((prev) => prev.map((x) => (x.id === h.id ? h : x)));
      } else if (event === 'accident_alert') {
        const a = data.alert as AccidentAlert;
        const n = data.notification as SystemNotification | undefined;
        setAccidentAlerts((prev) => [a, ...prev]);
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      } else if (event === 'accident_updated') {
        const a = data.alert as AccidentAlert;
        const v = data.vehicle as Vehicle | undefined;
        const n = data.notification as SystemNotification | undefined;
        setAccidentAlerts((prev) => prev.map((x) => (x.id === a.id ? a : x)));
        if (v) setVehicles((prev) => prev.map((x) => (x.id === v.id ? v : x)));
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      } else if (event === 'bus_update') {
        const bus = data.bus as SchoolBus;
        const n = data.notification as SystemNotification | undefined;
        setSchoolBuses((prev) => {
          const exists = prev.some((b) => b.id === bus.id);
          return exists ? prev.map((b) => (b.id === bus.id ? bus : b)) : [...prev, bus];
        });
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      } else if (event === 'student_status_update') {
        const stu = data.student as StudentAssignment;
        const n = data.notification as SystemNotification | undefined;
        setStudentAssignments((prev) => prev.map((s) => (s.id === stu.id ? stu : s)));
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      } else if (event === 'parking_updated') {
        const session = data.session as ParkingSession;
        const v = data.vehicle as Vehicle | undefined;
        setParkingSessions((prev) => {
          const exists = prev.some((s) => s.id === session.id);
          return exists ? prev.map((s) => (s.id === session.id ? session : s)) : [session, ...prev];
        });
        if (v) setVehicles((prev) => prev.map((x) => (x.id === v.id ? v : x)));
      } else if (event === 'parking_reminder') {
        const n = data.notification as SystemNotification | undefined;
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      } else if (event === 'family_access_changed') {
        const share = data.share as FamilyShare;
        const audit = data.audit as AccessAuditLog;
        setFamilyShares((prev) => {
          const exists = prev.some((s) => s.id === share.id);
          return exists ? prev.map((s) => (s.id === share.id ? share : s)) : [share, ...prev];
        });
        setAuditLogs((prev) => [audit, ...prev]);
      } else if (event === 'offline_synced') {
        const v = data.vehicle as Vehicle;
        const n = data.notification as SystemNotification | undefined;
        setVehicles((prev) => prev.map((x) => (x.id === v.id ? v : x)));
        if (n) setNotifications((prev) => [n, ...prev.slice(0, 29)]);
      }
    });
    return disconnect;
  }, [selectedVehicleId, loadBootstrap]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0],
    [vehicles, selectedVehicleId]
  );

  const sendLiveStep = useCallback(async () => {
    if (!selectedVehicle) return;
    const dLat = (Math.random() - 0.35) * 0.0022;
    const dLng = (Math.random() - 0.35) * 0.0022;
    const nextLat = Number((selectedVehicle.lastLat + dLat).toFixed(5));
    const nextLng = Number((selectedVehicle.lastLng + dLng).toFixed(5));
    const speedKmh = Math.round(28 + Math.random() * 34);
    const accuracyM = isOfflineMode ? 12 : Number((3 + Math.random() * 3).toFixed(1));
    const vibrationRms = Number((0.18 + Math.random() * 0.65).toFixed(2));
    const recordedAt = new Date().toISOString();

    if (isOfflineMode) {
      const pkt: OfflineBufferedPacket = {
        id: `buf-${Date.now()}`,
        vehicleId: selectedVehicle.id,
        lat: nextLat,
        lng: nextLng,
        speedKmh,
        accuracyM,
        vibrationRms,
        recordedAt,
      };
      setOfflineQueue((prev) => [...prev, pkt]);
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === selectedVehicle.id
            ? { ...v, status: 'offline', lastLat: nextLat, lastLng: nextLng, lastSpeedKmh: speedKmh }
            : v
        )
      );
      return;
    }

    await apiRequest('/api/telemetry', {
      method: 'POST',
      body: JSON.stringify({
        vehicleId: selectedVehicle.id,
        lat: nextLat,
        lng: nextLng,
        speedKmh,
        accuracyM,
        vibrationRms,
        recordedAt,
      }),
    });
  }, [selectedVehicle, isOfflineMode]);

  useEffect(() => {
    if (!isDriving) return;
    const id = window.setInterval(() => {
      sendLiveStep().catch(() => {});
    }, 2200);
    return () => window.clearInterval(id);
  }, [isDriving, sendLiveStep]);

  const handleToggleOffline = async () => {
    if (!selectedVehicle) return;
    if (!isOfflineMode) {
      setIsOfflineMode(true);
      await apiRequest(`/api/vehicles/${selectedVehicle.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'offline' }),
      });
    } else {
      setIsOfflineMode(false);
      if (offlineQueue.length > 0) {
        const vehiclePackets = offlineQueue.filter((p) => p.vehicleId === selectedVehicle.id);
        if (vehiclePackets.length > 0) {
          await apiRequest('/api/telemetry/batch', {
            method: 'POST',
            body: JSON.stringify({ vehicleId: selectedVehicle.id, packets: vehiclePackets }),
          });
          setOfflineQueue((prev) => prev.filter((p) => p.vehicleId !== selectedVehicle.id));
          await loadBootstrap();
        }
      } else {
        await apiRequest(`/api/vehicles/${selectedVehicle.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'online' }),
        });
      }
    }
  };

  const pendingAccident = accidentAlerts.find((a) => a.status === 'possible_impact');
  const pendingRemainingSec = pendingAccident
    ? Math.max(0, Math.ceil((new Date(pendingAccident.expiresAt).getTime() - nowMs) / 1000))
    : 0;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#070E1D] text-slate-300 text-sm">
        Connecting to Smart GPS Vehicle Safety &amp; Road Intelligence System...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#070E1D] text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#070E1D]/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <Navigation className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-white leading-tight">
                Smart GPS Vehicle Safety &amp; Road Intelligence
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Radio
                    className={`w-3 h-3 ${wsConnected ? 'text-emerald-400' : 'text-amber-400'}`}
                  />
                  {wsConnected ? 'WebSocket Live' : 'REST Polling'}
                </span>
                <span>·</span>
                <span>
                  {supabaseBackend || isSupabaseEnabled
                    ? 'Supabase Cloud DB'
                    : 'Local Stateful Engine'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 text-xs">
              <span className="text-slate-400">Role:</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="bg-slate-900 border border-slate-700 text-teal-300 font-semibold rounded-lg px-2.5 py-1.5"
              >
                <option value="owner">Vehicle Owner</option>
                <option value="family">Family Member</option>
                <option value="parent">School Parent</option>
                <option value="driver">Bus / Fleet Driver</option>
                <option value="admin">School / System Admin</option>
              </select>
            </div>

            <div className="relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
              <Bell className="w-4 h-4 text-teal-400" />
              <span className="font-mono">{notifications.length}</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="border-t border-slate-800/80 bg-[#0B1426]">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto py-1.5">
            {(
              [
                { id: 'tracking', label: 'Live GPS & Offline Sync', icon: Activity },
                { id: 'hazards', label: 'Road Hazards', icon: AlertTriangle },
                { id: 'accidents', label: 'Accident Alerts', icon: ShieldAlert },
                { id: 'school', label: 'School Transport', icon: Bus },
                { id: 'parking', label: 'Parking Assistant', icon: ParkingCircle },
                { id: 'family', label: 'Family Privacy', icon: Users },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {backendError && (
          <div className="bg-red-950/60 border border-red-500/60 rounded-xl p-4 text-xs text-red-200">
            Backend connection notice: {backendError}. Start the Express server in{' '}
            <code>backend/</code> on port 4000.
          </div>
        )}

        {/* Global Possible-Impact Countdown Banner */}
        {pendingAccident && (
          <div className="bg-red-950/80 border-2 border-red-500 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-white">
                  POSSIBLE IMPACT DETECTED — {pendingAccident.vehicleName} (
                  {pendingAccident.impactG}G)
                </div>
                <div className="text-xs text-red-200 mt-0.5">
                  Auto-escalating to registered emergency contacts in{' '}
                  <strong className="font-mono text-base text-amber-300">
                    {pendingRemainingSec}s
                  </strong>{' '}
                  at GPS ({pendingAccident.lat.toFixed(5)}, {pendingAccident.lng.toFixed(5)}).
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => apiRequest(`/api/accidents/${pendingAccident.id}/cancel`, { method: 'POST' })}
                className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
              >
                I&apos;m Safe (Cancel)
              </button>
              <button
                type="button"
                onClick={() => apiRequest(`/api/accidents/${pendingAccident.id}/confirm`, { method: 'POST' })}
                className="px-3.5 py-2 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg cursor-pointer"
              >
                Confirm Accident
              </button>
            </div>
          </div>
        )}

        {/* Vehicle Control Bar + Interactive Leaflet Map */}
        {selectedVehicle && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-8 space-y-3">
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Car className="w-4 h-4 text-teal-400" />
                  <select
                    value={selectedVehicle.id}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className="bg-slate-950 border border-slate-700 text-white text-xs font-semibold rounded-lg px-3 py-1.5"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.plateNumber}) — {v.status.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowAddVehicle((s) => !s)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Vehicle
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsDriving((d) => !d)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      isDriving
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {isDriving ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isDriving ? 'Pause Telemetry' : 'Start Live Drive'}
                  </button>

                  <button
                    type="button"
                    onClick={() => sendLiveStep()}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
                  >
                    Step GPS
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleOffline}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                      isOfflineMode
                        ? 'bg-red-600 hover:bg-red-500 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-teal-300'
                    }`}
                  >
                    {isOfflineMode ? (
                      <>
                        <CloudUpload className="w-3.5 h-3.5" /> Reconnect &amp; Sync ({offlineQueue.length})
                      </>
                    ) : (
                      <>
                        <CloudOff className="w-3.5 h-3.5" /> Simulate Offline
                      </>
                    )}
                  </button>
                </div>
              </div>

              {showAddVehicle && (
                <form
                  className="bg-slate-900 border border-slate-700 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-5 gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newVehName || !newVehMake || !newVehModel || !newVehPlate) return;
                    const created = await apiRequest<Vehicle>('/api/vehicles', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: newVehName,
                        make: newVehMake,
                        model: newVehModel,
                        plateNumber: newVehPlate,
                      }),
                    });
                    setVehicles((prev) => [...prev, created]);
                    setSelectedVehicleId(created.id);
                    setShowAddVehicle(false);
                    setNewVehName('');
                    setNewVehMake('');
                    setNewVehModel('');
                    setNewVehPlate('');
                  }}
                >
                  <input
                    placeholder="Vehicle Name"
                    value={newVehName}
                    onChange={(e) => setNewVehName(e.target.value)}
                    className="bg-slate-950 border border-slate-700 text-xs rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    placeholder="Make"
                    value={newVehMake}
                    onChange={(e) => setNewVehMake(e.target.value)}
                    className="bg-slate-950 border border-slate-700 text-xs rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    placeholder="Model"
                    value={newVehModel}
                    onChange={(e) => setNewVehModel(e.target.value)}
                    className="bg-slate-950 border border-slate-700 text-xs rounded-lg px-2.5 py-1.5 text-white"
                  />
                  <input
                    placeholder="Plate No."
                    value={newVehPlate}
                    onChange={(e) => setNewVehPlate(e.target.value)}
                    className="bg-slate-950 border border-slate-700 text-xs rounded-lg px-2.5 py-1.5 text-white uppercase"
                  />
                  <button
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg px-3 py-1.5 cursor-pointer"
                  >
                    Register
                  </button>
                </form>
              )}

              <MapPanel
                vehicles={vehicles}
                selectedVehicleId={selectedVehicle.id}
                telemetry={telemetry}
                hazards={hazards}
                parkingSessions={parkingSessions}
                schoolBuses={schoolBuses}
                showBuses={activeTab === 'school'}
                walkingOrigin={walkingOrigin}
                destination={destination}
                onMapClick={(lat, lng) => setPendingMapCoords({ lat, lng })}
              />

              {/* Live Telemetry & Offline Status Readout */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">Connectivity</div>
                  <div className="text-xs font-semibold mt-1 flex items-center gap-1.5">
                    {isOfflineMode || selectedVehicle.status === 'offline' ? (
                      <>
                        <WifiOff className="w-3.5 h-3.5 text-red-400" />
                        <span className="text-red-300">Offline ({offlineQueue.length} buffered)</span>
                      </>
                    ) : (
                      <>
                        <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Online</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">Coordinates</div>
                  <div className="text-xs font-mono text-white mt-1">
                    {selectedVehicle.lastLat.toFixed(4)}, {selectedVehicle.lastLng.toFixed(4)}
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">Speed</div>
                  <div className="text-sm font-mono font-bold text-white mt-0.5">
                    {selectedVehicle.lastSpeedKmh} km/h
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">GPS Accuracy</div>
                  <div className="text-sm font-mono font-bold text-teal-300 mt-0.5">
                    ±{selectedVehicle.lastAccuracyM} m
                  </div>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                  <div className="text-[11px] text-slate-400">Last Updated</div>
                  <div className="text-xs font-mono text-slate-200 mt-1">
                    {new Date(selectedVehicle.lastSeenAt).toLocaleTimeString()}
                  </div>
                </div>
              </div>

              {/* Live Route ETA Calculator */}
              {(() => {
                const distKm = destination
                  ? haversineKm(
                      selectedVehicle.lastLat,
                      selectedVehicle.lastLng,
                      destination.lat,
                      destination.lng
                    )
                  : 0;
                const effectiveSpeed =
                  selectedVehicle.lastSpeedKmh > 5 ? selectedVehicle.lastSpeedKmh : 35;
                const etaMin = destination ? Math.max(1, Math.round((distKm / effectiveSpeed) * 60)) : 0;
                const arrivalTime = destination
                  ? new Date(nowMs + etaMin * 60_000).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '--';

                return (
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-semibold text-purple-300">Route ETA:</span>
                      <select
                        value={destination?.label ?? ''}
                        onChange={(e) => {
                          const found = PRESET_DESTINATIONS.find((d) => d.label === e.target.value);
                          setDestination(found ?? null);
                        }}
                        className="bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-1.5"
                      >
                        <option value="">No destination</option>
                        {PRESET_DESTINATIONS.map((d) => (
                          <option key={d.label} value={d.label}>
                            {d.label}
                          </option>
                        ))}
                        {destination &&
                          !PRESET_DESTINATIONS.some((d) => d.label === destination.label) && (
                            <option value={destination.label}>{destination.label}</option>
                          )}
                      </select>
                      {pendingMapCoords && (
                        <button
                          type="button"
                          onClick={() =>
                            setDestination({
                              label: `Map Pin (${pendingMapCoords.lat.toFixed(4)}, ${pendingMapCoords.lng.toFixed(4)})`,
                              lat: pendingMapCoords.lat,
                              lng: pendingMapCoords.lng,
                            })
                          }
                          className="px-2.5 py-1.5 text-[11px] font-medium bg-purple-600/20 border border-purple-500/40 text-purple-200 hover:bg-purple-600/30 rounded-lg cursor-pointer"
                        >
                          Use Map Click as Destination
                        </button>
                      )}
                    </div>

                    {destination && (
                      <div className="flex items-center gap-4 text-xs font-mono">
                        <span className="text-slate-300">
                          Distance: <strong className="text-white">{distKm.toFixed(2)} km</strong>
                        </span>
                        <span className="text-purple-300">
                          ETA: <strong>{etaMin} min</strong> ({arrivalTime})
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Right Rail: Live Notifications & Safety Feed */}
            <div className="xl:col-span-4 bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-400" />
                  Real-Time Safety &amp; Alert Feed
                </h3>
                <span className="text-[11px] text-slate-400">Live WebSocket</span>
              </div>
              <div className="space-y-2.5 max-h-[470px] overflow-y-auto pr-1">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      n.severity === 'critical'
                        ? 'bg-red-950/40 border-red-500/50'
                        : n.severity === 'warning'
                          ? 'bg-amber-950/30 border-amber-500/40'
                          : 'bg-slate-950 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{n.title}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(n.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Active Feature Module Section */}
        {activeTab === 'tracking' && selectedVehicle && (
          <AnalyticsPanel
            telemetry={telemetry}
            hazards={hazards}
            selectedVehicleId={selectedVehicle.id}
          />
        )}

        {(activeTab === 'hazards' || activeTab === 'accidents') && selectedVehicle && (
          <HazardsAndAccidentView
            mode={activeTab}
            selectedVehicle={selectedVehicle}
            hazards={hazards}
            nearbyHazards={nearbyHazards}
            accidentAlerts={accidentAlerts}
            emergencyContacts={emergencyContacts}
            pendingCoords={pendingMapCoords}
            onReportHazard={async (payload) => {
              await apiRequest('/api/hazards', {
                method: 'POST',
                body: JSON.stringify({ ...payload, vehicleId: selectedVehicle.id }),
              });
              setPendingMapCoords(null);
            }}
            onResolveHazard={async (id) => {
              await apiRequest(`/api/hazards/${id}/resolve`, { method: 'PATCH' });
            }}
            onSimulateVibrationSpike={async (vibrationRms) => {
              await apiRequest('/api/telemetry', {
                method: 'POST',
                body: JSON.stringify({
                  vehicleId: selectedVehicle.id,
                  lat: selectedVehicle.lastLat,
                  lng: selectedVehicle.lastLng,
                  speedKmh: selectedVehicle.lastSpeedKmh || 38,
                  vibrationRms,
                }),
              });
            }}
            onUpdateImpactThreshold={async (impactThresholdG) => {
              const updated = await apiRequest<Vehicle>(
                `/api/vehicles/${selectedVehicle.id}/status`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({ impactThresholdG }),
                }
              );
              setVehicles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
            }}
            onSimulateImpact={async (impactG) => {
              await apiRequest('/api/telemetry', {
                method: 'POST',
                body: JSON.stringify({
                  vehicleId: selectedVehicle.id,
                  lat: selectedVehicle.lastLat,
                  lng: selectedVehicle.lastLng,
                  speedKmh: 0,
                  accelX: impactG * 9.81,
                  accelY: 0,
                  accelZ: 0,
                  vibrationRms: 2.9,
                }),
              });
            }}
            onConfirmAccident={async (id) => {
              await apiRequest(`/api/accidents/${id}/confirm`, { method: 'POST' });
            }}
            onCancelAccident={async (id) => {
              await apiRequest(`/api/accidents/${id}/cancel`, { method: 'POST' });
            }}
            onAddEmergencyContact={async (contact) => {
              const created = await apiRequest<EmergencyContact>('/api/accidents/contacts', {
                method: 'POST',
                body: JSON.stringify(contact),
              });
              setEmergencyContacts((prev) => [...prev, created]);
            }}
          />
        )}

        {activeTab === 'school' && (
          <SchoolTransportView
            role={role}
            buses={schoolBuses}
            assignments={studentAssignments}
            onUpdateBus={async (busId, patch) => {
              await apiRequest(`/api/school-transport/buses/${busId}`, {
                method: 'PATCH',
                body: JSON.stringify(patch),
              });
            }}
            onUpdateStudentStatus={async (stuId, pickupStatus) => {
              await apiRequest(`/api/school-transport/students/${stuId}`, {
                method: 'PATCH',
                body: JSON.stringify({ pickupStatus }),
              });
            }}
            onAddBus={async (payload) => {
              await apiRequest('/api/school-transport/buses', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
          />
        )}

        {(activeTab === 'parking' || activeTab === 'family') && selectedVehicle && (
          <ParkingAndFamilyView
            mode={activeTab}
            selectedVehicle={selectedVehicle}
            parkingSessions={parkingSessions}
            walkingOrigin={walkingOrigin}
            onSaveParking={async (payload) => {
              await apiRequest('/api/parking', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onEndParking={async (id) => {
              setWalkingOrigin(null);
              await apiRequest(`/api/parking/${id}/end`, { method: 'POST' });
            }}
            onToggleWalkNav={() => {
              if (walkingOrigin) {
                setWalkingOrigin(null);
              } else {
                const activePin = parkingSessions.find(
                  (s) => s.vehicleId === selectedVehicle.id && s.active
                );
                if (activePin) {
                  setWalkingOrigin({
                    lat: Number((activePin.lat - 0.0028).toFixed(5)),
                    lng: Number((activePin.lng - 0.0025).toFixed(5)),
                  });
                }
              }
            }}
            familyShares={familyShares}
            auditLogs={auditLogs}
            onInviteFamily={async (payload) => {
              await apiRequest('/api/family-sharing', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onRevokeShare={async (id) => {
              await apiRequest(`/api/family-sharing/${id}/revoke`, { method: 'POST' });
            }}
          />
        )}
      </main>
    </div>
  );
}
