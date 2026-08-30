import React, { useState, useEffect } from "react";
import {
  Shield,
  Activity,
  Clock,
  AlertTriangle,
  Navigation,
  FileText,
  Radio,
  Building,
  HeartPulse
} from "lucide-react";
import type { UserRole, Incident, SimulationState } from "./types";
import type { Language } from "./i18n/translations";
import { translations } from "./i18n/translations";
import { offlineSyncEngine } from "./services/offlineSync";

import { Header } from "./components/Header";
import { ThreeTapEmergencyWizard } from "./components/PublicPortal/ThreeTapEmergencyWizard";
import { RequestTracker } from "./components/PublicPortal/RequestTracker";
import { PublicShelterFinder } from "./components/PublicPortal/PublicShelterFinder";
import { PublicAlertsFeed } from "./components/PublicPortal/PublicAlertsFeed";
import { ResponderMobileView } from "./components/ResponderApp/ResponderMobileView";
import { ShelterDashboard } from "./components/ShelterManager/ShelterDashboard";
import { AlertBroadcastCenter } from "./components/AlertManager/AlertBroadcastCenter";
import { AuditLogViewer } from "./components/Audit/AuditLogViewer";
import { AllocationRecommendationModal } from "./components/CommandCenter/AllocationRecommendationModal";
import { TacticalLeafletMap } from "./components/CommandCenter/TacticalLeafletMap";
import { WeatherHazardBanner } from "./components/CommandCenter/WeatherHazardBanner";

export const App: React.FC = () => {
  // Global State
  const [role, setRole] = useState<UserRole>("COMMANDER");
  const [language, setLanguage] = useState<Language>("en");
  const [accessibilityMode, setAccessibilityMode] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("command-center");
  const [trackedCode, setTrackedCode] = useState<string>("");
  const [selectedIncidentForAlloc, setSelectedIncidentForAlloc] = useState<Incident | null>(null);

  // Connectivity & Sync State
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  // Simulation & Operations Data State
  const [simState, setSimState] = useState<SimulationState | null>(null);
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(null);
  const [selectedFilterSector, setSelectedFilterSector] = useState<string>("ALL");
  const [selectedFilterPriority, setSelectedFilterPriority] = useState<string>("ALL");
  const [mapLayerIncidents, setMapLayerIncidents] = useState<boolean>(true);
  const [mapLayerFleet, setMapLayerFleet] = useState<boolean>(true);
  const [mapLayerHospitals, setMapLayerHospitals] = useState<boolean>(true);
  const [mapLayerShelters, setMapLayerShelters] = useState<boolean>(true);

  // AI Copilot state
  const [copilotTranscript, setCopilotTranscript] = useState<string>("");
  const [copilotResult, setCopilotResult] = useState<any>(null);
  const [isCopilotLoading, setIsCopilotLoading] = useState<boolean>(false);

  // Subscribe to offline sync engine
  useEffect(() => {
    const unsub = offlineSyncEngine.subscribe((online, count) => {
      setIsOnline(online);
      setPendingSyncCount(count);
    });
    return unsub;
  }, []);

  // Fetch initial telemetry & establish WebSocket connection
  const fetchState = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/simulation/state");
      if (res.ok) {
        const data = await res.json();
        setSimState(data);
      }
    } catch (e) {
      console.warn("Failed to fetch initial state:", e);
    }
  };

  useEffect(() => {
    fetchState();
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket("ws://localhost:8000/ws/simulation");
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.metrics) {
            setSimState(data);
          }
        } catch (err) {
          console.warn("WS parse error:", err);
        }
      };
    } catch (e) {
      console.warn("WebSocket init error:", e);
    }

    return () => {
      if (ws) ws.close();
    };
  }, []);

  const t = translations[language];

  // Quick navigation adapt based on role selection
  useEffect(() => {
    if (role === "PUBLIC" && activeTab === "command-center") {
      setActiveTab("report");
    } else if (role === "RESPONDER" && activeTab === "command-center") {
      setActiveTab("responder-app");
    } else if (role === "RESOURCE_MGR" && activeTab === "command-center") {
      setActiveTab("shelter-mgr");
    }
  }, [role]);

  const handleToggleSim = async () => {
    if (!simState) return;
    const endpoint = simState.running ? "stop" : "start";
    await fetch(`http://localhost:8000/api/simulation/${endpoint}`, { method: "POST" });
    fetchState();
  };

  const handleEscalateIncident = async (incId: number) => {
    await fetch(`http://localhost:8000/api/incidents/${incId}/escalate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor_name: "Commander Console", reason: "Direct command escalation triggered." })
    });
    fetchState();
  };

  const handleTriageCopilot = async (text: string) => {
    setCopilotTranscript(text);
    setIsCopilotLoading(true);
    try {
      const res = await fetch("http://localhost:8000/api/ai/triage-transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: text })
      });
      if (res.ok) {
        const data = await res.json();
        setCopilotResult(data);
      }
    } catch (e) {
      console.warn("AI Triage failed:", e);
    } finally {
      setIsCopilotLoading(false);
    }
  };

  const filteredIncidents = (simState?.incidents || []).filter((inc) => {
    if (selectedFilterSector !== "ALL" && inc.sector !== selectedFilterSector) return false;
    if (selectedFilterPriority !== "ALL" && inc.priority_level !== selectedFilterPriority) return false;
    return true;
  });

  return (
    <div
      className={`min-h-screen flex flex-col antialiased ${
        accessibilityMode
          ? "bg-black text-white font-sans text-base"
          : "bg-[#080d1a] text-slate-100 font-sans text-xs"
      }`}
    >
      {/* Universal Header */}
      <Header
        currentRole={role}
        setRole={setRole}
        language={language}
        setLanguage={setLanguage}
        accessibilityMode={accessibilityMode}
        setAccessibilityMode={setAccessibilityMode}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        onSyncNow={() => offlineSyncEngine.syncNow()}
        activeScenario={simState?.active_scenario || "NORMAL"}
        simRunning={simState?.running || false}
        onToggleSim={handleToggleSim}
      />

      {/* Primary Tab Navigation Bar */}
      <nav
        aria-label="Operations Navigation"
        className="flex items-center px-6 border-b border-[#1e293b] bg-[#0a1020] space-x-1 overflow-x-auto shrink-0"
      >
        {[
          { id: "command-center", label: t.nav_command, icon: Activity, roles: ["COMMANDER", "DISPATCHER"] },
          { id: "report", label: t.nav_report, icon: AlertTriangle, roles: ["PUBLIC", "COMMANDER", "DISPATCHER"] },
          { id: "track", label: t.nav_track, icon: Clock, roles: ["PUBLIC", "COMMANDER", "DISPATCHER"] },
          { id: "shelters", label: t.nav_shelters, icon: Building, roles: ["PUBLIC", "COMMANDER", "RESOURCE_MGR"] },
          { id: "alerts", label: t.nav_alerts, icon: Radio, roles: ["PUBLIC", "COMMANDER", "DISPATCHER"] },
          { id: "responder-app", label: t.nav_responders, icon: Navigation, roles: ["RESPONDER", "COMMANDER", "DISPATCHER"] },
          { id: "shelter-mgr", label: "Shelter Operations", icon: Building, roles: ["RESOURCE_MGR", "COMMANDER"] },
          { id: "alert-mgr", label: "Broadcast Center", icon: Radio, roles: ["COMMANDER", "DISPATCHER"] },
          { id: "audit", label: t.nav_audit, icon: FileText, roles: ["COMMANDER", "DISPATCHER"] },
          { id: "ai-copilot", label: t.nav_ai_copilot, icon: HeartPulse, roles: ["COMMANDER", "DISPATCHER"] }
        ]
          .filter((item) => item.roles.includes(role))
          .map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 py-3 px-4 text-xs font-mono font-bold border-b-2 transition whitespace-nowrap min-h-[44px] ${
                  isActive
                    ? "border-red-500 text-red-400 bg-red-950/20"
                    : "border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {/* Main View Area */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {/* PUBLIC PORTAL: 3-TAP EMERGENCY REPORT */}
        {activeTab === "report" && (
          <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-900/40 flex items-center justify-center">
            <ThreeTapEmergencyWizard
              language={language}
              onReportSuccess={(code) => {
                setTrackedCode(code);
                setActiveTab("track");
              }}
            />
          </div>
        )}

        {/* PUBLIC PORTAL: TRACK */}
        {activeTab === "track" && (
          <div className="flex-1 overflow-y-auto p-6">
            <RequestTracker
              initialCode={trackedCode}
              language={language}
              accessibilityMode={accessibilityMode}
            />
          </div>
        )}

        {/* PUBLIC PORTAL: SHELTERS */}
        {activeTab === "shelters" && (
          <div className="flex-1 overflow-y-auto p-6">
            <PublicShelterFinder
              shelters={simState?.shelters || []}
              language={language}
              accessibilityMode={accessibilityMode}
            />
          </div>
        )}

        {/* PUBLIC PORTAL: ALERTS */}
        {activeTab === "alerts" && (
          <div className="flex-1 overflow-y-auto p-6">
            <PublicAlertsFeed
              alerts={simState?.alerts || []}
              shelters={simState?.shelters || []}
              language={language}
              onSelectShelterTab={() => setActiveTab("shelters")}
            />
          </div>
        )}

        {/* RESPONDER MOBILE UI */}
        {activeTab === "responder-app" && (
          <div className="flex-1 overflow-y-auto p-6">
            <ResponderMobileView
              responders={simState?.responders || []}
              incidents={simState?.incidents || []}
              language={language}
              accessibilityMode={accessibilityMode}
              onRefresh={fetchState}
            />
          </div>
        )}

        {/* SHELTER MANAGER */}
        {activeTab === "shelter-mgr" && (
          <div className="flex-1 overflow-y-auto p-6">
            <ShelterDashboard
              shelters={simState?.shelters || []}
              language={language}
              onRefresh={fetchState}
            />
          </div>
        )}

        {/* BROADCAST ALERT CENTER */}
        {activeTab === "alert-mgr" && (
          <div className="flex-1 overflow-y-auto p-6">
            <AlertBroadcastCenter
              alerts={simState?.alerts || []}
              shelters={simState?.shelters || []}
              language={language}
              onRefresh={fetchState}
            />
          </div>
        )}

        {/* AUDIT LOG VIEWER */}
        {activeTab === "audit" && (
          <div className="flex-1 overflow-y-auto p-6">
            <AuditLogViewer language={language} />
          </div>
        )}

        {/* FREE AI COPILOT WORKBENCH */}
        {activeTab === "ai-copilot" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6 font-mono text-xs max-w-5xl mx-auto">
            <div className="bg-[#0f172a] p-5 rounded-lg border border-[#1e293b] space-y-3">
              <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                <HeartPulse className="w-5 h-5 text-red-500" />
                <span>FREE AI EMERGENCY COPILOT & TRANSCRIPT TRIAGE</span>
              </h2>
              <p className="text-slate-400 text-[11px]">
                Powered by 100% Free Open-Source Medical Heuristics (Zero API keys / Zero cost required).
              </p>

              {/* Presets */}
              <div className="space-y-1 pt-2">
                <span className="text-[10px] text-slate-500 font-bold">1-CLICK 911 CALL SAMPLES:</span>
                <div className="flex flex-wrap gap-2">
                  {[
                    "Multi-car pileup on Highway 9 with 3 victims trapped and severe bleeding",
                    "64-year-old male sudden cardiac arrest with bystander CPR in progress",
                    "Chemical warehouse fire with hazardous toxic fumes and 4 workers unaccounted for",
                    "78-year-old female sudden onset facial droop and right-sided hemiparesis"
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleTriageCopilot(preset)}
                      className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 border border-[#1e293b] rounded text-[11px] text-slate-300 text-left"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input */}
              <div className="pt-2">
                <textarea
                  rows={3}
                  value={copilotTranscript}
                  onChange={(e) => setCopilotTranscript(e.target.value)}
                  placeholder="Enter raw 911 caller description or dispatch audio transcript..."
                  className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2.5 text-slate-100"
                />
                <button
                  onClick={() => handleTriageCopilot(copilotTranscript)}
                  disabled={isCopilotLoading || !copilotTranscript}
                  className="mt-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded flex items-center space-x-1.5"
                >
                  <span>{isCopilotLoading ? "ANALYZING TRANSCRIPT..." : "TRIAGE WITH FREE AI ENGINE"}</span>
                </button>
              </div>
            </div>

            {/* Result */}
            {copilotResult && (
              <div className="bg-[#0f172a] p-5 rounded-lg border border-emerald-500/60 space-y-4">
                <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
                  <span className="font-bold text-slate-100 text-sm">{copilotResult.incident_type}</span>
                  <span className="px-2.5 py-1 bg-red-950 border border-red-500 text-red-300 rounded font-bold">
                    {copilotResult.severity} • Score: {copilotResult.urgency}/10
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-900 rounded border border-[#1e293b]">
                    <span className="text-[10px] text-slate-500 block">SUGGESTED UNIT</span>
                    <span className="font-bold text-slate-200">{copilotResult.suggested_unit}</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded border border-[#1e293b]">
                    <span className="text-[10px] text-slate-500 block">ESTIMATED VICTIMS</span>
                    <span className="font-bold text-slate-200">{copilotResult.patient_count}</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded border border-[#1e293b]">
                    <span className="text-[10px] text-slate-500 block">AI ENGINE</span>
                    <span className="font-bold text-emerald-400">{copilotResult.ai_provider}</span>
                  </div>
                </div>

                <div className="p-3 bg-slate-900 rounded border border-[#1e293b] space-y-1">
                  <span className="text-[10px] text-amber-400 font-bold block">IMMEDIATE DISPATCH PROTOCOLS:</span>
                  <ul className="list-disc list-inside text-slate-200 space-y-0.5">
                    {copilotResult.immediate_actions?.map((act: string, idx: number) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {/* COMMAND CENTER DASHBOARD */}
        {activeTab === "command-center" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Real-time Weather Context & Hazard Pressure */}
            <WeatherHazardBanner />

            {/* KPI Top Row */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 p-4 bg-[#090e1c] border-b border-[#1e293b] shrink-0 font-mono text-xs">
              <div className="p-3 bg-[#0f172a] rounded border border-[#1e293b]">
                <span className="text-[10px] text-slate-400 block">{t.kpi_active}</span>
                <span className="text-lg font-bold text-slate-100">{simState?.metrics.active_incidents || 0}</span>
              </div>
              <div className="p-3 bg-[#0f172a] rounded border border-red-500/50">
                <span className="text-[10px] text-red-400 block font-bold">◆ {t.kpi_critical}</span>
                <span className="text-lg font-bold text-red-400">{simState?.metrics.critical_incidents || 0}</span>
              </div>
              <div className="p-3 bg-[#0f172a] rounded border border-[#1e293b]">
                <span className="text-[10px] text-slate-400 block">{t.kpi_responders}</span>
                <span className="text-lg font-bold text-blue-400">{simState?.metrics.active_responders || 0}</span>
              </div>
              <div className="p-3 bg-[#0f172a] rounded border border-[#1e293b]">
                <span className="text-[10px] text-slate-400 block">{t.kpi_fleet}</span>
                <span className="text-lg font-bold text-emerald-400">{simState?.metrics.available_resources || 0}</span>
              </div>
              <div className="p-3 bg-[#0f172a] rounded border border-[#1e293b]">
                <span className="text-[10px] text-slate-400 block">{t.kpi_avg_resp}</span>
                <span className="text-lg font-bold text-slate-200">{simState?.metrics.avg_response_time || "6m 45s"}</span>
              </div>
              <div className="p-3 bg-[#0f172a] rounded border border-[#1e293b]">
                <span className="text-[10px] text-slate-400 block">{t.kpi_shelters}</span>
                <span className="text-lg font-bold text-purple-400">{simState?.metrics.shelter_capacity || "48%"}</span>
              </div>
            </div>

            {/* Operations Main Grid: Map & Priority Incident Queue */}
            <div className="flex-1 flex overflow-hidden">
              {/* Tactical Operations Map */}
              <div className="flex-1 relative flex flex-col">
                {/* Map Layer Controls Strip */}
                <div className="absolute top-3 right-3 z-[1000] bg-[#0c1322]/90 backdrop-blur border border-[#1e293b] p-2 rounded flex items-center space-x-3 font-mono text-[11px]">
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mapLayerIncidents}
                      onChange={(e) => setMapLayerIncidents(e.target.checked)}
                      className="accent-red-500"
                    />
                    <span className="text-red-300">Incidents</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mapLayerFleet}
                      onChange={(e) => setMapLayerFleet(e.target.checked)}
                      className="accent-blue-500"
                    />
                    <span className="text-blue-300">Fleet</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mapLayerHospitals}
                      onChange={(e) => setMapLayerHospitals(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span className="text-emerald-300">Hospitals</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mapLayerShelters}
                      onChange={(e) => setMapLayerShelters(e.target.checked)}
                      className="accent-purple-500"
                    />
                    <span className="text-purple-300">Shelters</span>
                  </label>
                </div>

                <div className="flex-1 w-full h-full relative">
                  <TacticalLeafletMap
                    incidents={simState?.incidents || []}
                    resources={simState?.resources || []}
                    hospitals={simState?.hospitals || []}
                    shelters={simState?.shelters || []}
                    layerIncidents={mapLayerIncidents}
                    layerFleet={mapLayerFleet}
                    layerHospitals={mapLayerHospitals}
                    layerShelters={mapLayerShelters}
                    onSelectIncident={(id) => setSelectedIncidentId(id)}
                  />
                </div>
              </div>

              {/* Priority Incident Queue Sidebar */}
              <aside className="w-96 bg-[#0a0f1d] border-l border-[#1e293b] flex flex-col font-mono text-xs">
                {/* Header with Filters */}
                <div className="p-3 border-b border-[#1e293b] space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-slate-100 flex items-center space-x-1.5">
                      <Shield className="w-4 h-4 text-red-500" />
                      <span>PRIORITY INCIDENT QUEUE</span>
                    </h2>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">
                      {filteredIncidents.length} Active
                    </span>
                  </div>

                  <div className="flex space-x-2">
                    <select
                      value={selectedFilterPriority}
                      onChange={(e) => setSelectedFilterPriority(e.target.value)}
                      className="flex-1 bg-[#11192a] border border-[#1e293b] rounded p-1 text-[11px] text-slate-200"
                    >
                      <option value="ALL">All Priorities</option>
                      <option value="P1">P1 Critical</option>
                      <option value="P2">P2 High</option>
                      <option value="P3">P3 Medium</option>
                      <option value="P4">P4 Low</option>
                    </select>

                    <select
                      value={selectedFilterSector}
                      onChange={(e) => setSelectedFilterSector(e.target.value)}
                      className="flex-1 bg-[#11192a] border border-[#1e293b] rounded p-1 text-[11px] text-slate-200"
                    >
                      <option value="ALL">All Sectors</option>
                      <option value="Downtown">Downtown</option>
                      <option value="North Sector">North Sector</option>
                      <option value="East Sector">East Sector</option>
                      <option value="West Sector">West Sector</option>
                    </select>
                  </div>
                </div>

                {/* Queue Cards List */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 divide-y divide-[#1e293b]/50">
                  {filteredIncidents.length === 0 ? (
                    <div className="p-8 text-center text-slate-500">No active incidents in queue.</div>
                  ) : (
                    filteredIncidents.map((inc) => {
                      const isP1 = inc.priority_level === "P1" || inc.severity === "CRITICAL";
                      return (
                        <div
                          key={inc.id}
                          onClick={() => setSelectedIncidentId(inc.id)}
                          className={`p-3 rounded border cursor-pointer transition space-y-2 ${
                            selectedIncidentId === inc.id
                              ? "bg-slate-900 border-red-500 ring-1 ring-red-500/50"
                              : "bg-[#0f172a] border-[#1e293b] hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-1.5">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                  isP1
                                    ? "bg-red-950 border-red-500 text-red-300"
                                    : "bg-amber-950 border-amber-500 text-amber-300"
                                }`}
                              >
                                {inc.priority_level === "P1" ? "◆ P1" : inc.priority_level === "P2" ? "● P2" : "■ P3"}
                              </span>
                              <span className="font-bold text-slate-200 text-xs">{inc.tracking_code}</span>
                            </div>

                            <span className="text-[10px] text-slate-500">
                              {Math.round(inc.waiting_time / 60)}m ago
                            </span>
                          </div>

                          <div className="space-y-0.5 text-[11px]">
                            <div className="text-slate-100 font-bold">{inc.incident_type}</div>
                            <div className="text-slate-400 text-[10px] truncate">{inc.address}</div>
                            <div className="text-slate-500 text-[10px]">
                              Status: <strong className="text-slate-300">{inc.status}</strong> • {inc.patient_count} victim(s)
                            </div>
                          </div>

                          {/* Quick Action Buttons */}
                          <div className="pt-1 flex items-center justify-between border-t border-[#1e293b]/60">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIncidentForAlloc(inc);
                              }}
                              className="px-2.5 py-1 bg-red-950/80 hover:bg-red-900 border border-red-500 text-red-300 rounded text-[10px] font-bold"
                            >
                              Dispatch Unit
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEscalateIncident(inc.id);
                              }}
                              className="px-2 py-1 bg-slate-900 hover:bg-slate-800 border border-[#334155] text-amber-400 rounded text-[10px]"
                            >
                              Escalate
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

      {/* Allocation Recommendation Modal */}
      {selectedIncidentForAlloc && (
        <AllocationRecommendationModal
          incident={selectedIncidentForAlloc}
          onClose={() => setSelectedIncidentForAlloc(null)}
          onDispatchSuccess={() => {
            fetchState();
            setSelectedIncidentForAlloc(null);
          }}
        />
      )}
    </div>
  );
};

export default App;
