import React, { useState, useEffect } from "react";
import { Search, CheckCircle, MapPin, AlertCircle, RefreshCw, Shield } from "lucide-react";
import type { Incident } from "../../types";
import type { Language } from "../../i18n/translations";

interface RequestTrackerProps {
  initialCode?: string;
  language?: Language;
  accessibilityMode?: boolean;
}

export const RequestTracker: React.FC<RequestTrackerProps> = ({
  initialCode = ""
}) => {
  const [code, setCode] = useState<string>(initialCode);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const fetchStatus = async (lookupCode: string) => {
    if (!lookupCode.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`http://localhost:8000/api/incidents/${lookupCode.trim()}`);
      if (!res.ok) {
        throw new Error("Request code not found or invalid.");
      }
      const data = await res.json();
      setIncident(data);
    } catch (e: any) {
      setError(e.message || "Failed to locate incident.");
      setIncident(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode);
      fetchStatus(initialCode);
    }
  }, [initialCode]);

  const lifecycleStages = [
    { key: "NEW", label: "Request Received" },
    { key: "ACKNOWLEDGED", label: "Acknowledged" },
    { key: "TRIAGED", label: "Triage Scored" },
    { key: "ASSIGNED", label: "Unit Assigned" },
    { key: "EN_ROUTE", label: "En Route" },
    { key: "ARRIVED", label: "On Scene" },
    { key: "IN_PROGRESS", label: "Care in Progress" },
    { key: "RESOLVED", label: "Resolved" }
  ];

  const getStageIndex = (status: string) => {
    return lifecycleStages.findIndex((s) => s.key === status);
  };

  const currentStageIdx = incident ? getStageIndex(incident.status) : -1;

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6 font-mono">
      {/* Search Header */}
      <div className="bg-[#0f172a] p-5 rounded-lg border border-[#1e293b] space-y-3">
        <h2 className="text-base font-bold text-slate-100 flex items-center space-x-2">
          <Shield className="w-5 h-5 text-red-500" />
          <span>TRACK EMERGENCY REQUEST STATUS</span>
        </h2>
        <p className="text-xs text-slate-400">
          Enter your unique emergency reference code (e.g. REQ-2026-0830-1842)
        </p>

        <div className="flex space-x-2 pt-1">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="REQ-2026-XXXX-XXXX"
            className="flex-1 bg-[#0a0f1c] border border-[#1e293b] rounded p-3 text-slate-100 text-sm outline-none focus:border-red-500 font-bold"
          />
          <button
            onClick={() => fetchStatus(code)}
            disabled={loading}
            className="px-6 py-3 bg-red-950 hover:bg-red-900 border border-red-500 text-red-200 font-bold rounded flex items-center space-x-2 min-h-[48px]"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? "SEARCHING..." : "TRACK"}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 bg-red-950/60 border border-red-800 rounded text-red-300 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Incident Result Display */}
      {incident && (
        <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-6">
          {/* Header Card */}
          <div className="flex flex-wrap items-center justify-between border-b border-[#1e293b] pb-4 gap-3">
            <div>
              <span className="text-[10px] text-slate-400 block font-bold">REFERENCE CODE</span>
              <span className="text-lg font-bold text-red-400">{incident.tracking_code}</span>
              <span className="text-xs text-slate-400 ml-3">{incident.incident_type} • {incident.patient_count} person(s)</span>
            </div>

            <div className="flex items-center space-x-2">
              <span className="px-3 py-1 bg-red-950/80 border border-red-500 text-red-300 rounded text-xs font-bold">
                {incident.priority_level} {incident.severity}
              </span>
              <button
                onClick={() => fetchStatus(incident.tracking_code)}
                className="p-2 bg-[#11192a] hover:bg-slate-800 border border-[#334155] rounded text-slate-300"
                title="Refresh Status"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Lifecycle Stepper */}
          <div className="space-y-2">
            <span className="text-xs text-slate-400 font-bold block">RESPONSE TIMELINE & STATUS</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              {lifecycleStages.map((stage, idx) => {
                const isPassed = currentStageIdx >= idx;
                const isCurrent = currentStageIdx === idx;
                return (
                  <div
                    key={stage.key}
                    className={`p-3 rounded border text-xs font-bold flex flex-col justify-between min-h-[70px] ${
                      isCurrent
                        ? "bg-red-950/90 border-red-500 text-white ring-2 ring-red-500/50"
                        : isPassed
                        ? "bg-emerald-950/40 border-emerald-800 text-emerald-300"
                        : "bg-[#0a0f1c] border-[#1e293b] text-slate-600"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-500">STAGE {idx + 1}</span>
                      {isPassed && <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                    <span>{stage.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
              <span className="text-[10px] text-slate-500 block">REPORTED LOCATION</span>
              <span className="text-slate-200 font-bold flex items-center space-x-1">
                <MapPin className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>{incident.address}</span>
              </span>
            </div>

            <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
              <span className="text-[10px] text-slate-500 block">ASSIGNED DISPATCH</span>
              <span className="text-slate-200 font-bold">
                {incident.assigned_responder_id ? `Assigned Unit (ID #${incident.assigned_responder_id})` : "Queued for nearest available responder"}
              </span>
            </div>
          </div>

          {/* Status History Log */}
          {incident.status_history && incident.status_history.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#1e293b]">
              <span className="text-xs text-slate-400 font-bold block">OPERATIONAL LOG</span>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {incident.status_history.map((h) => (
                  <div key={h.id} className="p-2 bg-[#0a0f1c] border border-[#1e293b] rounded text-[11px] flex justify-between">
                    <span className="text-slate-300">
                      <strong className="text-slate-100">{h.to_status}</strong>: {h.notes}
                    </span>
                    <span className="text-slate-500 text-[10px] shrink-0 ml-2">
                      {new Date(h.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* First Aid Instructions */}
          <div className="p-4 bg-blue-950/30 border border-blue-800/60 rounded text-xs text-blue-200 space-y-1">
            <strong className="block text-blue-400">EMERGENCY GUIDANCE:</strong>
            <p>1. Stay calm and keep phone line open for dispatcher callbacks.</p>
            <p>2. Do not move injured individuals unless there is imminent fire or traffic hazard.</p>
            <p>3. If safe to do so, signal incoming emergency vehicle beacons upon arrival.</p>
          </div>
        </div>
      )}
    </div>
  );
};
