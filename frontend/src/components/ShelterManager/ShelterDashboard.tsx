import React from "react";
import { Shield, Plus, Minus, MapPin } from "lucide-react";
import type { Shelter } from "../../types";
import type { Language } from "../../i18n/translations";

interface ShelterDashboardProps {
  shelters: Shelter[];
  language: Language;
  onRefresh: () => void;
}

export const ShelterDashboard: React.FC<ShelterDashboardProps> = ({
  shelters,
  onRefresh
}) => {
  const handleUpdateOccupancy = async (shelterId: number, newOccupancy: number) => {
    try {
      await fetch(`http://localhost:8000/api/shelters/${shelterId}/occupancy`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_occupancy: Math.max(0, newOccupancy) })
      });
      onRefresh();
    } catch (e) {
      console.warn("Failed to update occupancy:", e);
    }
  };

  const totalCap = shelters.reduce((acc, s) => acc + s.total_capacity, 0);
  const totalOcc = shelters.reduce((acc, s) => acc + s.current_occupancy, 0);
  const overallLoad = Math.round((totalOcc / Math.max(1, totalCap)) * 100);

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6 font-mono text-xs">
      {/* Top Banner KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-[#0f172a] rounded-lg border border-[#1e293b]">
          <span className="text-[10px] text-slate-500 font-bold block">TOTAL SHELTERS</span>
          <span className="text-xl font-bold text-slate-100">{shelters.length} Facilities</span>
        </div>
        <div className="p-4 bg-[#0f172a] rounded-lg border border-[#1e293b]">
          <span className="text-[10px] text-slate-500 font-bold block">TOTAL CAPACITY & LOAD</span>
          <span className="text-xl font-bold text-emerald-400">{totalOcc} / {totalCap} ({overallLoad}%)</span>
        </div>
        <div className="p-4 bg-[#0f172a] rounded-lg border border-[#1e293b]">
          <span className="text-[10px] text-slate-500 font-bold block">AVAILABLE BEDS</span>
          <span className="text-xl font-bold text-blue-400">{totalCap - totalOcc} Ready</span>
        </div>
      </div>

      {/* Shelter Table / Grid */}
      <div className="bg-[#0f172a] rounded-lg border border-[#1e293b] overflow-hidden">
        <div className="p-4 border-b border-[#1e293b] flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>MUNICIPAL RELIEF SHELTERS & OCCUPANCY ROSTER</span>
          </h2>
        </div>

        <div className="divide-y divide-[#1e293b]">
          {shelters.map((s) => {
            const occPercent = Math.round((s.current_occupancy / Math.max(1, s.total_capacity)) * 100);
            return (
              <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-900/40">
                <div className="space-y-1 min-w-[240px]">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-slate-100 text-sm">{s.name}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${s.status === "OPEN" ? "bg-emerald-950 border-emerald-500 text-emerald-300" : "bg-red-950 border-red-500 text-red-300"}`}>
                      {s.status}
                    </span>
                  </div>
                  <p className="text-slate-400 text-[11px] flex items-center space-x-1">
                    <MapPin className="w-3 h-3 text-red-400" />
                    <span>{s.address}</span>
                  </p>
                </div>

                {/* Progress bar */}
                <div className="w-48 space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-400">Occupancy</span>
                    <span className="text-slate-200 font-bold">{s.current_occupancy} / {s.total_capacity} ({occPercent}%)</span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full ${occPercent >= 90 ? "bg-red-500" : occPercent >= 70 ? "bg-amber-500" : "bg-emerald-500"}`}
                      style={{ width: `${Math.min(100, occPercent)}%` }}
                    />
                  </div>
                </div>

                {/* Occupancy quick adjustment */}
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => handleUpdateOccupancy(s.id, s.current_occupancy - 5)}
                    className="p-2 bg-[#11192a] hover:bg-slate-800 border border-[#334155] rounded text-slate-300 font-bold"
                    title="Subtract 5 occupants"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-12 text-center font-bold text-slate-100">{s.current_occupancy}</span>
                  <button
                    onClick={() => handleUpdateOccupancy(s.id, s.current_occupancy + 5)}
                    className="p-2 bg-[#11192a] hover:bg-slate-800 border border-[#334155] rounded text-slate-300 font-bold"
                    title="Add 5 occupants"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
