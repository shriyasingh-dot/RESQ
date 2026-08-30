import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Incident, Resource, Hospital, Shelter } from "../../types";

interface TacticalLeafletMapProps {
  incidents: Incident[];
  resources: Resource[];
  hospitals: Hospital[];
  shelters: Shelter[];
  layerIncidents: boolean;
  layerFleet: boolean;
  layerHospitals: boolean;
  layerShelters: boolean;
  onSelectIncident: (id: number) => void;
}

const createDivIcon = (bgColor: string, text: string, shape: "circle" | "square" | "diamond" = "circle") => {
  const borderRadius = shape === "circle" ? "50%" : shape === "diamond" ? "2px" : "4px";
  const transform = shape === "diamond" ? "rotate(45deg)" : "none";
  return L.divIcon({
    className: "custom-marker-icon",
    html: `
      <div style="background-color: ${bgColor}; width: 26px; height: 26px; border-radius: ${borderRadius}; transform: ${transform}; display: flex; align-items: center; justify-content: center; border: 2px solid #ffffff; box-shadow: 0 2px 5px rgba(0,0,0,0.6); font-weight: bold; color: white; font-size: 10px; font-family: monospace;">
        <span style="${shape === "diamond" ? "transform: rotate(-45deg);" : ""}">${text}</span>
      </div>
    `,
    iconSize: [26, 26],
    iconAnchor: [13, 13]
  });
};

export const TacticalLeafletMap: React.FC<TacticalLeafletMapProps> = ({
  incidents,
  resources,
  hospitals,
  shelters,
  layerIncidents,
  layerFleet,
  layerHospitals,
  layerShelters,
  onSelectIncident
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [40.7450, -73.9800],
        zoom: 13,
        zoomControl: true
      });

      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        attribution: '&copy; <a href="https://carto.com/">CARTO</a>'
      }).addTo(map);

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update markers whenever data or layer toggles change
  useEffect(() => {
    if (!markersLayerRef.current) return;
    markersLayerRef.current.clearLayers();

    // 1. Incidents
    if (layerIncidents) {
      incidents.forEach((inc) => {
        const isCrit = inc.priority_level === "P1" || inc.severity === "CRITICAL";
        const icon = createDivIcon(
          isCrit ? "#ef4444" : inc.priority_level === "P2" ? "#f97316" : "#eab308",
          inc.priority_level,
          isCrit ? "diamond" : "circle"
        );

        const marker = L.marker([inc.latitude, inc.longitude], { icon });
        marker.bindPopup(`
          <div style="font-family: monospace; font-size: 11px; padding: 2px;">
            <strong style="color: #ef4444;">${inc.tracking_code}</strong><br/>
            <span>${inc.incident_type} (${inc.priority_level} ${inc.severity})</span><br/>
            <span style="color: #64748b;">${inc.address || "Sector Location"}</span>
          </div>
        `);
        marker.on("click", () => onSelectIncident(inc.id));
        marker.addTo(markersLayerRef.current!);
      });
    }

    // 2. Fleet Resources
    if (layerFleet) {
      resources.forEach((res) => {
        const icon = createDivIcon("#3b82f6", "AMB", "square");
        const marker = L.marker([res.latitude, res.longitude], { icon });
        marker.bindPopup(`
          <div style="font-family: monospace; font-size: 11px; padding: 2px;">
            <strong style="color: #3b82f6;">${res.name}</strong><br/>
            <span>${res.type}</span><br/>
            <span style="color: #10b981;">Status: ${res.status}</span>
          </div>
        `);
        marker.addTo(markersLayerRef.current!);
      });
    }

    // 3. Hospitals
    if (layerHospitals) {
      hospitals.forEach((h) => {
        const icon = createDivIcon("#10b981", "H", "square");
        const marker = L.marker([h.latitude, h.longitude], { icon });
        marker.bindPopup(`
          <div style="font-family: monospace; font-size: 11px; padding: 2px;">
            <strong style="color: #10b981;">${h.name}</strong><br/>
            <span>Level ${h.trauma_level} Trauma</span><br/>
            <span>ED Load: ${Math.round(h.ed_load * 100)}%</span>
          </div>
        `);
        marker.addTo(markersLayerRef.current!);
      });
    }

    // 4. Shelters
    if (layerShelters) {
      shelters.forEach((s) => {
        const icon = createDivIcon("#8b5cf6", "S", "circle");
        const marker = L.marker([s.latitude, s.longitude], { icon });
        marker.bindPopup(`
          <div style="font-family: monospace; font-size: 11px; padding: 2px;">
            <strong style="color: #8b5cf6;">${s.name}</strong><br/>
            <span>Occupancy: ${s.current_occupancy} / ${s.total_capacity}</span><br/>
            <span style="color: #a855f7;">Status: ${s.status}</span>
          </div>
        `);
        marker.addTo(markersLayerRef.current!);
      });
    }
  }, [incidents, resources, hospitals, shelters, layerIncidents, layerFleet, layerHospitals, layerShelters, onSelectIncident]);

  return <div ref={mapContainerRef} className="w-full h-full" />;
};
