import React, { useState } from "react";
import { AlertTriangle, Send, Trash2 } from "lucide-react";
import type { EmergencyAlert, Shelter } from "../../types";
import type { Language } from "../../i18n/translations";

interface AlertBroadcastCenterProps {
  alerts: EmergencyAlert[];
  shelters: Shelter[];
  language?: Language;
  onRefresh: () => void;
}

export const AlertBroadcastCenter: React.FC<AlertBroadcastCenterProps> = ({
  alerts,
  shelters,
  onRefresh
}) => {
  const [title, setTitle] = useState<string>("");
  const [severity, setSeverity] = useState<"CRITICAL" | "HIGH" | "ADVISORY">("HIGH");
  const [affectedArea, setAffectedArea] = useState<string>("Sector 17 & Downtown");
  const [message, setMessage] = useState<string>("");
  const [recommendedAction, setRecommendedAction] = useState<string>("");
  const [shelterId, setShelterId] = useState<number | undefined>(shelters[0]?.id);
  const [isBroadcasting, setIsBroadcasting] = useState<boolean>(false);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !message) return;
    setIsBroadcasting(true);

    try {
      await fetch("http://localhost:8000/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          severity,
          affected_area: affectedArea,
          message,
          recommended_action: recommendedAction || "Follow instructions from local emergency personnel.",
          shelter_id: shelterId
        })
      });
      setTitle("");
      setMessage("");
      setRecommendedAction("");
      onRefresh();
    } catch (e) {
      console.warn("Failed to broadcast alert:", e);
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleDeactivate = async (id: number) => {
    try {
      await fetch(`http://localhost:8000/api/alerts/${id}`, { method: "DELETE" });
      onRefresh();
    } catch (e) {
      console.warn("Failed to deactivate alert:", e);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6 font-mono text-xs">
      {/* Broadcast Composer */}
      <form onSubmit={handleBroadcast} className="bg-[#0f172a] p-5 rounded-lg border border-red-500/60 space-y-4">
        <div className="flex items-center space-x-2 text-red-400 font-bold border-b border-[#1e293b] pb-3 text-sm">
          <AlertTriangle className="w-5 h-5" />
          <span>COMPOSE MUNICIPAL EMERGENCY BROADCAST</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="text-slate-400 block mb-1">ALERT TITLE</label>
            <input
              type="text"
              required
              placeholder="e.g. FLASH FLOOD EMERGENCY ORDER"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100 font-bold"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">SEVERITY LEVEL</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as any)}
              className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100 font-bold"
            >
              <option value="CRITICAL">◆ CRITICAL (Life Threat)</option>
              <option value="HIGH">● HIGH PRIORITY</option>
              <option value="ADVISORY">■ ADVISORY / WATCH</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="text-slate-400 block mb-1">AFFECTED SECTOR / DISTRICT</label>
            <input
              type="text"
              value={affectedArea}
              onChange={(e) => setAffectedArea(e.target.value)}
              className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1">DESIGNATED EVACUATION SHELTER</label>
            <select
              value={shelterId}
              onChange={(e) => setShelterId(parseInt(e.target.value))}
              className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100"
            >
              {shelters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.current_occupancy}/{s.total_capacity})
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-full">
            <label className="text-slate-400 block mb-1">EMERGENCY MESSAGE</label>
            <textarea
              rows={2}
              required
              placeholder="Describe emergency conditions and mandatory precautions..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100"
            />
          </div>

          <div className="col-span-full">
            <label className="text-slate-400 block mb-1">RECOMMENDED ACTION</label>
            <input
              type="text"
              placeholder="e.g. Move to upper floors immediately or proceed to Municipal Relief Center."
              value={recommendedAction}
              onChange={(e) => setRecommendedAction(e.target.value)}
              className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isBroadcasting}
          className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded flex items-center space-x-2 min-h-[44px]"
        >
          <Send className="w-4 h-4" />
          <span>{isBroadcasting ? "TRANSMITTING..." : "BROADCAST ALERT TO PUBLIC & RESPONDERS"}</span>
        </button>
      </form>

      {/* Active Broadcasts Table */}
      <div className="bg-[#0f172a] rounded-lg border border-[#1e293b] overflow-hidden">
        <div className="p-4 border-b border-[#1e293b]">
          <h3 className="font-bold text-slate-100">CURRENT ACTIVE BROADCASTS ({alerts.length})</h3>
        </div>
        <div className="divide-y divide-[#1e293b]">
          {alerts.map((a) => (
            <div key={a.id} className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-slate-100">{a.title}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-red-950 text-red-300 font-bold border border-red-500">
                    {a.severity}
                  </span>
                </div>
                <p className="text-slate-400 text-[11px]">{a.message}</p>
                <span className="text-slate-500 text-[10px]">Zone: {a.affected_area}</span>
              </div>

              <button
                onClick={() => handleDeactivate(a.id)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-red-950 border border-slate-700 hover:border-red-500 text-slate-300 hover:text-red-300 rounded flex items-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Deactivate</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
