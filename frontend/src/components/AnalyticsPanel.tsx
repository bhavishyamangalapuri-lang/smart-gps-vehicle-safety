import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RoadHazard, TelemetryPoint } from '../types';

interface AnalyticsPanelProps {
  telemetry: TelemetryPoint[];
  hazards: RoadHazard[];
  selectedVehicleId: string;
}

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({
  telemetry,
  hazards,
  selectedVehicleId,
}) => {
  const speedAndVibrationData = useMemo(() => {
    return telemetry
      .filter((t) => t.vehicleId === selectedVehicleId)
      .slice(-16)
      .map((t, idx) => ({
        label: new Date(t.recordedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) || `#${idx + 1}`,
        speed: Math.round(t.speedKmh),
        vibration: Number(t.vibrationRms.toFixed(2)),
      }));
  }, [telemetry, selectedVehicleId]);

  const hazardSeverityData = useMemo(() => {
    const counts = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const h of hazards) {
      if (h.active) counts[h.severity] += 1;
    }
    return [
      { severity: 'Low', count: counts.low },
      { severity: 'Medium', count: counts.medium },
      { severity: 'High', count: counts.high },
      { severity: 'Critical', count: counts.critical },
    ];
  }, [hazards]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-semibold text-white mb-1">
          Speed (km/h) &amp; Road Vibration RMS (g)
        </h3>
        <p className="text-xs text-slate-400 mb-3">
          Live IoT accelerometer vibration spikes &ge; 1.35g trigger automatic road hazard detection.
        </p>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={speedAndVibrationData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="speed"
                name="Speed (km/h)"
                stroke="#3b82f6"
                fill="#3b82f6"
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="vibration"
                name="Vibration (g)"
                stroke="#f59e0b"
                fill="#f59e0b"
                fillOpacity={0.25}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
        <h3 className="text-sm font-semibold text-white mb-1">
          Active Road Hazards by Severity
        </h3>
        <p className="text-xs text-slate-400 mb-3">
          Aggregated from vehicle vibration sensors and verified manual driver reports.
        </p>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hazardSeverityData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="severity" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="count" name="Active Hazards" fill="#2dd4bf" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
