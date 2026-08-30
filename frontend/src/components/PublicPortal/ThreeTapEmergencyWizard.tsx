import React, { useState, useEffect } from "react";
import {
  Activity,
  Flame,
  Car,
  Waves,
  Shield,
  HelpCircle,
  MapPin,
  Plus,
  Minus,
  CheckCircle2,
  Phone,
  ArrowRight,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import type { Language } from "../../i18n/translations";
import { offlineSyncEngine } from "../../services/offlineSync";

interface ThreeTapEmergencyWizardProps {
  language?: Language;
  onReportSuccess: (trackingCode: string) => void;
}

export const ThreeTapEmergencyWizard: React.FC<ThreeTapEmergencyWizardProps> = ({
  onReportSuccess
}) => {
  // State: 1 = 3-tap screen, 2 = Submitted & progressive disclosure
  const [stage, setStage] = useState<"INPUT" | "SUBMITTED">("INPUT");
  const [selectedType, setSelectedType] = useState<string>("Medical Emergency");
  const [address, setAddress] = useState<string>("Sector 62, Noida");
  const [latitude, setLatitude] = useState<number>(28.6273);
  const [longitude, setLongitude] = useState<number>(77.3649);
  const [isChangingLocation, setIsChangingLocation] = useState<boolean>(false);
  const [patientCount, setPatientCount] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Submitted incident tracking
  const [submittedCode, setSubmittedCode] = useState<string>("");
  const [submittedId, setSubmittedId] = useState<number | null>(null);

  // Progressive Disclosure Fields (Added AFTER emergency is dispatched)
  const [showAddInfo, setShowAddInfo] = useState<boolean>(false);
  const [canMove, setCanMove] = useState<string | null>(null); // "YES" | "NO" | "TRAPPED"
  const [hasUnconscious, setHasUnconscious] = useState<boolean | null>(null);
  const [hasFireSmoke, setHasFireSmoke] = useState<boolean | null>(null);
  const [extraNotes, setExtraNotes] = useState<string>("");
  const [infoSaved, setInfoSaved] = useState<boolean>(false);

  // Auto-detect GPS location on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setLatitude(lat);
          setLongitude(lng);
          try {
            const res = await fetch(`http://localhost:8000/api/geocoding/reverse?lat=${lat}&lng=${lng}`);
            if (res.ok) {
              const data = await res.json();
              setAddress(data.address);
            }
          } catch (e) {
            setAddress(`GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
          }
        },
        () => {
          // Fallback location
          setAddress("Sector 62, Noida");
        }
      );
    }
  }, []);

  const emergencyCategories = [
    { id: "Medical Emergency", label: "MEDICAL", icon: Activity, emoji: "🚑", color: "border-red-500 text-red-600 bg-red-50" },
    { id: "Fire", label: "FIRE", icon: Flame, emoji: "🔥", color: "border-orange-500 text-orange-600 bg-orange-50" },
    { id: "Road Accident", label: "ACCIDENT", icon: Car, emoji: "🚗", color: "border-amber-500 text-amber-600 bg-amber-50" },
    { id: "Flood", label: "FLOOD / DISASTER", icon: Waves, emoji: "🌊", color: "border-blue-500 text-blue-600 bg-blue-50" },
    { id: "Violence / Security", label: "SECURITY", icon: Shield, emoji: "🛡", color: "border-purple-500 text-purple-600 bg-purple-50" },
    { id: "Other", label: "OTHER", icon: HelpCircle, emoji: "❓", color: "border-slate-500 text-slate-700 bg-slate-50" }
  ];

  const handleQuickSubmit = async () => {
    setIsSubmitting(true);
    const urgency = selectedType === "Medical Emergency" || selectedType === "Fire" ? 9.0 : 8.0;
    const severity = urgency >= 8.5 ? "CRITICAL" : "HIGH";

    const payload = {
      incident_type: selectedType,
      severity,
      urgency,
      patient_count: patientCount,
      address,
      latitude,
      longitude,
      accessibility_needs: "None reported initially",
      description: `3-Tap Quick Emergency Report: ${selectedType}`
    };

    try {
      if (navigator.onLine) {
        const res = await fetch("http://localhost:8000/api/incidents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error("HTTP error");
        const data = await res.json();
        setSubmittedCode(data.tracking_code);
        setSubmittedId(data.id);
        setStage("SUBMITTED");
      } else {
        offlineSyncEngine.queueAction("CREATE_INCIDENT", payload);
        const code = `REQ-${Date.now().toString().slice(-6)}-OFFLINE`;
        setSubmittedCode(code);
        setStage("SUBMITTED");
      }
    } catch (e) {
      console.warn("Failed online, queueing offline:", e);
      offlineSyncEngine.queueAction("CREATE_INCIDENT", payload);
      const code = `REQ-${Date.now().toString().slice(-6)}-OFFLINE`;
      setSubmittedCode(code);
      setStage("SUBMITTED");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAdditionalInfo = async () => {
    if (!submittedId) {
      setInfoSaved(true);
      return;
    }

    const details = [];
    if (canMove) details.push(`Movement: ${canMove}`);
    if (hasUnconscious !== null) details.push(`Unconscious victims: ${hasUnconscious ? "YES" : "NO"}`);
    if (hasFireSmoke !== null) details.push(`Fire/Smoke present: ${hasFireSmoke ? "YES" : "NO"}`);
    if (extraNotes) details.push(`Notes: ${extraNotes}`);

    try {
      await fetch(`http://localhost:8000/api/incidents/${submittedId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to_status: "TRIAGED",
          actor_name: "Reporting Citizen",
          actor_role: "PUBLIC",
          notes: `Additional situational context: ${details.join(" | ")}`
        })
      });
      setInfoSaved(true);
    } catch (e) {
      console.warn("Could not push additional info:", e);
      setInfoSaved(true);
    }
  };

  // ============================================================================
  // SCREEN 1: 3-TAP TO HELP (LIGHT, CALM, HIGH-TRUST)
  // ============================================================================
  if (stage === "INPUT") {
    return (
      <div className="max-w-md mx-auto min-h-[85vh] flex flex-col justify-between p-4 bg-slate-50 text-slate-900 rounded-2xl shadow-xl border border-slate-200 antialiased font-sans">
        {/* Top Header */}
        <div className="text-center pt-2 pb-4 space-y-1">
          <div className="inline-flex items-center justify-center space-x-1.5 bg-red-100 text-red-700 px-3 py-1 rounded-full text-xs font-bold font-mono tracking-wider">
            <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span>RESQ EMERGENCY</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            How can we help?
          </h1>
          <p className="text-xs text-slate-500">
            Tap a category below. Immediate dispatch takes 3 seconds.
          </p>
        </div>

        {/* 6 Large Category Cards Grid */}
        <div className="grid grid-cols-2 gap-3 flex-1 my-2">
          {emergencyCategories.map((cat) => {
            const isSelected = selectedType === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedType(cat.id)}
                className={`p-4 rounded-xl border-2 flex flex-col items-center justify-center text-center transition active:scale-95 select-none min-h-[105px] ${
                  isSelected
                    ? "border-red-600 bg-red-600 text-white shadow-md shadow-red-200"
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                }`}
              >
                <span className="text-3xl mb-1.5" role="img" aria-label={cat.label}>
                  {cat.emoji}
                </span>
                <span className="text-xs font-black tracking-wider uppercase">
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Location & People Count Controls */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 my-3 shadow-sm">
          {/* Location row */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-xs text-slate-700 font-medium truncate">
              <MapPin className="w-4 h-4 text-red-600 shrink-0" />
              <span className="truncate">
                Location: <strong>{address}</strong>
              </span>
            </div>
            <button
              onClick={() => setIsChangingLocation(!isChangingLocation)}
              className="text-xs text-blue-600 font-bold hover:underline shrink-0 ml-2"
            >
              {isChangingLocation ? "Done" : "Change"}
            </button>
          </div>

          {isChangingLocation && (
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Enter street, landmark, or sector..."
              className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 outline-none focus:border-red-500 font-medium"
            />
          )}

          {/* People Count row */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-600 font-medium">
              How many people need help?
            </span>
            <div className="flex items-center space-x-3 bg-slate-100 rounded-lg p-1">
              <button
                onClick={() => setPatientCount(Math.max(1, patientCount - 1))}
                className="w-8 h-8 rounded bg-white shadow-sm flex items-center justify-center font-bold text-slate-700 active:scale-95"
                aria-label="Decrease victim count"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-black text-sm text-slate-900 w-4 text-center">
                {patientCount}
              </span>
              <button
                onClick={() => setPatientCount(patientCount + 1)}
                className="w-8 h-8 rounded bg-white shadow-sm flex items-center justify-center font-bold text-slate-700 active:scale-95"
                aria-label="Increase victim count"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Persistent Giant Action Button */}
        <button
          onClick={handleQuickSubmit}
          disabled={isSubmitting}
          className="w-full py-4 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white rounded-xl font-black text-base tracking-wide shadow-lg shadow-red-600/30 flex items-center justify-center space-x-2 transition min-h-[58px]"
        >
          <span>{isSubmitting ? "DISPATCHING HELP..." : "REQUEST HELP NOW"}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 2: POST-SUBMISSION CONFIRMATION & PROGRESSIVE DISCLOSURE
  // ============================================================================
  return (
    <div className="max-w-md mx-auto min-h-[85vh] flex flex-col justify-between p-5 bg-slate-50 text-slate-900 rounded-2xl shadow-xl border border-slate-200 antialiased font-sans space-y-4">
      {/* Top Banner */}
      <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-center space-y-1">
        <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
        <h2 className="text-xl font-black text-emerald-900">HELP REQUESTED</h2>
        <p className="text-xs font-mono font-bold text-emerald-700">
          Request #{submittedCode}
        </p>
        <p className="text-xs text-slate-600 pt-1">
          Your location has been shared with emergency dispatchers and nearest field responders.
        </p>
      </div>

      {/* Live Status Progression Stepper */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <span className="text-xs font-black uppercase tracking-wider text-slate-400 block">
          LIVE STATUS
        </span>
        <div className="space-y-2.5 text-xs font-medium">
          <div className="flex items-center space-x-3 text-emerald-700 font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
            <span>Request received and prioritized</span>
          </div>
          <div className="flex items-center space-x-3 text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <span>Response unit assigned</span>
          </div>
          <div className="flex items-center space-x-3 text-slate-400">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span>Team en route</span>
          </div>
          <div className="flex items-center space-x-3 text-slate-400">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span>Team arrived on scene</span>
          </div>
        </div>
      </div>

      {/* Emergency Call Fallback Button */}
      <a
        href="tel:911"
        className="w-full py-3 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-sm rounded-xl flex items-center justify-center space-x-2"
      >
        <Phone className="w-4 h-4 text-red-600" />
        <span>CALL EMERGENCY LINE (911 / 112)</span>
      </a>

      {/* Progressive Disclosure Section */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <button
          onClick={() => setShowAddInfo(!showAddInfo)}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-50 font-bold text-xs text-slate-800"
        >
          <div>
            <span>Add more information</span>
            <p className="text-[11px] font-normal text-slate-500">
              Optional details while help is being dispatched.
            </p>
          </div>
          {showAddInfo ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
        </button>

        {showAddInfo && (
          <div className="p-4 border-t border-slate-100 space-y-4 text-xs bg-slate-50/50">
            {/* Are you able to move? */}
            <div>
              <label className="font-bold text-slate-700 block mb-1.5">
                Are you or the victims able to move?
              </label>
              <div className="grid grid-cols-3 gap-2">
                {["YES", "NO", "TRAPPED"].map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setCanMove(opt)}
                    className={`py-2 rounded-lg border font-bold text-xs ${
                      canMove === opt
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* Is anyone unconscious? */}
            <div>
              <label className="font-bold text-slate-700 block mb-1.5">
                Is anyone unconscious?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Yes, Unconscious", val: true },
                  { label: "No / Alert", val: false }
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => setHasUnconscious(item.val)}
                    className={`py-2 rounded-lg border font-bold text-xs ${
                      hasUnconscious === item.val
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Is there fire or smoke? */}
            <div>
              <label className="font-bold text-slate-700 block mb-1.5">
                Is there active fire or smoke?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Yes, Fire/Smoke", val: true },
                  { label: "No Fire", val: false }
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => setHasFireSmoke(item.val)}
                    className={`py-2 rounded-lg border font-bold text-xs ${
                      hasFireSmoke === item.val
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Extra notes */}
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Additional Details (Optional)
              </label>
              <textarea
                rows={2}
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="Specific landmark, apartment number, or symptoms..."
                className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
              />
            </div>

            <button
              onClick={handleSaveAdditionalInfo}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-xs"
            >
              {infoSaved ? "✓ Information Updated" : "Save Additional Information"}
            </button>
          </div>
        )}
      </div>

      {/* Button to open full tracker */}
      <button
        onClick={() => onReportSuccess(submittedCode)}
        className="w-full py-3 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5"
      >
        <span>Open Detailed Status Timeline</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
};
