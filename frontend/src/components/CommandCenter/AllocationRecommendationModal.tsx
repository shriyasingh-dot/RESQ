import React, { useState, useEffect } from "react";
import { X, Shield, CheckCircle } from "lucide-react";
import type { Incident } from "../../types";

interface AllocationRecommendationModalProps {
  incident: Incident;
  onClose: () => void;
  onDispatchSuccess: () => void;
}

export const AllocationRecommendationModal: React.FC<AllocationRecommendationModalProps> = ({
  incident,
  onClose,
  onDispatchSuccess
}) => {
  const [recommendations, setRecommendations] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedResourceId, setSelectedResourceId] = useState<number | null>(null);
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | null>(null);
  const [isAssigning, setIsAssigning] = useState<boolean>(false);

  useEffect(() => {
    const fetchRecommendations = async () => {
      try {
        const res = await fetch(`http://localhost:8000/api/incidents/${incident.id}/recommendations`);
        if (res.ok) {
          const data = await res.json();
          setRecommendations(data);
          if (data.recommended_resources?.length > 0) {
            setSelectedResourceId(data.recommended_resources[0].resource_id);
          }
          if (data.recommended_hospitals?.length > 0) {
            setSelectedHospitalId(data.recommended_hospitals[0].hospital_id);
          }
        }
      } catch (e) {
        console.warn("Failed to fetch recommendations:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchRecommendations();
  }, [incident.id]);

  const handleConfirmAssignment = async () => {
    if (!selectedResourceId) return;
    setIsAssigning(true);

    try {
      await fetch(`http://localhost:8000/api/incidents/${incident.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resource_id: selectedResourceId,
          hospital_id: selectedHospitalId,
          actor_name: "Dispatcher Console",
          notes: "Assignment confirmed via transparent optimization recommendation."
        })
      });
      onDispatchSuccess();
      onClose();
    } catch (e) {
      console.warn("Assignment failed:", e);
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="alloc-modal-title"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
    >
      <div className="bg-[#0f172a] border border-red-500/80 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto font-mono text-xs p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
          <div className="flex items-center space-x-2">
            <Shield className="w-5 h-5 text-red-500" />
            <div>
              <h2 id="alloc-modal-title" className="text-sm font-bold text-slate-100">
                DISPATCH ALLOCATION RECOMMENDATIONS
              </h2>
              <span className="text-[10px] text-slate-400">
                {incident.tracking_code} • {incident.incident_type} ({incident.priority_level} {incident.severity})
              </span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400">Evaluating multi-criteria resource rankings...</div>
        ) : (
          <div className="space-y-4">
            {/* Candidate Resources List */}
            <div className="space-y-2">
              <span className="text-slate-300 font-bold block">
                RECOMMENDED EMERGENCY UNITS (RANKED BY RESQ OPTIMIZER):
              </span>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {recommendations?.recommended_resources?.length === 0 ? (
                  <div className="p-4 text-center bg-slate-900 rounded border border-[#1e293b] text-slate-500">
                    No idle units currently available in radius.
                  </div>
                ) : (
                  recommendations?.recommended_resources?.map((res: any, idx: number) => {
                    const isSelected = selectedResourceId === res.resource_id;
                    return (
                      <div
                        key={res.resource_id}
                        onClick={() => setSelectedResourceId(res.resource_id)}
                        className={`p-3 rounded border cursor-pointer transition space-y-1 ${
                          isSelected
                            ? "bg-red-950/60 border-red-500 text-slate-100 ring-2 ring-red-500/50"
                            : "bg-slate-900/80 border-[#1e293b] text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-red-400">#{idx + 1} {res.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {res.type}
                            </span>
                          </div>
                          <span className="text-emerald-400 font-bold">
                            ETA: {res.eta_minutes} min ({res.distance_km} km)
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-300">{res.justification}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Receiving Hospitals List */}
            <div className="space-y-2 pt-2 border-t border-[#1e293b]">
              <span className="text-slate-300 font-bold block">
                RECEIVING HOSPITAL INTAKE SELECTION:
              </span>
              <div className="grid grid-cols-2 gap-2">
                {recommendations?.recommended_hospitals?.map((h: any) => {
                  const isSelected = selectedHospitalId === h.hospital_id;
                  return (
                    <div
                      key={h.hospital_id}
                      onClick={() => setSelectedHospitalId(h.hospital_id)}
                      className={`p-2.5 rounded border cursor-pointer text-[11px] space-y-1 ${
                        isSelected
                          ? "bg-blue-950/60 border-blue-500 text-slate-100"
                          : "bg-slate-900 border-[#1e293b] text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      <div className="font-bold text-blue-300 flex items-center justify-between">
                        <span>{h.name}</span>
                        <span className="text-[9px] px-1 bg-slate-800 rounded">Level {h.trauma_level}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ED Load: {Math.round(h.ed_load * 100)}% • Free ICU: {h.icu_available}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Confirm Dispatch Button */}
            <div className="pt-3 border-t border-[#1e293b] flex items-center justify-end space-x-3">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-[#11192a] border border-[#334155] rounded text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAssignment}
                disabled={isAssigning || !selectedResourceId}
                className="px-6 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded flex items-center space-x-1.5"
              >
                <CheckCircle className="w-4 h-4" />
                <span>{isAssigning ? "DISPATCHING..." : "CONFIRM DISPATCH & ROUTE"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
