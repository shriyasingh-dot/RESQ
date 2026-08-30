import React, { useState, useEffect } from "react";
import { Shield, Search, RefreshCw } from "lucide-react";
import type { AuditLog } from "../../types";
import type { Language } from "../../i18n/translations";

interface AuditLogViewerProps {
  language?: Language;
}

export const AuditLogViewer: React.FC<AuditLogViewerProps> = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<string>("ALL");

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const url = selectedRole !== "ALL" 
        ? `http://localhost:8000/api/audit?role=${selectedRole}&limit=100` 
        : `http://localhost:8000/api/audit?limit=100`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (e) {
      console.warn("Failed to fetch audit logs:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [selectedRole]);

  const filteredLogs = logs.filter((l) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      l.actor_name.toLowerCase().includes(term) ||
      l.action.toLowerCase().includes(term) ||
      l.entity_id.toLowerCase().includes(term) ||
      (l.details && l.details.toLowerCase().includes(term))
    );
  });

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6 font-mono text-xs">
      {/* Header */}
      <div className="bg-[#0f172a] p-5 rounded-lg border border-[#1e293b] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-100 flex items-center space-x-2">
            <Shield className="w-5 h-5 text-blue-400" />
            <span>IMMUTABLE OPERATIONAL AUDIT LOG</span>
          </h2>
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="p-2 bg-[#11192a] hover:bg-slate-800 border border-[#334155] rounded text-slate-300 flex items-center space-x-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
        <p className="text-slate-400 text-[11px]">
          Cryptographically recorded dispatch decisions, responder status progressions, state machine overrides, and alert broadcasts.
        </p>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex-1 min-w-[200px] flex items-center bg-[#0a0f1c] border border-[#1e293b] rounded px-3 py-2">
            <Search className="w-3.5 h-3.5 text-slate-500 mr-2 shrink-0" />
            <input
              type="text"
              placeholder="Search actor, action, or tracking ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent border-none outline-none text-slate-200 text-xs w-full"
            />
          </div>

          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-slate-200 font-bold"
          >
            <option value="ALL">All Roles</option>
            <option value="COMMANDER">Commander</option>
            <option value="DISPATCHER">Dispatcher</option>
            <option value="RESPONDER">Responder</option>
            <option value="SYSTEM">System</option>
          </select>
        </div>
      </div>

      {/* Log Entries Table */}
      <div className="bg-[#0f172a] rounded-lg border border-[#1e293b] overflow-hidden">
        <div className="p-3 bg-slate-900 border-b border-[#1e293b] grid grid-cols-12 text-[10px] text-slate-400 font-bold">
          <span className="col-span-2">TIMESTAMP</span>
          <span className="col-span-3">ACTOR & ROLE</span>
          <span className="col-span-3">ACTION & TARGET</span>
          <span className="col-span-4">EVENT DETAILS</span>
        </div>

        <div className="divide-y divide-[#1e293b] max-h-[600px] overflow-y-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No audit records match current filter.</div>
          ) : (
            filteredLogs.map((log) => (
              <div key={log.id} className="p-3 grid grid-cols-12 text-[11px] items-center hover:bg-slate-900/40">
                <span className="col-span-2 text-slate-400 text-[10px]">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span className="col-span-3 text-slate-200 font-bold">
                  {log.actor_name} <span className="text-[9px] text-slate-500">({log.actor_role})</span>
                </span>
                <span className="col-span-3 text-blue-400 font-bold">
                  {log.action} <span className="text-slate-300 font-mono text-[10px] block">{log.entity_id}</span>
                </span>
                <span className="col-span-4 text-slate-300 text-[10px] leading-tight">
                  {log.details}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
