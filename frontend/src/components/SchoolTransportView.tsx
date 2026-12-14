import React, { useState } from 'react';
import { Bus, Lock, MapPin, ShieldCheck, UserCheck } from 'lucide-react';
import type { SchoolBus, StudentAssignment, UserRole } from '../types';

interface SchoolTransportViewProps {
  role: UserRole;
  buses: SchoolBus[];
  assignments: StudentAssignment[];
  onUpdateBus: (
    busId: string,
    patch: { status?: SchoolBus['status']; etaMinutes?: number; currentLat?: number; currentLng?: number }
  ) => Promise<void>;
  onUpdateStudentStatus: (
    studentId: string,
    pickupStatus: StudentAssignment['pickupStatus']
  ) => Promise<void>;
  onAddBus: (payload: { busNumber: string; routeName: string; driverName: string }) => Promise<void>;
}

export const SchoolTransportView: React.FC<SchoolTransportViewProps> = ({
  role,
  buses,
  assignments,
  onUpdateBus,
  onUpdateStudentStatus,
  onAddBus,
}) => {
  const [busNumber, setBusNumber] = useState('');
  const [routeName, setRouteName] = useState('');
  const [driverName, setDriverName] = useState('');

  const isAdmin = role === 'admin';
  const isDriver = role === 'driver' || role === 'admin';

  return (
    <div className="space-y-5">
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-400 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-white">
              Privacy-Protected School Transport Tracking
            </h3>
            <p className="text-xs text-slate-400">
              Active Role: <strong className="text-teal-300 uppercase">{role}</strong> · Student
              identities use anonymized aliases; only authorized parents, drivers, and school admins
              can access route telemetry.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full">
          <Lock className="w-3.5 h-3.5" /> RLS Role-Scoped
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          {buses.map((bus) => (
            <div
              key={bus.id}
              className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-amber-500/20 text-amber-300">
                    <Bus className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">
                      {bus.busNumber} · {bus.routeName}
                    </div>
                    <div className="text-xs text-slate-400">Driver: {bus.driverName}</div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs font-mono text-teal-300">ETA: {bus.etaMinutes} min</div>
                  <div className="text-[11px] uppercase font-semibold text-amber-300">
                    {bus.status.replace('_', ' ')}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                {bus.stops.map((st) => (
                  <span
                    key={st.id}
                    className="inline-flex items-center gap-1 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-md"
                  >
                    <MapPin className="w-3 h-3 text-amber-400" />
                    {st.stopOrder}. {st.stopName}
                  </span>
                ))}
              </div>

              {isDriver && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBus(bus.id, {
                        status: 'arriving',
                        etaMinutes: Math.max(2, bus.etaMinutes - 3),
                        currentLat: bus.currentLat + 0.0022,
                        currentLng: bus.currentLng + 0.0018,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg cursor-pointer"
                  >
                    Advance Bus &amp; Send Arrival Alert
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateBus(bus.id, { status: 'completed', etaMinutes: 0 })}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
                  >
                    Mark Route Completed
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-teal-400" />
              <h3 className="text-sm font-semibold text-white">
                Pickup &amp; Drop-off Status
              </h3>
            </div>

            <div className="space-y-2.5">
              {assignments.map((stu) => (
                <div
                  key={stu.id}
                  className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">{stu.studentAlias}</span>
                    <span className="text-[11px] font-mono text-teal-300 uppercase">
                      {stu.pickupStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">Stop: {stu.stopName}</div>
                  {isDriver && (
                    <div className="flex gap-1.5">
                      {(['waiting', 'boarded', 'dropped_off'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onUpdateStudentStatus(stu.id, st)}
                          className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                            stu.pickupStatus === st
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-300'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {isAdmin && (
            <form
              className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!busNumber || !routeName) return;
                await onAddBus({ busNumber, routeName, driverName });
                setBusNumber('');
                setRouteName('');
                setDriverName('');
              }}
            >
              <h3 className="text-sm font-semibold text-white">Admin: Add School Bus &amp; Route</h3>
              <input
                type="text"
                placeholder="Bus Number (e.g., SB-305)"
                value={busNumber}
                onChange={(e) => setBusNumber(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
              />
              <input
                type="text"
                placeholder="Route Name"
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
              />
              <input
                type="text"
                placeholder="Driver Name"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-white text-xs rounded-lg px-3 py-2"
              />
              <button
                type="submit"
                className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Create Bus Route
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
