import React, { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  History,
  Navigation,
  ParkingCircle,
  ShieldCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import type {
  AccessAuditLog,
  FamilyPermission,
  FamilyShare,
  ParkingSession,
  Vehicle,
} from '../types';

interface ParkingAndFamilyViewProps {
  mode: 'parking' | 'family';
  selectedVehicle: Vehicle;
  parkingSessions: ParkingSession[];
  walkingOrigin: { lat: number; lng: number } | null;
  onSaveParking: (payload: {
    vehicleId: string;
    zoneLabel: string;
    reminderMinutes?: number;
  }) => Promise<void>;
  onEndParking: (id: string) => Promise<void>;
  onToggleWalkNav: () => void;
  familyShares: FamilyShare[];
  auditLogs: AccessAuditLog[];
  onInviteFamily: (payload: {
    vehicleId: string;
    memberName: string;
    memberEmail: string;
    permission: FamilyPermission;
    expiresInHours?: number;
    ownerConsentGranted: boolean;
  }) => Promise<void>;
  onRevokeShare: (id: string) => Promise<void>;
}

function formatDuration(parkedAtIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(parkedAtIso).getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return hrs > 0 ? `${hrs}h ${mins}m ${secs}s` : `${mins}m ${secs}s`;
}

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const ParkingAndFamilyView: React.FC<ParkingAndFamilyViewProps> = ({
  mode,
  selectedVehicle,
  parkingSessions,
  walkingOrigin,
  onSaveParking,
  onEndParking,
  onToggleWalkNav,
  familyShares,
  auditLogs,
  onInviteFamily,
  onRevokeShare,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [zoneLabel, setZoneLabel] = useState('Level B2 · Pillar 14');
  const [reminderMin, setReminderMin] = useState<number>(30);

  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [permission, setPermission] = useState<FamilyPermission>('view_live');
  const [expiresInHours, setExpiresInHours] = useState<number>(24);
  const [consentChecked, setConsentChecked] = useState<boolean>(true);
  const [consentError, setConsentError] = useState<string>('');

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (mode === 'parking') {
    const activeSession = parkingSessions.find(
      (s) => s.vehicleId === selectedVehicle.id && s.active
    );
    const allActive = parkingSessions.filter((s) => s.active);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ParkingCircle className="w-5 h-5 text-blue-400" />
            <h3 className="text-base font-semibold text-white">
              Intelligent Parking Assistant
            </h3>
          </div>

          {activeSession ? (
            <div className="bg-slate-950 border border-blue-500/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-300 uppercase">
                  Active Parking Pin
                </span>
                <span className="text-xs font-mono text-teal-300 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDuration(activeSession.parkedAt, nowMs)}
                </span>
              </div>
              <div className="text-sm font-semibold text-white">{activeSession.zoneLabel}</div>
              <div className="text-xs font-mono text-slate-400">
                {activeSession.lat.toFixed(5)}, {activeSession.lng.toFixed(5)}
              </div>

              {walkingOrigin && (
                <div className="text-xs text-blue-200 bg-blue-950/50 border border-blue-500/30 rounded-lg p-2.5">
                  Walking route active on map · Distance:{' '}
                  <strong>
                    {distanceMeters(
                      walkingOrigin.lat,
                      walkingOrigin.lng,
                      activeSession.lat,
                      activeSession.lng
                    )}{' '}
                    m
                  </strong>{' '}
                  (~
                  {Math.max(
                    1,
                    Math.round(
                      distanceMeters(
                        walkingOrigin.lat,
                        walkingOrigin.lng,
                        activeSession.lat,
                        activeSession.lng
                      ) / 75
                    )
                  )}{' '}
                  min walk)
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleWalkNav}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  {walkingOrigin ? 'Hide Walking Route' : 'Navigate Back to Car'}
                </button>
                <button
                  type="button"
                  onClick={() => onEndParking(activeSession.id)}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
                >
                  End Parking
                </button>
              </div>
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveParking({
                  vehicleId: selectedVehicle.id,
                  zoneLabel,
                  reminderMinutes: reminderMin,
                });
              }}
            >
              <p className="text-xs text-slate-400">
                Save {selectedVehicle.name}&apos;s current GPS coordinates as your parked location
                with an optional meter/time reminder.
              </p>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Zone / Bay Note</label>
                <input
                  type="text"
                  value={zoneLabel}
                  onChange={(e) => setZoneLabel(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Parking Reminder (minutes, 0 = none)
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={reminderMin}
                  onChange={(e) => setReminderMin(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2 font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Current Parking Location
              </button>
            </form>
          )}
        </div>

        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-white">
            Parking History &amp; Active Pins ({allActive.length} active)
          </h3>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {parkingSessions.map((s) => (
              <div
                key={s.id}
                className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-semibold text-white">{s.zoneLabel}</div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {s.lat.toFixed(5)}, {s.lng.toFixed(5)} · Parked{' '}
                    {new Date(s.parkedAt).toLocaleTimeString()}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                    s.active
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {s.active ? formatDuration(s.parkedAt, nowMs) : 'Ended'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Privacy-Based Family Tracking Mode
  const vehicleShares = familyShares.filter((s) => s.vehicleId === selectedVehicle.id);
  const vehicleLogs = auditLogs.filter((l) => l.vehicleId === selectedVehicle.id);

  return (
    <div className="space-y-5">
      <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-emerald-100 leading-relaxed">
          <strong>Zero Covert Tracking Policy:</strong> Location sharing strictly requires explicit
          vehicle-owner authorization, displays all active viewers transparently, supports temporary
          expiration, and logs every access event.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setConsentError('');
            if (!consentChecked) {
              setConsentError('Explicit owner consent is mandatory. Covert tracking is blocked.');
              return;
            }
            if (!memberName || !memberEmail) return;
            await onInviteFamily({
              vehicleId: selectedVehicle.id,
              memberName,
              memberEmail,
              permission,
              expiresInHours: expiresInHours > 0 ? expiresInHours : undefined,
              ownerConsentGranted: true,
            });
            setMemberName('');
            setMemberEmail('');
          }}
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-400" />
            <h3 className="text-base font-semibold text-white">
              Invite Family Member ({selectedVehicle.name})
            </h3>
          </div>

          <input
            type="text"
            placeholder="Family Member Name"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
          />
          <input
            type="email"
            placeholder="Email Address"
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Permission Scope</label>
              <select
                value={permission}
                onChange={(e) => setPermission(e.target.value as FamilyPermission)}
                className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-2"
              >
                <option value="view_live">Live Location Only</option>
                <option value="view_history">Live + Trip History</option>
                <option value="emergency_only">Emergency SOS Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Temporary Share (hrs, 0=ongoing)
              </label>
              <input
                type="number"
                min={0}
                max={720}
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-2 font-mono"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="accent-teal-400 mt-0.5"
            />
            <span>
              I am the authorized vehicle owner and explicitly consent to transparent location
              sharing.
            </span>
          </label>

          {consentError && (
            <div className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2">
              {consentError}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Grant Transparent Access
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-teal-400" />
              <h3 className="text-sm font-semibold text-white">
                Authorized Users ({vehicleShares.filter((s) => !s.revokedAt).length} active)
              </h3>
            </div>
            <div className="space-y-2">
              {vehicleShares.map((s) => (
                <div
                  key={s.id}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                    s.revokedAt
                      ? 'bg-slate-950/40 border-slate-800/60 opacity-55'
                      : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {s.memberName}{' '}
                      <span className="text-slate-400 font-normal">({s.memberEmail})</span>
                    </div>
                    <div className="text-[11px] text-teal-300 mt-0.5">
                      {s.permission.replace('_', ' ')} ·{' '}
                      {s.expiresAt
                        ? `Expires ${new Date(s.expiresAt).toLocaleString()}`
                        : 'Ongoing until revoked'}
                    </div>
                  </div>

                  {!s.revokedAt ? (
                    <button
                      type="button"
                      onClick={() => onRevokeShare(s.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 rounded-lg cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" /> Revoke
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500">Revoked</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-semibold text-white">Access History &amp; Audit Log</h3>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {vehicleLogs.map((log) => (
                <div
                  key={log.id}
                  className="text-xs bg-slate-950 border border-slate-800 rounded-lg px-3 py-2"
                >
                  <div className="flex justify-between text-[11px] font-mono text-slate-400">
                    <span className="text-teal-300">{log.action}</span>
                    <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <div className="text-slate-200 mt-0.5">{log.details}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
