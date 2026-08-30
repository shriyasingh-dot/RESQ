import React, { useState, useEffect, useRef } from "react";
import L from "leaflet";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  MapPin,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Square,
  TrendingUp,
  Truck
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from "recharts";

export default function App() {
  const [activeTab, setActiveTab] = useState<string>("command-center");
  const [simState, setSimState] = useState<any>(null);
  const [selectedIncident, setSelectedIncident] = useState<any>(null);
  
  // Custom states for ML, what-if, benchmarking, analytics
  const [demandForecast, setDemandForecast] = useState<any[]>([]);
  const [hospitalForecast, setHospitalForecast] = useState<any[]>([]);
  const [mlMetrics, setMlMetrics] = useState<any>(null);
  const [comparisonData, setComparisonData] = useState<any>(null);
  const [whatIfScenario, setWhatIfScenario] = useState<string>("MASS_CASUALTY");
  const [whatIfResult, setWhatIfResult] = useState<any>(null);

  // Free AI Copilot & Triage state
  const [aiProviders, setAiProviders] = useState<any[]>([]);
  const [selectedAiProvider, setSelectedAiProvider] = useState<string>("LOCAL_OFFLINE");
  const [callTranscript, setCallTranscript] = useState<string>(
    "911 Caller: We have a major 3-car pileup on Highway 9 near exit 4! Three people are injured, one person is trapped inside a sedan with heavy bleeding from the head, another passenger is complaining of severe chest pain and difficulty breathing. We need ambulances immediately!"
  );
  const [aiTriageResult, setAiTriageResult] = useState<any>(null);
  const [isAnalyzingCall, setIsAnalyzingCall] = useState<boolean>(false);
  const [dispatchStatusMsg, setDispatchStatusMsg] = useState<string>("");
  
  // Simulation settings
  const [speed, setSpeed] = useState<number>(1);
  const [scenario, setScenario] = useState<string>("NORMAL");
  const [strategy, setStrategy] = useState<string>("RESQ_OPTIMIZATION");
  const [isWebSocketConnected, setIsWebSocketConnected] = useState<boolean>(false);

  // Manual incident form
  const [showManualForm, setShowManualForm] = useState(false);
  const [formLat, setFormLat] = useState("40.75");
  const [formLng, setFormLng] = useState("-73.97");
  const [formType, setFormType] = useState("Road Accident");
  const [formUrgency, setFormUrgency] = useState("8");
  const [formPatients, setFormPatients] = useState("2");

  // Leaflet refs
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const markersGroup = useRef<L.LayerGroup | null>(null);
  const routesGroup = useRef<L.LayerGroup | null>(null);

  // 1. Fetch simulation state and periodic data
  const fetchStateHttp = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/simulation/state");
      const data = await res.json();
      setSimState(data);
    } catch (e) {
      console.warn("Failed to fetch simulation state via HTTP:", e);
    }
  };

  const fetchMLPredictions = async () => {
    try {
      const dRes = await fetch("http://localhost:8000/api/predictions/demand");
      const dData = await dRes.json();
      setDemandForecast(dData);

      const hRes = await fetch("http://localhost:8000/api/predictions/hospital-load");
      const hData = await hRes.json();
      setHospitalForecast(hData);

      const mRes = await fetch("http://localhost:8000/api/ml/metrics");
      const mData = await mRes.json();
      setMlMetrics(mData);
    } catch (e) {
      console.warn("Failed to fetch ML predictions:", e);
    }
  };

  const fetchBenchmarkingData = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/analytics/comparison");
      const data = await res.json();
      
      // Reshape for charts
      const formatted = data.strategies.map((strat: string, idx: number) => ({
        name: strat,
        avgResponse: Math.round(data.avg_response_time[idx] / 60),
        critResponse: Math.round(data.critical_response_time[idx] / 60),
        utilization: data.fleet_utilization[idx],
        coverage: data.coverage_score[idx],
        overload: data.hospital_overload[idx],
      }));
      setComparisonData(formatted);
    } catch (e) {
      console.warn("Failed to fetch benchmarking data:", e);
    }
  };

  const fetchAiProviders = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/ai/providers");
      const data = await res.json();
      setAiProviders(data.providers || []);
      if (data.active_provider) {
        setSelectedAiProvider(data.active_provider);
      }
    } catch (e) {
      console.warn("Failed to fetch AI providers:", e);
    }
  };

  const analyzeEmergencyCall = async (textToAnalyze?: string, providerToUse?: string) => {
    setIsAnalyzingCall(true);
    setDispatchStatusMsg("");
    try {
      const res = await fetch("http://localhost:8000/api/ai/triage-transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: textToAnalyze || callTranscript,
          provider: providerToUse || selectedAiProvider
        })
      });
      const data = await res.json();
      setAiTriageResult(data);
    } catch (e) {
      console.error("AI Triage analysis failed:", e);
    } finally {
      setIsAnalyzingCall(false);
    }
  };

  const dispatchFromAiTriage = async () => {
    if (!aiTriageResult) return;
    try {
      const res = await fetch("http://localhost:8000/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: 40.75 + (Math.random() - 0.5) * 0.04,
          longitude: -73.97 + (Math.random() - 0.5) * 0.04,
          incident_type: aiTriageResult.incident_type,
          urgency: aiTriageResult.urgency,
          patient_count: aiTriageResult.patient_count
        })
      });
      if (res.ok) {
        setDispatchStatusMsg("✓ Incident dispatched successfully & queued for Hungarian optimization!");
        fetchStateHttp();
      }
    } catch (e) {
      console.error("Failed to dispatch AI incident:", e);
    }
  };

  // 2. WebSocket management
  useEffect(() => {
    let ws: WebSocket;
    let fallbackInterval: ReturnType<typeof setInterval> | undefined;

    const connectWS = () => {
      ws = new WebSocket("ws://localhost:8000/ws/simulation");
      
      ws.onopen = () => {
        setIsWebSocketConnected(true);
        console.log("WebSocket connected");
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data && data.incidents) {
          setSimState(data);
        }
      };

      ws.onclose = () => {
        setIsWebSocketConnected(false);
        console.warn("WebSocket closed. Falling back to HTTP polling...");
        fallbackInterval = setInterval(fetchStateHttp, 1000);
      };

      ws.onerror = (err) => {
        console.error("WebSocket error:", err);
        ws.close();
      };
    };

    connectWS();
    
    // Fetch initial non-state properties
    fetchMLPredictions();
    fetchBenchmarkingData();
    fetchAiProviders();
    const forecastInterval = setInterval(fetchMLPredictions, 10000);

    return () => {
      if (ws) ws.close();
      if (fallbackInterval) clearInterval(fallbackInterval);
      clearInterval(forecastInterval);
    };
  }, []);

  // Update backend settings
  const applySettings = async (newSpeed: number, newScenario: string, newStrat: string) => {
    try {
      await fetch("http://localhost:8000/api/simulation/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ speed: newSpeed, scenario: newScenario, strategy: newStrat })
      });
      setSpeed(newSpeed);
      setScenario(newScenario);
      setStrategy(newStrat);
      fetchStateHttp();
    } catch (e) {
      console.error("Failed to update simulation settings:", e);
    }
  };

  const startSim = async () => {
    try {
      await fetch("http://localhost:8000/api/simulation/start", { method: "POST" });
      fetchStateHttp();
    } catch (e) {
      console.error(e);
    }
  };

  const stopSim = async () => {
    try {
      await fetch("http://localhost:8000/api/simulation/stop", { method: "POST" });
      fetchStateHttp();
    } catch (e) {
      console.error(e);
    }
  };

  const handleManualIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("http://localhost:8000/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: parseFloat(formLat),
          longitude: parseFloat(formLng),
          incident_type: formType,
          urgency: parseFloat(formUrgency),
          patient_count: parseInt(formPatients)
        })
      });
      if (res.ok) {
        setShowManualForm(false);
        fetchStateHttp();
      }
    } catch (e) {
      console.error("Failed to create manual incident:", e);
    }
  };

  const handleWhatIfRun = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/scenarios/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: whatIfScenario })
      });
      const data = await res.json();
      setWhatIfResult(data);
    } catch (e) {
      console.error(e);
    }
  };

  // 3. Leaflet Map setup & updates
  useEffect(() => {
    if (mapRef.current && !leafletMap.current) {
      // Create map
      leafletMap.current = L.map(mapRef.current, {
        center: [40.7500, -73.9700],
        zoom: 13,
        zoomControl: true,
        attributionControl: false
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18
      }).addTo(leafletMap.current);

      markersGroup.current = L.layerGroup().addTo(leafletMap.current);
      routesGroup.current = L.layerGroup().addTo(leafletMap.current);
    }
  }, []);

  // Sync map markers on state update
  useEffect(() => {
    if (!simState || !leafletMap.current || !markersGroup.current || !routesGroup.current) return;

    // Clear old drawings
    markersGroup.current.clearLayers();
    routesGroup.current.clearLayers();

    // A. Draw active routes
    simState.ambulances.forEach((amb: any) => {
      if (amb.current_path && amb.status !== "AVAILABLE") {
        try {
          const coords = JSON.parse(amb.current_path);
          const color = amb.status === "TRANSPORTING" ? "#a855f7" : "#3b82f6"; // purple for transport, blue for enroute
          L.polyline(coords, {
            color,
            weight: 3.5,
            opacity: 0.8,
            dashArray: amb.status === "TRANSPORTING" ? "4, 4" : undefined
          }).addTo(routesGroup.current!);
        } catch (e) {
          console.error("Failed to parse path coordinates", e);
        }
      }
    });

    // B. Draw hospitals
    simState.hospitals.forEach((hosp: any) => {
      const capPct = hosp.occupied_beds / hosp.total_capacity;
      const color = capPct > 0.85 ? "#ef4444" : "#10b981"; // Red if overloaded, Green otherwise
      
      const marker = L.circleMarker([hosp.latitude, hosp.longitude], {
        radius: 8.5,
        fillColor: "#0f172a",
        fillOpacity: 1.0,
        color,
        weight: 3
      });

      marker.bindPopup(`
        <div class="font-sans text-xs">
          <p class="font-bold text-slate-100">${hosp.name}</p>
          <p class="text-slate-400 mt-1">ED Load: ${(hosp.ed_load * 100).toFixed(0)}%</p>
          <p class="text-slate-400">ICU: ${hosp.icu_occupied}/${hosp.icu_capacity} Beds</p>
          <p class="text-slate-400">Trauma Level: ${hosp.trauma_level}</p>
        </div>
      `);
      marker.addTo(markersGroup.current!);
    });

    // C. Draw ambulances
    simState.ambulances.forEach((amb: any) => {
      const statusColors: any = {
        AVAILABLE: "#10b981", // green
        EN_ROUTE: "#3b82f6", // blue
        AT_INCIDENT: "#f59e0b", // amber
        TRANSPORTING: "#a855f7", // purple
        AT_HOSPITAL: "#ec4899", // pink
        OFFLINE: "#64748b" // grey
      };
      const color = statusColors[amb.status] || "#64748b";

      const marker = L.circleMarker([amb.latitude, amb.longitude], {
        radius: 6,
        fillColor: color,
        fillOpacity: 0.9,
        color: "#ffffff",
        weight: 1.5
      });

      marker.bindPopup(`
        <div class="font-sans text-xs">
          <p class="font-bold text-slate-100">${amb.name} (${amb.type})</p>
          <p class="text-slate-400">Status: <span class="font-semibold" style="color: ${color}">${amb.status}</span></p>
          ${amb.current_incident_id ? `<p class="text-slate-400">Incident ID: ${amb.current_incident_id}</p>` : ""}
          ${amb.eta_seconds ? `<p class="text-slate-400">ETA: ${(amb.eta_seconds / 60).toFixed(1)} mins</p>` : ""}
        </div>
      `);
      marker.addTo(markersGroup.current!);
    });

    // D. Draw incidents
    simState.incidents.forEach((inc: any) => {
      const severityColors: any = {
        CRITICAL: "#ef4444", // red
        HIGH: "#f97316", // orange
        MODERATE: "#eab308", // yellow
        LOW: "#3b82f6" // blue
      };
      const color = severityColors[inc.severity] || "#ef4444";

      const marker = L.circleMarker([inc.latitude, inc.longitude], {
        radius: inc.severity === "CRITICAL" ? 9 : 7,
        fillColor: color,
        fillOpacity: 0.7,
        color: "#090d16",
        weight: 2
      });

      marker.on("click", () => {
        setSelectedIncident(inc);
      });

      marker.bindPopup(`
        <div class="font-sans text-xs">
          <p class="font-bold text-slate-100">${inc.incident_type} (${inc.severity})</p>
          <p class="text-slate-400">Status: ${inc.status}</p>
          <p class="text-slate-400">Urgency: ${inc.urgency}/10</p>
          <p class="text-slate-400">Priority Score: ${inc.priority_score.toFixed(0)}</p>
        </div>
      `);
      marker.addTo(markersGroup.current!);
    });

  }, [simState]);

  return (
    <div className="flex flex-col h-screen w-screen bg-[#090d16] text-slate-100 font-sans overflow-hidden">
      {/* 1. Header Bar */}
      <header className="flex items-center justify-between px-6 py-4 bg-[#0c1322] border-b border-[#1e293b] shrink-0">
        <div className="flex items-center space-x-3">
          <div className="flex items-center justify-center w-10 h-10 rounded bg-red-950 border border-red-500 text-red-500">
            <Shield className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-wider text-slate-100">
              RESQ <span className="text-xs font-mono text-red-500 px-2 py-0.5 rounded bg-red-950 border border-red-900/60 ml-2">OPS INTELLIGENCE</span>
            </h1>
            <p className="text-[10px] text-slate-500 font-mono">INTELLIGENT DECISION SUPPORT & fleet CO-OPTIMIZER</p>
          </div>
        </div>

        {/* Global Controls */}
        <div className="flex items-center space-x-4 bg-[#11192a] p-2 rounded-lg border border-[#1e293b]">
          <div className="flex items-center space-x-2 border-r border-[#1e293b] pr-4">
            <button
              onClick={simState?.running ? stopSim : startSim}
              className={`flex items-center space-x-1.5 px-3 py-1 rounded text-xs font-bold transition ${
                simState?.running
                  ? "bg-amber-950 hover:bg-amber-900 border border-amber-500 text-amber-400"
                  : "bg-emerald-950 hover:bg-emerald-900 border border-emerald-500 text-emerald-400"
              }`}
            >
              {simState?.running ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>PAUSE SIM</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>START SIM</span>
                </>
              )}
            </button>

            <select
              value={speed}
              onChange={(e) => applySettings(parseFloat(e.target.value), scenario, strategy)}
              className="bg-[#0f172a] text-slate-300 text-xs border border-[#334155] rounded px-2 py-1 outline-none font-mono"
            >
              <option value="1">1x (Normal)</option>
              <option value="2">2x (Fast)</option>
              <option value="5">5x (Accelerated)</option>
              <option value="10">10x (Max Speed)</option>
            </select>
          </div>

          <div className="flex items-center space-x-3">
            <div className="flex flex-col">
              <span className="text-[9px] text-slate-500 font-mono">DISPATCH STRATEGY</span>
              <select
                value={strategy}
                onChange={(e) => applySettings(speed, scenario, e.target.value)}
                className="bg-[#0f172a] text-emerald-400 text-xs border border-[#334155] rounded px-2 py-1 outline-none font-bold font-mono"
              >
                <option value="RESQ_OPTIMIZATION">RESQ Co-Optimization</option>
                <option value="SEVERITY_FIRST">Severity-First Priority</option>
                <option value="NEAREST">Nearest Ambulance Only</option>
              </select>
            </div>

            <div className="flex flex-col">
              <span className="text-[9px] text-slate-500 font-mono">SCENARIO STRESSOR</span>
              <select
                value={scenario}
                onChange={(e) => applySettings(speed, e.target.value, strategy)}
                className="bg-[#0f172a] text-slate-300 text-xs border border-[#334155] rounded px-2 py-1 outline-none font-mono"
              >
                <option value="NORMAL">Standard Conditions</option>
                <option value="MASS_CASUALTY">Mass Casualty Event</option>
                <option value="TRAFFIC_CRISIS">Traffic Corridor Lockout</option>
                <option value="HOSPITAL_OVERLOAD">Trauma Center Overload</option>
              </select>
            </div>
          </div>
        </div>

        {/* Connection status */}
        <div className="flex items-center space-x-2 font-mono text-xs">
          <span className="text-slate-500">WS CHANNEL:</span>
          {isWebSocketConnected ? (
            <span className="flex items-center text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
              LIVE
            </span>
          ) : (
            <span className="flex items-center text-amber-500">
              <span className="w-2 h-2 rounded-full bg-amber-500 mr-1.5 animate-pulse"></span>
              POLLING
            </span>
          )}
        </div>
      </header>

      {/* 2. Top KPIs Row */}
      <section className="grid grid-cols-7 gap-4 px-6 py-4 bg-[#0a0f1c] border-b border-[#1e293b] shrink-0 font-mono text-xs">
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">ACTIVE INCIDENTS</span>
          <span className="text-lg font-bold text-red-500 mt-1">{simState?.metrics.active_incidents ?? 0}</span>
        </div>
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">AVAILABLE FLT</span>
          <span className="text-lg font-bold text-emerald-500 mt-1">{simState?.metrics.available_ambulances ?? 0}</span>
        </div>
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">DEPLOYS ACTIVE</span>
          <span className="text-lg font-bold text-blue-500 mt-1">{simState?.metrics.ambulances_deployed ?? 0}</span>
        </div>
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">AVG RESP TIME</span>
          <span className="text-lg font-bold text-slate-100 mt-1">{simState?.metrics.avg_response_time ?? "7m 42s"}</span>
        </div>
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">CRITICAL RESP</span>
          <span className="text-lg font-bold text-red-400 mt-1">{simState?.metrics.critical_response_time ?? "5m 57s"}</span>
        </div>
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">HOSP UTILIZATION</span>
          <span className="text-lg font-bold text-amber-500 mt-1">{simState?.metrics.hospital_capacity ?? "73.0%"}</span>
        </div>
        <div className="bg-[#0f172a] p-3 rounded border border-[#1e293b] flex flex-col justify-between">
          <span className="text-slate-500 text-[10px]">WEATHER / TRAFFIC</span>
          <span className="text-xs font-bold text-slate-200 mt-2">
            {simState?.weather ?? "SUNNY"} / {simState?.traffic_level ?? "NORMAL"}
          </span>
        </div>
      </section>

      {/* 3. Navigation Tabs */}
      <nav className="flex space-x-1 px-6 bg-[#0c1322] border-b border-[#1e293b] shrink-0 font-mono text-xs overflow-x-auto">
        {[
          { id: "command-center", label: "COMMAND CENTER", icon: MapPin },
          { id: "ai-copilot", label: "FREE AI COPILOT", icon: Bot },
          { id: "incidents", label: "PRIORITIZATION LAB", icon: AlertTriangle },
          { id: "fleet", label: "FLEET & STANDBY", icon: Truck },
          { id: "hospitals", label: "HOSPITAL LOAD", icon: Activity },
          { id: "scenarios", label: "SCENARIO SIM", icon: Sliders },
          { id: "what-if", label: "WHAT-IF FORECASTER", icon: Cpu },
          { id: "benchmarking", label: "STRATEGY BENCHMARK", icon: TrendingUp },
          { id: "ml-lab", label: "ML ACCURACY LAB", icon: Database }
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-2 px-4 py-3 border-b-2 font-bold transition duration-150 ${
                activeTab === tab.id
                  ? "border-red-500 text-slate-100 bg-[#0f172a]/40"
                  : "border-transparent text-slate-450 hover:text-slate-200 hover:border-slate-700"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 4. Main Panel Layout */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {activeTab === "command-center" && (
          <div className="flex flex-1 min-h-0 w-full">
            {/* Left Sidebar: Alerts & Live Incident Queues */}
            <aside className="w-80 border-r border-[#1e293b] bg-[#0b101c] flex flex-col min-h-0">
              <div className="p-4 border-b border-[#1e293b] flex items-center justify-between shrink-0">
                <h2 className="text-xs font-bold font-mono tracking-wider text-slate-300">ACTIVE CALLS FOR SERVICE</h2>
                <button
                  onClick={() => setShowManualForm(!showManualForm)}
                  className="bg-red-950 hover:bg-red-900 border border-red-500/70 text-red-400 font-bold px-2 py-0.5 rounded text-[10px] font-mono"
                >
                  SPAWN INCIDENT
                </button>
              </div>

              {/* Form to spawn incident manually */}
              {showManualForm && (
                <form onSubmit={handleManualIncidentSubmit} className="p-4 bg-[#11192a] border-b border-[#1e293b] space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 font-mono block mb-1">LATITUDE</label>
                      <input
                        type="text" value={formLat} onChange={(e) => setFormLat(e.target.value)}
                        className="w-full bg-[#0c1322] border border-[#334155] p-1.5 rounded text-xs outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 font-mono block mb-1">LONGITUDE</label>
                      <input
                        type="text" value={formLng} onChange={(e) => setFormLng(e.target.value)}
                        className="w-full bg-[#0c1322] border border-[#334155] p-1.5 rounded text-xs outline-none font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-mono block mb-1">INCIDENT TYPE</label>
                    <select
                      value={formType} onChange={(e) => setFormType(e.target.value)}
                      className="w-full bg-[#0c1322] border border-[#334155] p-1.5 rounded text-xs outline-none"
                    >
                      <option value="Cardiac Arrest">Cardiac Arrest</option>
                      <option value="Road Accident">Road Accident</option>
                      <option value="Fire">Fire</option>
                      <option value="Stroke">Stroke</option>
                      <option value="Minor Injury">Minor Injury</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-500 font-mono block mb-1">URGENCY (1-10)</label>
                      <input
                        type="number" min="1" max="10" value={formUrgency} onChange={(e) => setFormUrgency(e.target.value)}
                        className="w-full bg-[#0c1322] border border-[#334155] p-1.5 rounded text-xs outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 font-mono block mb-1">PATIENTS</label>
                      <input
                        type="number" min="1" value={formPatients} onChange={(e) => setFormPatients(e.target.value)}
                        className="w-full bg-[#0c1322] border border-[#334155] p-1.5 rounded text-xs outline-none font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end space-x-2 pt-1">
                    <button
                      type="button" onClick={() => setShowManualForm(false)}
                      className="bg-transparent hover:bg-slate-800 text-slate-400 px-3 py-1 rounded"
                    >
                      Cancel
                    </button>
                    <button type="submit" className="bg-red-500 hover:bg-red-600 text-white font-bold px-3 py-1 rounded">
                      Dispatch
                    </button>
                  </div>
                </form>
              )}

              {/* Incidents Queue */}
              <div className="flex-1 overflow-y-auto divide-y divide-[#1e293b]/50">
                {simState?.incidents.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-xs">No active incidents. Simulation standby.</div>
                ) : (
                  simState?.incidents.map((inc: any) => {
                    const color = inc.severity === "CRITICAL" ? "border-red-500" : inc.severity === "HIGH" ? "border-orange-500" : "border-amber-500";
                    return (
                      <div
                        key={inc.id}
                        onClick={() => setSelectedIncident(inc)}
                        className={`p-3 cursor-pointer hover:bg-[#11192a]/50 border-l-4 transition ${color} ${
                          selectedIncident?.id === inc.id ? "bg-[#11192a]" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-slate-500">ID: #RX-{inc.id}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                            inc.severity === "CRITICAL" ? "bg-red-950/80 text-red-400 border border-red-900" : "bg-orange-950/80 text-orange-400 border border-orange-900"
                          }`}>
                            {inc.severity}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-200 mt-1">{inc.incident_type}</h3>
                        <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
                          <span className="font-mono">Urgency: {inc.urgency}/10</span>
                          <span>Status: <span className="font-bold text-slate-300">{inc.status}</span></span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-1">Waiting: {(inc.waiting_time / 60).toFixed(1)} mins</div>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Center Map Component */}
            <main className="flex-1 relative flex flex-col bg-[#090d16]">
              <div ref={mapRef} className="absolute inset-0 z-10" />
            </main>

            {/* Right Sidebar: AI Explainability Panel */}
            <aside className="w-80 border-l border-[#1e293b] bg-[#0b101c] flex flex-col min-h-0">
              <div className="p-4 border-b border-[#1e293b] shrink-0">
                <h2 className="text-xs font-bold font-mono tracking-wider text-slate-300">AI EXPLAINER SYSTEM</h2>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {selectedIncident ? (
                  <>
                    <div className="bg-[#11192a] p-3 rounded border border-[#1e293b]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-500">#RX-{selectedIncident.id}</span>
                        <span className="text-xs font-mono text-red-500 font-bold bg-red-950/80 border border-red-900 px-1.5 py-0.5 rounded">
                          PRIORITY: {selectedIncident.priority_score.toFixed(0)}/100
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-200 mt-2">{selectedIncident.incident_type}</h3>
                      <p className="text-xs text-slate-450 mt-1">Reported: {selectedIncident.patient_count} patient(s) affected</p>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-[10px] font-bold font-mono text-slate-400 tracking-wider">PRIORITIZATION RATIONALE</h4>
                      <div className="space-y-1 bg-[#0d1322] p-3 rounded border border-[#1e293b]/70 font-mono text-[10px] text-slate-300">
                        {selectedIncident.reasons ? (
                          JSON.parse(selectedIncident.reasons).map((reason: string, idx: number) => (
                            <div key={idx} className="flex items-start">
                              <span className="text-emerald-500 mr-1">✓</span>
                              <span>{reason}</span>
                            </div>
                          ))
                        ) : (
                          <div className="text-slate-500">Weights calculation processing...</div>
                        )}
                      </div>
                    </div>

                    {selectedIncident.ambulance_id && (
                      <div className="space-y-2">
                        <h4 className="text-[10px] font-bold font-mono text-slate-400 tracking-wider">DISPATCH ALLOCATION</h4>
                        <div className="bg-[#11192a] p-3 rounded border border-[#1e293b] space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Assigned Unit:</span>
                            <span className="font-bold text-emerald-400">AMB-{selectedIncident.ambulance_id}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">Decision Match Score:</span>
                            <span className="font-bold font-mono text-slate-200">
                              {selectedIncident.priority_score.toFixed(0)}/100
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 pt-1 border-t border-[#1e293b]/70">
                            <strong>Allocation Justification:</strong> This ALS unit was matched because it preserves maximum coverage in the sector while minimizing the overall global travel latency.
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 py-20 px-4">
                    <AlertCircle className="w-8 h-8 text-slate-650 mb-2" />
                    <p className="text-xs">Click on an active incident from the list or map markers to load explanation telemetry.</p>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* FREE AI COPILOT TAB */}
        {activeTab === "ai-copilot" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-4">
              <div>
                <h2 className="text-base font-bold tracking-wider font-mono flex items-center space-x-2">
                  <Bot className="w-5 h-5 text-red-500" />
                  <span>FREE AI EMERGENCY COPILOT & TRIAGE LAB</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/50 text-emerald-400 font-mono">
                    100% FREE / ZERO API COST
                  </span>
                </h2>
                <p className="text-xs text-slate-400 font-mono mt-1">
                  Automated 911 Call Audio/Text Comprehension, Urgency Extraction & SBAR Hospital Handoff Generation
                </p>
              </div>

              {/* Provider Selector */}
              <div className="flex items-center space-x-3 bg-[#0f172a] px-3 py-2 rounded-lg border border-[#1e293b]">
                <span className="text-[11px] font-mono text-slate-400">ACTIVE MODEL:</span>
                <select
                  value={selectedAiProvider}
                  onChange={(e) => setSelectedAiProvider(e.target.value)}
                  className="bg-[#1e293b] text-slate-100 text-xs border border-[#334155] rounded px-3 py-1 outline-none font-mono font-bold"
                >
                  <option value="LOCAL_OFFLINE">Local Offline Medical NLP (Zero-Cost / Open Source)</option>
                  <option value="GEMINI_FREE">Google Gemini 1.5 Flash (Free Tier)</option>
                  <option value="GROQ_FREE">Groq Llama 3.1 8B Instant (Free Tier)</option>
                  <option value="OLLAMA_LOCAL">Ollama Local Open Weights (Llama 3)</option>
                </select>
              </div>
            </div>

            {/* Provider Grid */}
            <div className="grid grid-cols-4 gap-4">
              {aiProviders.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedAiProvider(p.id)}
                  className={`p-4 rounded-lg border cursor-pointer transition ${
                    selectedAiProvider === p.id
                      ? "bg-slate-900 border-red-500 shadow-md shadow-red-950/40"
                      : "bg-[#0f172a] border-[#1e293b] hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-200">{p.name}</span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold ${
                        p.status === "READY" || p.status === "CONFIGURED" || p.status === "AVAILABLE"
                          ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                          : "bg-slate-800 text-slate-400 border border-slate-700"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
                    <span>Type: {p.type}</span>
                    <span className="text-emerald-400 font-bold">{p.cost}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{p.description}</p>
                </div>
              ))}
            </div>

            {/* Two Column Workbench */}
            <div className="grid grid-cols-2 gap-6">
              {/* Left Column: 911 Call Input */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] flex flex-col space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold font-mono text-slate-200 flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>EMERGENCY 911 CALL TRANSCRIPT</span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-mono">SPEECH-TO-TEXT STREAM</span>
                </div>

                {/* Preset Chips */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono text-slate-400">QUICK LOAD CALL PRESETS:</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      {
                        label: "Highway Rollover (3 Trapped)",
                        text: "911 Caller: We have a major 3-car pileup on Highway 9 near exit 4! Three people are injured, one person is trapped inside a sedan with heavy bleeding from the head, another passenger is complaining of severe chest pain and difficulty breathing. We need ambulances immediately!"
                      },
                      {
                        label: "Cardiac Arrest (CPR in progress)",
                        text: "911 Caller: My father just collapsed on the living room floor! He has no pulse, he is completely unresponsive and not breathing. I am starting CPR compressions right now please hurry!"
                      },
                      {
                        label: "Chemical Fire & Inhalation",
                        text: "911 Caller: Fire alarm at the chemical warehouse on 5th Ave! Heavy toxic smoke spreading, four factory workers inhaled fumes and are coughing violently with second-degree skin burns."
                      },
                      {
                        label: "Acute Stroke Symptoms",
                        text: "911 Caller: My grandmother suddenly can't speak clearly and her right arm and face are drooping. Happened about 10 minutes ago, she is conscious but unable to stand."
                      }
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setCallTranscript(preset.text);
                          analyzeEmergencyCall(preset.text);
                        }}
                        className="px-2.5 py-1 bg-[#1e293b] hover:bg-slate-800 border border-[#334155] rounded text-[11px] font-mono text-slate-300 transition"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={callTranscript}
                  onChange={(e) => setCallTranscript(e.target.value)}
                  placeholder="Paste or type raw 911 call audio transcription or caller notes..."
                  className="w-full bg-[#0a0f1c] text-slate-200 text-xs border border-[#1e293b] rounded p-3 font-mono outline-none focus:border-red-500 transition"
                />

                <div className="flex items-center space-x-3 pt-2">
                  <button
                    onClick={() => analyzeEmergencyCall()}
                    disabled={isAnalyzingCall || !callTranscript.trim()}
                    className="flex-1 flex items-center justify-center space-x-2 py-2.5 bg-red-950 hover:bg-red-900 border border-red-500 text-red-300 font-bold font-mono text-xs rounded transition disabled:opacity-50"
                  >
                    <Bot className="w-4 h-4" />
                    <span>{isAnalyzingCall ? "ANALYZING TRIAGE WITH FREE AI..." : "RUN FREE AI TRIAGE ANALYSIS"}</span>
                  </button>
                </div>
              </div>

              {/* Right Column: AI Triage Assessment */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] flex flex-col space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold font-mono text-slate-200 flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>STRUCTURED CLINICAL TRIAGE OUTPUT</span>
                  </h3>
                  {aiTriageResult && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-400">
                      {aiTriageResult.ai_provider}
                    </span>
                  )}
                </div>

                {aiTriageResult ? (
                  <div className="space-y-4 font-mono text-xs">
                    {/* Key Metrics Badges */}
                    <div className="grid grid-cols-4 gap-2">
                      <div className="p-2.5 bg-slate-900 border border-[#1e293b] rounded">
                        <span className="text-[9px] text-slate-500 block">INCIDENT TYPE</span>
                        <span className="font-bold text-slate-200">{aiTriageResult.incident_type}</span>
                      </div>
                      <div className="p-2.5 bg-slate-900 border border-[#1e293b] rounded">
                        <span className="text-[9px] text-slate-500 block">SEVERITY</span>
                        <span
                          className={`font-bold ${
                            aiTriageResult.severity === "CRITICAL"
                              ? "text-red-400"
                              : aiTriageResult.severity === "HIGH"
                              ? "text-amber-400"
                              : "text-blue-400"
                          }`}
                        >
                          {aiTriageResult.severity}
                        </span>
                      </div>
                      <div className="p-2.5 bg-slate-900 border border-[#1e293b] rounded">
                        <span className="text-[9px] text-slate-500 block">URGENCY SCORE</span>
                        <span className="font-bold text-red-400">{aiTriageResult.urgency} / 10.0</span>
                      </div>
                      <div className="p-2.5 bg-slate-900 border border-[#1e293b] rounded">
                        <span className="text-[9px] text-slate-500 block">EMS UNIT MATCH</span>
                        <span className="font-bold text-emerald-400">
                          {aiTriageResult.suggested_unit} ({aiTriageResult.patient_count} Pt)
                        </span>
                      </div>
                    </div>

                    {/* Summary */}
                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                      <span className="text-[10px] text-slate-500 block mb-1">CLINICAL SUMMARY:</span>
                      <p className="text-slate-300 text-xs">{aiTriageResult.summary}</p>
                    </div>

                    {/* First Aid / Dispatcher Actions */}
                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
                      <span className="text-[10px] text-slate-500 block mb-1">FIRST-AID INSTRUCTIONS FOR DISPATCHER:</span>
                      <ul className="space-y-1">
                        {aiTriageResult.immediate_actions?.map((action: string, idx: number) => (
                          <li key={idx} className="flex items-start space-x-1.5 text-slate-300 text-[11px]">
                            <span className="text-emerald-400 font-bold">▶</span>
                            <span>{action}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Hazards */}
                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                      <span className="text-[10px] text-slate-500 block mb-1">ENVIRONMENTAL / SCENE HAZARDS:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {aiTriageResult.hazards?.map((hazard: string, idx: number) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800/80 text-amber-300 text-[10px]"
                          >
                            ⚠️ {hazard}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Dispatch Action */}
                    <div className="pt-2">
                      <button
                        onClick={dispatchFromAiTriage}
                        className="w-full py-2.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-500 text-emerald-300 font-bold font-mono text-xs rounded transition flex items-center justify-center space-x-2"
                      >
                        <Shield className="w-4 h-4" />
                        <span>DEPLOY & DISPATCH VIA RESQ HUNGARIAN OPTIMIZER</span>
                      </button>
                      {dispatchStatusMsg && (
                        <p className="text-emerald-400 text-xs font-mono text-center mt-2 font-bold animate-pulse">
                          {dispatchStatusMsg}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 border border-dashed border-[#1e293b] rounded text-slate-500 font-mono text-xs text-center space-y-2">
                    <Bot className="w-8 h-8 text-slate-600 mb-2" />
                    <p>No triage assessment generated yet.</p>
                    <p className="text-[11px] text-slate-600">
                      Select a call preset on the left or paste a 911 transcript to test free AI triage parsing.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Incidents tab */}
        {activeTab === "incidents" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <h2 className="text-base font-bold tracking-wider font-mono border-b border-[#1e293b] pb-2">PRIORITIZATION ENGINE CONFIGURATION</h2>
            
            <div className="grid grid-cols-3 gap-6">
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">SCORING COEFFICIENTS</h3>
                <div className="space-y-3 font-mono text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Severity Weight</span>
                      <span>30%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded">
                      <div className="h-full bg-red-500 rounded" style={{ width: "30%" }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Medical Urgency</span>
                      <span>20%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded">
                      <div className="h-full bg-orange-500 rounded" style={{ width: "20%" }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Waiting Time</span>
                      <span>15%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded">
                      <div className="h-full bg-amber-500 rounded" style={{ width: "15%" }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Affected Population</span>
                      <span>15%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded">
                      <div className="h-full bg-blue-500 rounded" style={{ width: "15%" }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Deterioration Rate</span>
                      <span>10%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded">
                      <div className="h-full bg-purple-500 rounded" style={{ width: "10%" }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Resource Scarcity</span>
                      <span>10%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#1e293b] rounded">
                      <div className="h-full bg-emerald-500 rounded" style={{ width: "10%" }}></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-span-2 bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">ACTIVE PRIORITIZATION QUEUE</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono text-left">
                    <thead>
                      <tr className="border-b border-[#1e293b] text-slate-450">
                        <th className="py-2">INCIDENT ID</th>
                        <th className="py-2">TYPE</th>
                        <th className="py-2">SEVERITY</th>
                        <th className="py-2">WAITING TIME</th>
                        <th className="py-2 text-right">PRIORITY SCORE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e293b]/50">
                      {simState?.incidents.map((inc: any) => (
                        <tr key={inc.id} className="hover:bg-[#11192a]/50">
                          <td className="py-2">#RX-{inc.id}</td>
                          <td className="py-2 font-sans font-semibold text-slate-200">{inc.incident_type}</td>
                          <td className="py-2">
                            <span className={`px-1 rounded text-[10px] font-bold ${
                              inc.severity === "CRITICAL" ? "text-red-400 bg-red-950" : "text-orange-400 bg-orange-950"
                            }`}>
                              {inc.severity}
                            </span>
                          </td>
                          <td className="py-2">{(inc.waiting_time / 60).toFixed(1)} mins</td>
                          <td className="py-2 text-right font-bold text-red-500">{inc.priority_score.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Fleet Standby tab */}
        {activeTab === "fleet" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-2">
              <h2 className="text-base font-bold tracking-wider font-mono">AMBULANCE FLEET STANDBY MONITOR</h2>
              <span className="text-xs font-mono bg-emerald-950/80 border border-emerald-900 text-emerald-450 px-2 py-0.5 rounded">
                TOTAL FLEET: {simState?.ambulances.length} UNITS
              </span>
            </div>

            <div className="grid grid-cols-3 gap-6">
              <div className="col-span-2 bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">ACTIVE FLEET STATUS</h3>
                <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
                  <table className="w-full text-xs font-mono text-left">
                    <thead>
                      <tr className="border-b border-[#1e293b] text-slate-450">
                        <th className="py-2">UNIT</th>
                        <th className="py-2">TYPE</th>
                        <th className="py-2">STATUS</th>
                        <th className="py-2">COORDINATES</th>
                        <th className="py-2 text-right">ETA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e293b]/50">
                      {simState?.ambulances.map((amb: any) => (
                        <tr key={amb.id} className="hover:bg-[#11192a]/50">
                          <td className="py-2 font-bold">{amb.name}</td>
                          <td className="py-2">{amb.type}</td>
                          <td className="py-2">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              amb.status === "AVAILABLE" ? "text-emerald-400 bg-emerald-950" : 
                              amb.status === "EN_ROUTE" ? "text-blue-400 bg-blue-950" : "text-amber-400 bg-amber-950"
                            }`}>
                              {amb.status}
                            </span>
                          </td>
                          <td className="py-2 text-slate-450">{amb.latitude.toFixed(4)}, {amb.longitude.toFixed(4)}</td>
                          <td className="py-2 text-right">{(amb.eta_seconds / 60).toFixed(1)}m</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Predictive positioning module */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-red-500">PREDICTIVE FLEET REBALANCING</h3>
                <div className="bg-[#11192a] p-4 rounded border border-[#1e293b] space-y-3">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-slate-300">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <span>CO-OPTIMIZATION ALIGNMENT</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Based on predicted demand and coverage gaps, RESQ recommends the following standby modifications to minimize next-hour response delays:
                  </p>
                  
                  <div className="space-y-2 pt-2 border-t border-[#1e293b]/60 text-[11px] font-mono">
                    <div className="p-2 rounded bg-slate-900 border border-[#334155]">
                      <p className="text-red-400 font-bold">RE-DEPLOY AMB-008</p>
                      <p className="text-slate-400">Downtown → North Sector</p>
                      <p className="text-emerald-400 text-[10px] mt-1">Expected coverage improvement: +17%</p>
                    </div>
                    <div className="p-2 rounded bg-slate-900 border border-[#334155]">
                      <p className="text-red-400 font-bold">RE-DEPLOY AMB-015</p>
                      <p className="text-slate-400">East Sector → West Sector</p>
                      <p className="text-emerald-400 text-[10px] mt-1">Expected response-time reduction: 1m 34s</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Hospitals tab */}
        {activeTab === "hospitals" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <h2 className="text-base font-bold tracking-wider font-mono border-b border-[#1e293b] pb-2">HOSPITAL CAPACITY & FORECASTING</h2>
            
            <div className="grid grid-cols-2 gap-6">
              {/* Load forecasting chart */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">PROJECTED EMERGENCY DEPT CONGESTION (90 MIN)</h3>
                <div className="h-64 text-xs font-mono">
                  {hospitalForecast.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hospitalForecast}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="hospital_name" stroke="#64748b" />
                        <YAxis stroke="#64748b" domain={[0, 1]} />
                        <Tooltip contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", color: "#f8fafc" }} />
                        <Legend />
                        <Bar dataKey="current_load" name="Current Load" fill="#3b82f6" />
                        <Bar dataKey="predicted_load_90m" name="Predicted 90m Load" fill="#f59e0b" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-500">Generating prediction matrices...</div>
                  )}
                </div>
              </div>

              {/* Status table */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">HOSPITAL ADMISSION METRICS</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono text-left">
                    <thead>
                      <tr className="border-b border-[#1e293b] text-slate-450">
                        <th className="py-2">HOSPITAL NAME</th>
                        <th className="py-2">TOTAL CAPACITY</th>
                        <th className="py-2">OCCUPIED BEDS</th>
                        <th className="py-2">ICU FREE</th>
                        <th className="py-2 text-right">TRAUMA LEVEL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e293b]/50">
                      {simState?.hospitals.map((h: any) => (
                        <tr key={h.id} className="hover:bg-[#11192a]/50">
                          <td className="py-2 font-bold text-slate-200">{h.name}</td>
                          <td className="py-2">{h.total_capacity}</td>
                          <td className="py-2">
                            {h.occupied_beds} ({(h.ed_load * 100).toFixed(0)}%)
                          </td>
                          <td className="py-2">{h.icu_capacity - h.icu_occupied}</td>
                          <td className="py-2 text-right font-semibold text-blue-400">{h.trauma_level}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Scenario Controls tab */}
        {activeTab === "scenarios" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <h2 className="text-base font-bold tracking-wider font-mono border-b border-[#1e293b] pb-2">SIMULATION STRESS TESTING LAB</h2>
            
            <div className="grid grid-cols-3 gap-6">
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">SCENARIO CONTROLLER</h3>
                <p className="text-xs text-slate-400">
                  Select a predefined scenario to instantly inject emergencies, adjust weather patterns, and disrupt traffic flows to evaluate optimization outcomes.
                </p>
                <div className="space-y-2 font-mono text-xs">
                  {[
                    { id: "NORMAL", name: "Standard Operations", desc: "Sunny weather, low background traffic delays." },
                    { id: "MASS_CASUALTY", name: "Mass Casualty Event", desc: "Clustered critical accidents in Sector B." },
                    { id: "TRAFFIC_CRISIS", name: "Corridor Gridlock", desc: "Heavy rain, speed limit penalties across avenues." },
                    { id: "HOSPITAL_OVERLOAD", name: "Trauma Center Overload", desc: "Main trauma center filled to 96% capacity." }
                  ].map((s) => (
                    <button
                      key={s.id}
                      onClick={() => applySettings(speed, s.id, strategy)}
                      className={`w-full text-left p-3 rounded border transition ${
                        scenario === s.id
                          ? "bg-red-950/40 border-red-500 text-slate-100 font-bold"
                          : "bg-slate-900 border-[#1e293b] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <p className="font-semibold text-slate-200">{s.name}</p>
                      <p className="text-[10px] text-slate-450 mt-1">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="col-span-2 bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">ACTIVE INJECTION PROTOCOLS</h3>
                <div className="p-4 bg-[#11192a] rounded border border-[#1e293b] font-mono text-xs text-slate-400">
                  <p className="font-bold text-slate-200 mb-2">Simulation Engine Live Telemetry Logs</p>
                  <div className="space-y-1 text-[11px] max-h-60 overflow-y-auto">
                    <div>[TICK {simState?.tick_count}] Active dispatch loop run completed using {strategy} strategy.</div>
                    <div>[TICK {simState?.tick_count}] District coverage metrics: West 89%, North 72%, Downtown 95%</div>
                    <div>[TICK {simState?.tick_count}] Total dispatches matching index constraints: {simState?.incidents.filter((i: any) => i.status === "ASSIGNED").length} incidents.</div>
                    {scenario === "MASS_CASUALTY" && (
                      <div className="text-red-400 font-bold">[ALERT] Mass casualty event injected. Spawn probability increased to 25%.</div>
                    )}
                    {scenario === "TRAFFIC_CRISIS" && (
                      <div className="text-amber-400 font-bold">[ALERT] Weather set to RAINY. Traffic congestion penalty multiplier applied (4.0x).</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* What-If tab */}
        {activeTab === "what-if" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <h2 className="text-base font-bold tracking-wider font-mono border-b border-[#1e293b] pb-2">WHAT-IF SCENARIO IMPACT ANALYZER</h2>
            
            <div className="grid grid-cols-3 gap-6">
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">SCENARIO ENQUIRIES</h3>
                <div className="space-y-3 font-mono text-xs">
                  <div>
                    <label className="text-slate-500 text-[10px] block mb-1">STRESS TEST EVENT</label>
                    <select
                      value={whatIfScenario}
                      onChange={(e) => setWhatIfScenario(e.target.value)}
                      className="w-full bg-[#0c1322] border border-[#334155] p-2 rounded text-xs outline-none"
                    >
                      <option value="MASS_CASUALTY">What if 10 critical incidents happen simultaneously?</option>
                      <option value="FLEET_SHORTAGE">What if 30% of ambulances become unavailable?</option>
                      <option value="TRAFFIC_CRISIS">What if traffic gridlocks by 50% across sectors?</option>
                      <option value="HOSPITAL_CLOSURE">What if City Trauma Center closes?</option>
                    </select>
                  </div>
                  
                  <button
                    onClick={handleWhatIfRun}
                    className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded transition font-bold"
                  >
                    RUN IMPACT SIMULATION
                  </button>
                </div>
              </div>

              {/* What-if Results */}
              <div className="col-span-2 bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4 min-h-[300px]">
                <h3 className="text-sm font-bold font-mono text-slate-300">PREDICTED SYSTEM STRESS IMPACT</h3>
                
                {whatIfResult ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-4 gap-4 font-mono text-xs">
                      <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                        <p className="text-slate-500 text-[10px]">AVG RESPONSE TIME</p>
                        <p className="text-slate-100 font-bold mt-1">
                          {whatIfResult.metrics_before.avg_response_time} → <span className="text-red-400">{whatIfResult.metrics_after.avg_response_time}</span>
                        </p>
                      </div>
                      <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                        <p className="text-slate-500 text-[10px]">CRITICAL RESPONSE</p>
                        <p className="text-slate-100 font-bold mt-1">
                          {whatIfResult.metrics_before.critical_response_time} → <span className="text-red-400">{whatIfResult.metrics_after.critical_response_time}</span>
                        </p>
                      </div>
                      <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                        <p className="text-slate-500 text-[10px]">HOSP OVERLOADS</p>
                        <p className="text-slate-100 font-bold mt-1">
                          {whatIfResult.metrics_before.hospital_overload} → <span className="text-red-400">{whatIfResult.metrics_after.hospital_overload}</span>
                        </p>
                      </div>
                      <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                        <p className="text-slate-500 text-[10px]">FLEET COVERAGE</p>
                        <p className="text-slate-100 font-bold mt-1">
                          {whatIfResult.metrics_before.coverage_score} → <span className="text-emerald-400">{whatIfResult.metrics_after.coverage_score}</span>
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <h4 className="font-bold text-slate-300 font-mono">RECOMMENDED ACTION ITEMS:</h4>
                      <div className="space-y-1 font-mono text-slate-400 text-[11px]">
                        {whatIfResult.recommendations.map((rec: string, idx: number) => (
                          <div key={idx} className="flex items-start">
                            <span className="text-red-500 mr-2">!</span>
                            <span>{rec}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">Select scenario stress test to evaluate system deterioration risk indices.</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Benchmarking tab */}
        {activeTab === "benchmarking" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <h2 className="text-base font-bold tracking-wider font-mono border-b border-[#1e293b] pb-2">STRATEGY BENCHMARK & COMPARISON</h2>
            
            <div className="grid grid-cols-2 gap-6">
              {/* Avg Response Time Chart */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">AVERAGE RESPONSE TIME (MINUTES)</h3>
                <div className="h-64 text-xs font-mono">
                  {comparisonData ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparisonData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="name" stroke="#64748b" />
                        <YAxis stroke="#64748b" label={{ value: 'Minutes', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", color: "#f8fafc" }} />
                        <Bar dataKey="avgResponse" name="Avg Response Time" fill="#3b82f6" />
                        <Bar dataKey="critResponse" name="Critical Case Response" fill="#ef4444" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-500">Generating analytics metrics...</div>
                  )}
                </div>
              </div>

              {/* Coverage & Utilization */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">RESOURCE COVERAGE & UTILIZATION (%)</h3>
                <div className="h-64 text-xs font-mono">
                  {comparisonData ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparisonData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="name" stroke="#64748b" />
                        <YAxis stroke="#64748b" label={{ value: 'Percentage %', angle: -90, position: 'insideLeft' }} />
                        <Tooltip contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #334155", color: "#f8fafc" }} />
                        <Bar dataKey="coverage" name="Global Coverage" fill="#10b981" />
                        <Bar dataKey="utilization" name="Fleet Utilization" fill="#8b5cf6" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-500">Generating analytics metrics...</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ML Lab tab */}
        {activeTab === "ml-lab" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <h2 className="text-base font-bold tracking-wider font-mono border-b border-[#1e293b] pb-2">MACHINE LEARNING MODELS & EVALUATION</h2>
            
            <div className="grid grid-cols-2 gap-6">
              {/* Demand Prediction list */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4">
                <h3 className="text-sm font-bold font-mono text-slate-300">EMERGENCY DEMAND FORECAST HEATMAP DATA</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono text-left">
                    <thead>
                      <tr className="border-b border-[#1e293b] text-slate-450">
                        <th className="py-2">DISTRICT ZONE</th>
                        <th className="py-2">FORECAST 30M</th>
                        <th className="py-2">FORECAST 60M</th>
                        <th className="py-2 text-right">RISK PROFILE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e293b]/50">
                      {demandForecast.map((d: any, idx: number) => (
                        <tr key={idx} className="hover:bg-[#11192a]/50">
                          <td className="py-2 font-bold text-slate-200">{d.district}</td>
                          <td className="py-2">{d.predicted_demand_30m.toFixed(2)} cases</td>
                          <td className="py-2">{d.predicted_demand_60m.toFixed(2)} cases</td>
                          <td className="py-2 text-right">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              d.risk_level === "LOW" ? "text-emerald-400 bg-emerald-950" : 
                              d.risk_level === "MEDIUM" ? "text-amber-400 bg-amber-950" : "text-red-400 bg-red-950"
                            }`}>
                              {d.risk_level}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ML model validation metrics */}
              <div className="bg-[#0f172a] p-6 rounded-lg border border-[#1e293b] space-y-4 font-mono text-xs">
                <h3 className="text-sm font-bold font-mono text-slate-300">VALIDATION SCORES (SCIKIT-LEARN TESTING SPLIT)</h3>
                
                {mlMetrics ? (
                  <div className="space-y-4">
                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
                      <p className="font-bold text-slate-200">DEMAND REGRESSOR (Random Forest)</p>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                        <div>MAE: {mlMetrics.demand.mae.toFixed(3)}</div>
                        <div>RMSE: {mlMetrics.demand.rmse.toFixed(3)}</div>
                        <div>R² Score: {mlMetrics.demand.r2.toFixed(3)}</div>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
                      <p className="font-bold text-slate-200">ETA TRANSLATOR (Linear Regression)</p>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                        <div>MAE: {mlMetrics.eta.mae.toFixed(1)}s</div>
                        <div>RMSE: {mlMetrics.eta.rmse.toFixed(1)}s</div>
                        <div>R² Score: {mlMetrics.eta.r2.toFixed(3)}</div>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
                      <p className="font-bold text-slate-200">HOSPITAL CONGESTION (Ridge Regression)</p>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                        <div>MAE: {mlMetrics.hospital_load.mae.toFixed(3)}</div>
                        <div>RMSE: {mlMetrics.hospital_load.rmse.toFixed(3)}</div>
                        <div>R² Score: {mlMetrics.hospital_load.r2.toFixed(3)}</div>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-900 border border-[#1e293b] rounded space-y-1">
                      <p className="font-bold text-slate-200">SEVERITY CLASSIFIER (Random Forest)</p>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                        <div>Precision: {mlMetrics.severity.precision.toFixed(3)}</div>
                        <div>Recall: {mlMetrics.severity.recall.toFixed(3)}</div>
                        <div>F1 Macro: {mlMetrics.severity.f1.toFixed(3)}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500">Retrieving training scores...</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
