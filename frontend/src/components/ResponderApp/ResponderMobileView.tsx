import React, { useState } from "react";
import {
  CheckCircle,
  Navigation,
  Battery,
  Wifi,
  Shield,
  Send,
  UserCheck
} from "lucide-react";
import type { Responder, Incident } from "../../types";
import type { Language } from "../../i18n/translations";
import { offlineSyncEngine } from "../../services/offlineSync";

interface ResponderMobileViewProps {
  responders: Responder[];
  incidents: Incident[];
  language?: Language;
  accessibilityMode?: boolean;
  onRefresh: () => void;
}

export const ResponderMobileView: React.FC<ResponderMobileViewProps> = ({
  responders,
  incidents,
  onRefresh
}) => {
  const [selectedResponderId, setSelectedResponderId] = useState<number>(responders[0]?.id || 401);
  const [sitrepText, setSitrepText] = useState<string>("");
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  const currentResponder = responders.find((r) => r.id === selectedResponderId) || responders[0];
  const activeIncident = incidents.find(
    (inc) => inc.id === currentResponder?.current_incident_id || inc.assigned_responder_id === currentResponder?.id
  );

  const handleUpdateStatus = async (newStatus: string, incidentStatus?: string) => {
    if (!currentResponder) return;
    setIsUpdating(true);

    const payload = {
      status: newStatus,
      latitude: currentResponder.latitude,
      longitude: currentResponder.longitude,
      incident_id: currentResponder.current_incident_id
    };

    try {
      if (navigator.onLine) {
        await fetch(`http://localhost:8000/api/responders/${currentResponder.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });

        if (activeIncident && incidentStatus) {
          await fetch(`http://localhost:8000/api/incidents/${activeIncident.id}/status`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to_status: incidentStatus,
              actor_name: currentResponder.name,
              actor_role: "RESPONDER",
              notes: sitrepText || `Responder ${currentResponder.name} updated status to ${newStatus}.`
            })
          });
        }
      } else {
        offlineSyncEngine.queueAction("UPDATE_RESPONDER", {
          responder_id: currentResponder.id,
          ...payload
        });
        if (activeIncident && incidentStatus) {
          offlineSyncEngine.queueAction("UPDATE_STATUS", {
            incident_id: activeIncident.id,
            status: incidentStatus,
            actor_name: currentResponder.name
          });
        }
      }
      onRefresh();
    } catch (e) {
      console.warn("Failed to update online. Queuing offline action:", e);
      offlineSyncEngine.queueAction("UPDATE_RESPONDER", payload);
    } finally {
      setIsUpdating(false);
    }
  };

  if (!currentResponder) {
    return (
      <div className="p-8 text-center text-slate-400 font-mono">
        <p>No responders available in current sector roster.</p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto p-4 space-y-4 font-mono select-none">
      {/* Unit Selector & Telemetry Bar */}
      <div className="bg-[#0f172a] p-3 rounded-lg border border-[#1e293b] flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Shield className="w-5 h-5 text-red-500" />
          <select
            value={selectedResponderId}
            onChange={(e) => setSelectedResponderId(parseInt(e.target.value))}
            className="bg-[#0a0f1c] border border-[#1e293b] rounded text-xs p-1 text-slate-200 font-bold outline-none"
          >
            {responders.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.unit}) - {r.status}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center space-x-3 text-xs">
          <span className="flex items-center space-x-1 text-emerald-400">
            <Battery className="w-3.5 h-3.5" />
            <span>{currentResponder.battery_level}%</span>
          </span>
          <span className="flex items-center space-x-1 text-slate-300">
            <Wifi className="w-3.5 h-3.5" />
            <span>{currentResponder.connectivity}</span>
          </span>
        </div>
      </div>

      {/* Main Field Card */}
      {activeIncident ? (
        <div className="bg-[#0f172a] p-5 rounded-lg border border-red-500/80 space-y-4">
          <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
            <div>
              <span className="text-[10px] text-red-400 font-bold block">CURRENT ASSIGNMENT</span>
              <h2 className="text-base font-bold text-slate-100">{activeIncident.tracking_code}</h2>
            </div>
            <span className="px-2.5 py-1 bg-red-950 border border-red-500 text-red-300 text-xs font-bold rounded">
              {activeIncident.priority_level} {activeIncident.severity}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="p-2.5 bg-slate-900 rounded border border-[#1e293b] space-y-1">
              <span className="text-[10px] text-slate-500 block">EMERGENCY TYPE & VICTIMS</span>
              <span className="text-slate-100 font-bold text-sm">{activeIncident.incident_type} • {activeIncident.patient_count} Person(s)</span>
              <p className="text-slate-300 text-xs">{activeIncident.description || "Urgent response required"}</p>
            </div>

            <div className="p-2.5 bg-slate-900 rounded border border-[#1e293b] space-y-1">
              <span className="text-[10px] text-slate-500 block">LOCATION</span>
              <span className="text-slate-100 font-bold text-xs">{activeIncident.address}</span>
            </div>

            {activeIncident.accessibility_needs && activeIncident.accessibility_needs !== "None reported" && (
              <div className="p-2.5 bg-amber-950/60 border border-amber-800 rounded text-amber-200 text-xs">
                <strong className="block text-amber-400 text-[10px]">VULNERABILITY / ACCESS ALERT:</strong>
                {activeIncident.accessibility_needs}
              </div>
            )}
          </div>

          {/* Large One-Tap Status Progression Buttons */}
          <div className="space-y-3 pt-2">
            {currentResponder.status === "AVAILABLE" || currentResponder.status === "ASSIGNED" ? (
              <button
                onClick={() => handleUpdateStatus("EN_ROUTE", "EN_ROUTE")}
                disabled={isUpdating}
                className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold text-base rounded shadow-lg flex items-center justify-center space-x-2 min-h-[56px] transition active:scale-[0.98]"
              >
                <Navigation className="w-5 h-5" />
                <span>ACCEPT & EN ROUTE</span>
              </button>
            ) : currentResponder.status === "EN_ROUTE" ? (
              <button
                onClick={() => handleUpdateStatus("ON_SCENE", "ARRIVED")}
                disabled={isUpdating}
                className="w-full py-4 bg-amber-600 hover:bg-amber-500 text-white font-bold text-base rounded shadow-lg flex items-center justify-center space-x-2 min-h-[56px] transition active:scale-[0.98]"
              >
                <CheckCircle className="w-5 h-5" />
                <span>I HAVE ARRIVED (ON SCENE)</span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="p-2.5 bg-emerald-950/40 border border-emerald-800 rounded text-emerald-300 text-xs font-bold text-center">
                  ● ACTIVE ON SCENE: {activeIncident.tracking_code}
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Patient assessment notes / clinical status..."
                    value={sitrepText}
                    onChange={(e) => setSitrepText(e.target.value)}
                    className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-xs text-slate-100"
                  />
                  <button
                    onClick={() => handleUpdateStatus("ON_SCENE", "IN_PROGRESS")}
                    className="w-full py-2 bg-[#1e293b] hover:bg-slate-800 border border-[#334155] text-slate-200 font-bold rounded text-xs flex items-center justify-center space-x-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Transmit Field Sitrep</span>
                  </button>
                </div>

                <button
                  onClick={() => handleUpdateStatus("AVAILABLE", "RESOLVED")}
                  disabled={isUpdating}
                  className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm rounded shadow-lg flex items-center justify-center space-x-2 min-h-[52px] transition active:scale-[0.98]"
                >
                  <UserCheck className="w-5 h-5" />
                  <span>MARK INCIDENT RESOLVED & CLEAR UNIT</span>
                </button>
              </div>
            )}

            {/* Direct Google Maps Directions */}
            <a
              href={`https://maps.google.com/?q=${activeIncident.latitude},${activeIncident.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2.5 bg-[#11192a] hover:bg-slate-800 border border-[#334155] text-slate-300 font-bold rounded text-xs flex items-center justify-center space-x-1.5"
            >
              <Navigation className="w-3.5 h-3.5 text-blue-400" />
              <span>Open External Navigation (GPS)</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="p-8 text-center bg-[#0f172a] rounded-lg border border-[#1e293b] text-slate-400 space-y-2">
          <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto" />
          <h3 className="font-bold text-slate-200">NO ACTIVE ASSIGNMENTS</h3>
          <p className="text-xs text-slate-500">Unit is on standby in {currentResponder.unit} perimeter.</p>
        </div>
      )}
    </div>
  );
};
