import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PhoneCall,
  Plus,
  ShieldAlert,
  Sliders,
  Zap,
} from 'lucide-react';
import type {
  AccidentAlert,
  EmergencyContact,
  HazardSeverity,
  HazardType,
  RoadHazard,
  Vehicle,
} from '../types';

interface HazardsAndAccidentViewProps {
  mode: 'hazards' | 'accidents';
  selectedVehicle: Vehicle;
  hazards: RoadHazard[];
  nearbyHazards: RoadHazard[];
  accidentAlerts: AccidentAlert[];
  emergencyContacts: EmergencyContact[];
  pendingCoords: { lat: number; lng: number } | null;
  onReportHazard: (payload: {
    hazardType: HazardType;
    severity: HazardSeverity;
    lat: number;
    lng: number;
    description: string;
  }) => Promise<void>;
  onResolveHazard: (id: string) => Promise<void>;
  onSimulateVibrationSpike: (rms: number) => Promise<void>;
  onUpdateImpactThreshold: (thresholdG: number) => Promise<void>;
  onSimulateImpact: (impactG: number) => Promise<void>;
  onConfirmAccident: (id: string) => Promise<void>;
  onCancelAccident: (id: string) => Promise<void>;
  onAddEmergencyContact: (c: {
    name: string;
    phone: string;
    email: string;
    relation: string;
  }) => Promise<void>;
}

const SEVERITY_BADGE: Record<HazardSeverity, string> = {
  low: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  medium: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
  high: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  critical: 'bg-red-500/20 text-red-300 border-red-500/40',
};

export const HazardsAndAccidentView: React.FC<HazardsAndAccidentViewProps> = ({
  mode,
  selectedVehicle,
  hazards,
  nearbyHazards,
  accidentAlerts,
  emergencyContacts,
  pendingCoords,
  onReportHazard,
  onResolveHazard,
  onSimulateVibrationSpike,
  onUpdateImpactThreshold,
  onSimulateImpact,
  onConfirmAccident,
  onCancelAccident,
  onAddEmergencyContact,
}) => {
  const [hazardType, setHazardType] = useState<HazardType>('pothole');
  const [severity, setSeverity] = useState<HazardSeverity>('high');
  const [description, setDescription] = useState('');
  const [thresholdG, setThresholdG] = useState<number>(selectedVehicle.impactThresholdG);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactRelation, setContactRelation] = useState('Family');

  if (mode === 'hazards') {
    const lat = pendingCoords?.lat ?? selectedVehicle.lastLat;
    const lng = pendingCoords?.lng ?? selectedVehicle.lastLng;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-4">
          {nearbyHazards.length > 0 && (
            <div className="bg-amber-950/60 border border-amber-500/60 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 space-y-1">
                <div className="font-semibold text-amber-300">
                  Driver Warning: {nearbyHazards.length} Hazard(s) Within 180m
                </div>
                {nearbyHazards.map((h) => (
                  <div key={h.id}>
                    • {h.hazardType.replace('_', ' ')} ({h.severity}) — {h.description}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-white">
                IoT Vibration Sensor &amp; Manual Hazard Report
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Click anywhere on the map to pick coordinates, or use {selectedVehicle.name}&apos;s
                current GPS position.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSimulateVibrationSpike(1.65)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-yellow-500/20 text-yellow-200 border border-yellow-500/40 hover:bg-yellow-500/30 cursor-pointer"
              >
                Simulate Rough Road (1.65g)
              </button>
              <button
                type="button"
                onClick={() => onSimulateVibrationSpike(2.85)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-500/20 text-red-200 border border-red-500/40 hover:bg-red-500/30 cursor-pointer"
              >
                Simulate Deep Pothole (2.85g)
              </button>
            </div>

            <form
              className="space-y-3 pt-2 border-t border-slate-800"
              onSubmit={async (e) => {
                e.preventDefault();
                await onReportHazard({
                  hazardType,
                  severity,
                  lat,
                  lng,
                  description: description || `${hazardType.replace('_', ' ')} reported by driver.`,
                });
                setDescription('');
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Hazard Type</label>
                  <select
                    value={hazardType}
                    onChange={(e) => setHazardType(e.target.value as HazardType)}
                    className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-2"
                  >
                    <option value="pothole">Pothole</option>
                    <option value="rough_road">Rough Road</option>
                    <option value="speed_bump">Unmarked Speed Bump</option>
                    <option value="waterlogging">Waterlogging</option>
                    <option value="debris">Road Debris</option>
                    <option value="construction">Construction Zone</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as HazardSeverity)}
                    className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-2"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div className="text-xs font-mono text-teal-300 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                Coords: {lat.toFixed(5)}, {lng.toFixed(5)}
              </div>

              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe hazard (e.g., deep pothole in left lane)..."
                className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
              />

              <button
                type="submit"
                className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Submit Road Hazard Report
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">
              Detected &amp; Reported Road Hazards ({hazards.filter((h) => h.active).length} active)
            </h3>
          </div>
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {hazards.map((h) => (
              <div
                key={h.id}
                className={`p-3.5 rounded-lg border ${
                  h.active
                    ? 'bg-slate-950/90 border-slate-800'
                    : 'bg-slate-950/40 border-slate-800/50 opacity-55'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border uppercase ${SEVERITY_BADGE[h.severity]}`}
                    >
                      {h.severity}
                    </span>
                    <span className="text-sm font-semibold text-white capitalize">
                      {h.hazardType.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-slate-400">({h.source})</span>
                  </div>
                  {h.active && (
                    <button
                      type="button"
                      onClick={() => onResolveHazard(h.id)}
                      className="text-xs text-emerald-400 hover:underline cursor-pointer"
                    >
                      Mark Cleared
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-1.5">{h.description}</p>
                <div className="text-[11px] font-mono text-slate-500 mt-1.5 flex flex-wrap gap-3">
                  <span>
                    {h.lat.toFixed(5)}, {h.lng.toFixed(5)}
                  </span>
                  <span>Verified {h.verifiedCount}x</span>
                  <span>{new Date(h.createdAt).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Accident Alert Mode
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-teal-400" />
            <h3 className="text-base font-semibold text-white">
              Impact Threshold &amp; Crash Detection
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Configure the accelerometer G-force threshold. Exceeding it triggers a{' '}
            <strong>15-second confirmation countdown</strong> before notifying emergency contacts.
          </p>

          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Threshold ({selectedVehicle.name})</span>
              <span className="font-mono text-teal-300">{thresholdG.toFixed(1)} G</span>
            </div>
            <input
              type="range"
              min={2.0}
              max={6.0}
              step={0.1}
              value={thresholdG}
              onChange={(e) => setThresholdG(Number(e.target.value))}
              className="w-full accent-teal-400 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => onUpdateImpactThreshold(thresholdG)}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
            >
              Save Threshold
            </button>
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-300">Test Impact Detection</div>
            <button
              type="button"
              onClick={() => onSimulateImpact(thresholdG + 0.8)}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              Simulate Sudden Impact ({(thresholdG + 0.8).toFixed(1)} G)
            </button>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-semibold text-white">
              Registered Emergency Contacts ({emergencyContacts.length})
            </h3>
          </div>
          <div className="space-y-2">
            {emergencyContacts.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between text-xs bg-slate-950 border border-slate-800 rounded-lg px-3 py-2"
              >
                <div>
                  <div className="font-semibold text-white">{c.name}</div>
                  <div className="text-slate-400">{c.relation}</div>
                </div>
                <div className="font-mono text-teal-300">{c.phone}</div>
              </div>
            ))}
          </div>

          <form
            className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!contactName || !contactPhone) return;
              await onAddEmergencyContact({
                name: contactName,
                phone: contactPhone,
                email: '',
                relation: contactRelation,
              });
              setContactName('');
              setContactPhone('');
            }}
          >
            <input
              type="text"
              placeholder="Name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-1.5"
            />
            <input
              type="text"
              placeholder="Phone"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg px-2.5 py-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400" />
          <h3 className="text-base font-semibold text-white">
            Accident Alert History (Possible Impact vs Confirmed)
          </h3>
        </div>

        <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
          {accidentAlerts.map((a) => {
            const isPending = a.status === 'possible_impact';
            const isConfirmed = a.status === 'confirmed' || a.status === 'escalated_unanswered';
            return (
              <div
                key={a.id}
                className={`p-4 rounded-xl border space-y-2 ${
                  isPending
                    ? 'bg-amber-950/40 border-amber-500'
                    : isConfirmed
                      ? 'bg-red-950/40 border-red-500/70'
                      : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-white">{a.vehicleName}</div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border uppercase ${
                      isPending
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : isConfirmed
                          ? 'bg-red-500/20 text-red-300 border-red-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    }`}
                  >
                    {a.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="text-xs text-slate-300 font-mono">
                  Impact: <strong>{a.impactG}G</strong> (Threshold {a.thresholdG}G) · GPS:{' '}
                  {a.lat.toFixed(5)}, {a.lng.toFixed(5)}
                </div>

                {a.notifiedContacts.length > 0 && (
                  <div className="text-xs text-red-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-red-400" />
                    Notified: {a.notifiedContacts.join(', ')}
                  </div>
                )}

                {isPending && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onCancelAccident(a.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
                    >
                      I&apos;m Safe (Cancel False Alarm)
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmAccident(a.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-500 text-white rounded-lg cursor-pointer"
                    >
                      Confirm Accident &amp; Dispatch Now
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
