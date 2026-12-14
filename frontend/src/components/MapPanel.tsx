import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type {
  ParkingSession,
  RoadHazard,
  SchoolBus,
  TelemetryPoint,
  Vehicle,
} from '../types';

interface MapPanelProps {
  vehicles: Vehicle[];
  selectedVehicleId: string;
  telemetry: TelemetryPoint[];
  hazards: RoadHazard[];
  parkingSessions: ParkingSession[];
  schoolBuses: SchoolBus[];
  showBuses?: boolean;
  walkingOrigin?: { lat: number; lng: number } | null;
  destination?: { label: string; lat: number; lng: number } | null;
  onMapClick?: (lat: number, lng: number) => void;
  heightClass?: string;
}

const SEVERITY_COLORS: Record<string, string> = {
  low: '#38bdf8',
  medium: '#facc15',
  high: '#f97316',
  critical: '#ef4444',
};

const STATUS_COLORS: Record<string, string> = {
  online: '#10b981',
  offline: '#94a3b8',
  parked: '#3b82f6',
  alert: '#ef4444',
};

export const MapPanel: React.FC<MapPanelProps> = ({
  vehicles,
  selectedVehicleId,
  telemetry,
  hazards,
  parkingSessions,
  schoolBuses,
  showBuses = false,
  walkingOrigin = null,
  destination = null,
  onMapClick,
  heightClass = 'h-[430px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [17.4295, 78.431],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      onMapClickRef.current?.(
        Number(e.latlng.lat.toFixed(5)),
        Number(e.latlng.lng.toFixed(5))
      );
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    // 1. Selected vehicle telemetry history polyline
    const vehiclePoints = telemetry.filter((t) => t.vehicleId === selectedVehicleId);
    if (vehiclePoints.length > 1) {
      const latlngs = vehiclePoints.map((p) => [p.lat, p.lng] as [number, number]);
      L.polyline(latlngs, {
        color: '#2dd4bf',
        weight: 3,
        opacity: 0.75,
        dashArray: vehiclePoints.some((p) => p.isOfflineBuffered) ? '6 4' : undefined,
      }).addTo(group);
    }

    // 2. Road hazards
    for (const h of hazards) {
      if (!h.active) continue;
      const color = SEVERITY_COLORS[h.severity] || '#f97316';
      L.circleMarker([h.lat, h.lng], {
        radius: h.severity === 'critical' ? 10 : 7,
        color,
        fillColor: color,
        fillOpacity: 0.35,
        weight: 2,
      })
        .bindPopup(
          `<div style="min-width:170px">
            <strong>${h.hazardType.replace('_', ' ').toUpperCase()} (${h.severity})</strong><br/>
            <span style="font-size:12px">${h.description}</span><br/>
            <span style="font-size:11px;color:#64748b">Source: ${h.source} · Verified ${h.verifiedCount}x</span>
          </div>`
        )
        .addTo(group);
    }

    // 3. Active parking sessions & walking navigation line
    for (const p of parkingSessions) {
      if (!p.active) continue;
      const parkIcon = L.divIcon({
        className: 'custom-park-pin',
        html: `<div style="background:#2563eb;color:#fff;font-weight:700;font-size:11px;width:24px;height:24px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5)">P</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([p.lat, p.lng], { icon: parkIcon })
        .bindPopup(`<strong>Parked Vehicle</strong><br/>${p.zoneLabel}`)
        .addTo(group);

      if (walkingOrigin && p.vehicleId === selectedVehicleId) {
        L.polyline(
          [
            [walkingOrigin.lat, walkingOrigin.lng],
            [p.lat, p.lng],
          ],
          { color: '#60a5fa', weight: 3, dashArray: '5 6' }
        ).addTo(group);
        L.circleMarker([walkingOrigin.lat, walkingOrigin.lng], {
          radius: 6,
          color: '#ffffff',
          fillColor: '#60a5fa',
          fillOpacity: 1,
          weight: 2,
        })
          .bindPopup('Your Walking Position')
          .addTo(group);
      }
    }

    // 4. School buses & stops
    if (showBuses) {
      for (const bus of schoolBuses) {
        const busIcon = L.divIcon({
          className: 'custom-bus-pin',
          html: `<div style="background:#f59e0b;color:#0b162c;font-weight:800;font-size:10px;padding:2px 6px;border-radius:6px;border:2px solid #fff;white-space:nowrap">${bus.busNumber}</div>`,
          iconSize: [52, 22],
          iconAnchor: [26, 11],
        });
        L.marker([bus.currentLat, bus.currentLng], { icon: busIcon })
          .bindPopup(
            `<strong>${bus.busNumber}</strong><br/>${bus.routeName}<br/>ETA: ${bus.etaMinutes} min (${bus.status})`
          )
          .addTo(group);

        const stopCoords = bus.stops.map((s) => [s.lat, s.lng] as [number, number]);
        if (stopCoords.length > 1) {
          L.polyline(stopCoords, { color: '#fbbf24', weight: 2, opacity: 0.65 }).addTo(group);
        }
        for (const s of bus.stops) {
          L.circleMarker([s.lat, s.lng], {
            radius: 4,
            color: '#fbbf24',
            fillColor: '#0b162c',
            fillOpacity: 1,
            weight: 2,
          })
            .bindPopup(`${bus.busNumber} Stop: ${s.stopName}`)
            .addTo(group);
        }
      }
    }

    // 5. Destination ETA Route & Pin
    const selectedVeh = vehicles.find((v) => v.id === selectedVehicleId);
    if (destination && selectedVeh) {
      L.polyline(
        [
          [selectedVeh.lastLat, selectedVeh.lastLng],
          [destination.lat, destination.lng],
        ],
        { color: '#a855f7', weight: 3, dashArray: '6 6', opacity: 0.9 }
      ).addTo(group);

      const destIcon = L.divIcon({
        className: 'custom-dest-pin',
        html: `<div style="background:#a855f7;color:#fff;font-weight:700;font-size:10px;padding:2px 6px;border-radius:6px;border:2px solid #fff;white-space:nowrap">DEST</div>`,
        iconSize: [46, 22],
        iconAnchor: [23, 11],
      });
      L.marker([destination.lat, destination.lng], { icon: destIcon })
        .bindPopup(`<strong>Destination:</strong> ${destination.label}`)
        .addTo(group);
    }

    // 6. Registered Vehicles
    for (const v of vehicles) {
      const isSelected = v.id === selectedVehicleId;
      const color = STATUS_COLORS[v.status] || '#10b981';
      const icon = L.divIcon({
        className: 'custom-veh-pin',
        html: `<div style="display:flex;flex-direction:column;align-items:center">
          <div style="background:${color};width:${isSelected ? 18 : 14}px;height:${isSelected ? 18 : 14}px;border-radius:9999px;border:2.5px solid #fff;box-shadow:0 0 12px ${color}"></div>
          <span style="margin-top:2px;background:#0b162c;color:#f8fafc;font-size:10px;font-weight:600;padding:1px 5px;border-radius:4px;border:1px solid #334155;white-space:nowrap">${v.name}</span>
        </div>`,
        iconSize: [80, 36],
        iconAnchor: [40, 9],
      });

      L.marker([v.lastLat, v.lastLng], { icon })
        .bindPopup(
          `<div style="min-width:180px">
            <strong>${v.name} (${v.plateNumber})</strong><br/>
            Status: <b>${v.status.toUpperCase()}</b><br/>
            Speed: ${v.lastSpeedKmh} km/h · ±${v.lastAccuracyM}m<br/>
            Lat/Lng: ${v.lastLat.toFixed(5)}, ${v.lastLng.toFixed(5)}
          </div>`
        )
        .addTo(group);
    }
  }, [
    vehicles,
    selectedVehicleId,
    telemetry,
    hazards,
    parkingSessions,
    schoolBuses,
    showBuses,
    walkingOrigin,
    destination,
  ]);

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#0b162c]">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
};
