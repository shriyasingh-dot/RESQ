import React from "react";
import { AlertTriangle, Info, MapPin, ArrowRight } from "lucide-react";
import type { EmergencyAlert, Shelter } from "../../types";
import type { Language } from "../../i18n/translations";

interface PublicAlertsFeedProps {
  alerts: EmergencyAlert[];
  shelters: Shelter[];
  language?: Language;
  onSelectShelterTab: () => void;
}

export const PublicAlertsFeed: React.FC<PublicAlertsFeedProps> = ({
  alerts,
  shelters,
  onSelectShelterTab
}) => {

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 font-mono">
      {/* Header */}
      <div className="bg-[#0f172a] p-5 rounded-lg border border-[#1e293b] space-y-1">
        <h2 className="text-base font-bold text-slate-100 flex items-center space-x-2">
          <AlertTriangle className="w-5 h-5 text-red-500" />
          <span>ACTIVE EMERGENCY BROADCASTS & WARNINGS</span>
        </h2>
        <p className="text-xs text-slate-400">
          Official emergency orders, weather advisories, and disaster evacuation directives.
        </p>
      </div>

      {/* Alert Feed Cards */}
      <div className="space-y-4">
        {alerts.length === 0 ? (
          <div className="p-12 text-center bg-[#0f172a] rounded-lg border border-[#1e293b] text-slate-400">
            <Info className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
            <p className="font-bold">NO ACTIVE EMERGENCY BROADCASTS</p>
            <p className="text-xs text-slate-500 mt-1">All metropolitan sectors are currently reporting normal operations.</p>
          </div>
        ) : (
          alerts.map((alert) => {
            const isCrit = alert.severity === "CRITICAL";
            const isHigh = alert.severity === "HIGH";
            const linkedShelter = shelters.find((s) => s.id === alert.shelter_id);

            return (
              <div
                key={alert.id}
                className={`p-5 rounded-lg border space-y-3 bg-[#0f172a] ${
                  isCrit
                    ? "border-red-500/80 bg-red-950/20"
                    : isHigh
                    ? "border-amber-500/80 bg-amber-950/20"
                    : "border-blue-500/60"
                }`}
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e293b] pb-3">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        isCrit
                          ? "bg-red-950 border-red-500 text-red-300"
                          : isHigh
                          ? "bg-amber-950 border-amber-500 text-amber-300"
                          : "bg-blue-950 border-blue-500 text-blue-300"
                      }`}
                    >
                      {isCrit ? "◆ CRITICAL ALERT" : isHigh ? "● HIGH PRIORITY" : "■ ADVISORY"}
                    </span>
                    <h3 className="text-sm font-bold text-slate-100">{alert.title}</h3>
                  </div>

                  <span className="text-[10px] text-slate-500">
                    Broadcast: {new Date(alert.created_at).toLocaleTimeString()}
                  </span>
                </div>

                {/* Body */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center space-x-1 text-slate-300 font-bold">
                    <MapPin className="w-3.5 h-3.5 text-red-400" />
                    <span>Affected Zone: {alert.affected_area}</span>
                  </div>

                  <p className="text-slate-200 leading-relaxed">{alert.message}</p>

                  <div className="p-3 bg-slate-900/90 rounded border border-[#1e293b] space-y-1">
                    <span className="text-[10px] text-amber-400 font-bold block">RECOMMENDED ACTION:</span>
                    <p className="text-slate-200">{alert.recommended_action}</p>
                  </div>
                </div>

                {/* Footer with linked shelter */}
                {linkedShelter && (
                  <div className="pt-2 border-t border-[#1e293b] flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      Designated Shelter: <strong className="text-slate-200">{linkedShelter.name}</strong> ({linkedShelter.address})
                    </span>
                    <button
                      onClick={onSelectShelterTab}
                      className="px-3 py-1.5 bg-[#11192a] hover:bg-slate-800 border border-[#334155] rounded text-xs text-emerald-400 font-bold flex items-center space-x-1 min-h-[38px]"
                    >
                      <span>View Shelter</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
