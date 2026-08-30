import React, { useState } from "react";
import { Shield, MapPin, Phone, Navigation } from "lucide-react";
import type { Shelter } from "../../types";
import type { Language } from "../../i18n/translations";
import { translations } from "../../i18n/translations";

interface PublicShelterFinderProps {
  shelters: Shelter[];
  language: Language;
  accessibilityMode: boolean;
}

export const PublicShelterFinder: React.FC<PublicShelterFinderProps> = ({
  shelters,
  language,
  accessibilityMode
}) => {
  const t = translations[language];
  const [accessibleOnly, setAccessibleOnly] = useState<boolean>(false);
  const [medicalOnly, setMedicalOnly] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");

  const filteredShelters = shelters.filter((s) => {
    if (accessibleOnly && !s.accessible_entrance) return false;
    if (medicalOnly && !s.medical_support) return false;
    if (searchTerm && !s.name.toLowerCase().includes(searchTerm.toLowerCase()) && !s.address.toLowerCase().includes(searchTerm.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 font-mono">
      {/* Header & Filter Controls */}
      <div className="bg-[#0f172a] p-5 rounded-lg border border-[#1e293b] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100 flex items-center space-x-2">
              <Shield className="w-5 h-5 text-emerald-400" />
              <span>FIND EMERGENCY RELIEF SHELTERS</span>
            </h2>
            <p className="text-xs text-slate-400">
              Locate verified emergency shelters, cooling centers, and disaster relief pavilions.
            </p>
          </div>

          <div className="text-xs text-slate-400 font-bold">
            {filteredShelters.length} SHELTERS AVAILABLE
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <input
            type="text"
            placeholder="Search shelter name or street..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 min-w-[200px] bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
          />

          <button
            onClick={() => setAccessibleOnly(!accessibleOnly)}
            aria-pressed={accessibleOnly}
            className={`px-3 py-2 rounded text-xs font-bold border transition flex items-center space-x-1.5 min-h-[38px] ${
              accessibleOnly
                ? "bg-emerald-950 border-emerald-500 text-emerald-300"
                : "bg-[#0a0f1c] border-[#1e293b] text-slate-400"
            }`}
          >
            <span>{accessibleOnly ? "☑" : "☐"}</span>
            <span>Wheelchair Accessible Only</span>
          </button>

          <button
            onClick={() => setMedicalOnly(!medicalOnly)}
            aria-pressed={medicalOnly}
            className={`px-3 py-2 rounded text-xs font-bold border transition flex items-center space-x-1.5 min-h-[38px] ${
              medicalOnly
                ? "bg-emerald-950 border-emerald-500 text-emerald-300"
                : "bg-[#0a0f1c] border-[#1e293b] text-slate-400"
            }`}
          >
            <span>{medicalOnly ? "☑" : "☐"}</span>
            <span>Medical Triage Station</span>
          </button>
        </div>
      </div>

      {/* Shelter Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredShelters.map((s) => {
          const occPercent = Math.round((s.current_occupancy / Math.max(1, s.total_capacity)) * 100);
          const isFull = s.status === "FULL" || occPercent >= 95;

          return (
            <div
              key={s.id}
              className={`p-5 rounded-lg border flex flex-col justify-between space-y-4 bg-[#0f172a] ${
                isFull
                  ? "border-amber-700/80"
                  : accessibilityMode
                  ? "border-yellow-400"
                  : "border-[#1e293b] hover:border-slate-600"
              }`}
            >
              {/* Header */}
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">{s.name}</h3>
                    <p className="text-[11px] text-slate-400 flex items-center space-x-1 mt-0.5">
                      <MapPin className="w-3 h-3 text-red-400 shrink-0" />
                      <span>{s.address}</span>
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      isFull
                        ? "bg-red-950 border-red-500 text-red-300"
                        : "bg-emerald-950 border-emerald-500 text-emerald-300"
                    }`}
                  >
                    {isFull ? "FULL CAPACITY" : "OPEN"}
                  </span>
                </div>

                {/* Capacity Bar */}
                <div className="mt-3 space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-400">CURRENT OCCUPANCY</span>
                    <span className="text-slate-200 font-bold">{s.current_occupancy} / {s.total_capacity} beds ({occPercent}%)</span>
                  </div>
                  <div className="w-full h-2 bg-slate-900 rounded overflow-hidden">
                    <div
                      className={`h-full ${
                        occPercent >= 90 ? "bg-red-500" : occPercent >= 70 ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                      style={{ width: `${Math.min(100, occPercent)}%` }}
                    />
                  </div>
                </div>

                {/* Amenities checklist matching Section 14 */}
                <div className="grid grid-cols-2 gap-1.5 pt-3 text-[10px]">
                  <span className={`flex items-center space-x-1 ${s.accessible_entrance ? "text-emerald-300" : "text-slate-600"}`}>
                    <span>{s.accessible_entrance ? "✓" : "✗"}</span>
                    <span>Accessible Entrance</span>
                  </span>
                  <span className={`flex items-center space-x-1 ${s.medical_support ? "text-emerald-300" : "text-slate-600"}`}>
                    <span>{s.medical_support ? "✓" : "✗"}</span>
                    <span>Medical Support</span>
                  </span>
                  <span className={`flex items-center space-x-1 ${s.food_supply ? "text-emerald-300" : "text-slate-600"}`}>
                    <span>{s.food_supply ? "✓" : "✗"}</span>
                    <span>Food Supply</span>
                  </span>
                  <span className={`flex items-center space-x-1 ${s.water_supply ? "text-emerald-300" : "text-slate-600"}`}>
                    <span>{s.water_supply ? "✓" : "✗"}</span>
                    <span>Potable Water</span>
                  </span>
                  <span className={`flex items-center space-x-1 ${s.backup_power ? "text-emerald-300" : "text-slate-600"}`}>
                    <span>{s.backup_power ? "✓" : "✗"}</span>
                    <span>Emergency Power</span>
                  </span>
                </div>
              </div>

              {/* Action */}
              <div className="pt-2 border-t border-[#1e293b] flex items-center justify-between">
                <span className="text-[11px] text-slate-400 flex items-center space-x-1">
                  <Phone className="w-3 h-3 text-slate-500" />
                  <span>{s.contact_phone || "555-0199"}</span>
                </span>
                <a
                  href={`https://maps.google.com/?q=${s.latitude},${s.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 bg-[#11192a] hover:bg-slate-800 border border-[#334155] rounded text-xs text-slate-200 font-bold flex items-center space-x-1.5 min-h-[38px]"
                  aria-label={`Get directions to ${s.name}`}
                >
                  <Navigation className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t.btn_directions}</span>
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
