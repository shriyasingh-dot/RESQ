import React, { useState } from "react";
import {
  Activity,
  Flame,
  Car,
  Wind,
  UserX,
  AlertTriangle,
  ShieldAlert,
  Droplets,
  Waves,
  HelpCircle,
  MapPin,
  ArrowRight,
  ArrowLeft
} from "lucide-react";
import type { Language } from "../../i18n/translations";
import { translations } from "../../i18n/translations";
import { offlineSyncEngine } from "../../services/offlineSync";

interface EmergencyReportWizardProps {
  language: Language;
  accessibilityMode?: boolean;
  onReportSuccess: (trackingCode: string) => void;
}

export const EmergencyReportWizard: React.FC<EmergencyReportWizardProps> = ({
  language,
  onReportSuccess
}) => {
  const t = translations[language];
  const [step, setStep] = useState<number>(1);
  const [selectedType, setSelectedType] = useState<string>("Medical Emergency");
  const [address, setAddress] = useState<string>("5th Avenue & 23rd St, Downtown");
  const [latitude, setLatitude] = useState<number>(40.7410);
  const [longitude, setLongitude] = useState<number>(-73.9890);
  const [patientCount, setPatientCount] = useState<number>(1);
  const [urgency, setUrgency] = useState<number>(8.0);
  const [accessibilityNeeds, setAccessibilityNeeds] = useState<string[]>([]);
  const [description, setDescription] = useState<string>("");
  const [contactPhone, setContactPhone] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Categories matching Master spec
  const categories = [
    { id: "Medical Emergency", label: t.cat_medical, icon: Activity, defaultUrgency: 9.0 },
    { id: "Fire", label: t.cat_fire, icon: Flame, defaultUrgency: 8.5 },
    { id: "Road Accident", label: t.cat_accident, icon: Car, defaultUrgency: 8.0 },
    { id: "Flood", label: t.cat_flood, icon: Waves, defaultUrgency: 7.5 },
    { id: "Natural Disaster", label: t.cat_natural, icon: Wind, defaultUrgency: 8.0 },
    { id: "Earthquake", label: t.cat_earthquake, icon: AlertTriangle, defaultUrgency: 9.0 },
    { id: "Missing Person", label: t.cat_missing, icon: UserX, defaultUrgency: 6.0 },
    { id: "Infrastructure Failure", label: t.cat_infrastructure, icon: ShieldAlert, defaultUrgency: 6.5 },
    { id: "Violence / Security", label: t.cat_security, icon: Droplets, defaultUrgency: 8.5 },
    { id: "Other", label: t.cat_other, icon: HelpCircle, defaultUrgency: 5.0 }
  ];

  const handleUseGps = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude);
          setLongitude(pos.coords.longitude);
          setAddress(`GPS Location (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
        },
        () => {
          // Fallback to random downtown coordinates for simulation
          const lat = 40.7100 + Math.random() * 0.08;
          const lng = -74.0100 + Math.random() * 0.08;
          setLatitude(lat);
          setLongitude(lng);
          setAddress(`Simulated GPS Spot (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
      );
    }
  };

  const toggleAccessibilityNeed = (need: string) => {
    if (accessibilityNeeds.includes(need)) {
      setAccessibilityNeeds(accessibilityNeeds.filter((n) => n !== need));
    } else {
      setAccessibilityNeeds([...accessibilityNeeds, need]);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);

    const payload = {
      incident_type: selectedType,
      severity: urgency >= 8.5 ? "CRITICAL" : urgency >= 6.5 ? "HIGH" : urgency >= 4.0 ? "MODERATE" : "LOW",
      urgency,
      patient_count: patientCount,
      address,
      latitude,
      longitude,
      accessibility_needs: accessibilityNeeds.join(", ") || "None reported",
      description,
      contact_phone: contactPhone
    };

    try {
      if (navigator.onLine) {
        const res = await fetch("http://localhost:8000/api/incidents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        onReportSuccess(data.tracking_code);
      } else {
        // Queue offline
        offlineSyncEngine.queueAction("CREATE_INCIDENT", payload);
        const generatedCode = `REQ-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-OFFLINE`;
        onReportSuccess(generatedCode);
      }
    } catch (e) {
      console.warn("Network submission failed. Saving offline:", e);
      offlineSyncEngine.queueAction("CREATE_INCIDENT", payload);
      const generatedCode = `REQ-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-OFFLINE`;
      onReportSuccess(generatedCode);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      {/* Progress Header */}
      <div className="flex items-center justify-between border-b pb-4 border-[#1e293b]">
        <div>
          <h2 className="text-xl font-bold font-mono tracking-wide text-slate-100 flex items-center space-x-2">
            <span className="text-red-500 font-mono">STEP {step} OF 4:</span>
            <span>
              {step === 1 && t.wizard_step1_title}
              {step === 2 && t.wizard_step2_title}
              {step === 3 && t.wizard_step3_title}
              {step === 4 && t.wizard_step4_title}
            </span>
          </h2>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            {step === 1 && t.wizard_step1_desc}
            {step === 2 && t.wizard_step2_desc}
            {step === 3 && t.wizard_step3_desc}
            {step === 4 && t.wizard_step4_desc}
          </p>
        </div>

        {/* Step Indicator Circles */}
        <div className="flex items-center space-x-2">
          {[1, 2, 3, 4].map((s) => (
            <div
              key={s}
              aria-current={step === s ? "step" : undefined}
              className={`w-8 h-8 rounded-full flex items-center justify-center font-mono font-bold text-xs border ${
                step === s
                  ? "bg-red-950 border-red-500 text-red-300 ring-2 ring-red-500/50"
                  : step > s
                  ? "bg-emerald-950 border-emerald-500 text-emerald-400"
                  : "bg-slate-900 border-slate-700 text-slate-500"
              }`}
            >
              {step > s ? "✓" : s}
            </div>
          ))}
        </div>
      </div>

      {/* Screen 1: What happened? */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Select emergency category">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isSelected = selectedType === cat.id;
              return (
                <button
                  key={cat.id}
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setSelectedType(cat.id);
                    setUrgency(cat.defaultUrgency);
                  }}
                  className={`flex flex-col items-center text-center p-4 rounded-lg border transition min-h-[90px] justify-center ${
                    isSelected
                      ? "bg-red-950/80 border-red-500 text-white ring-2 ring-red-500"
                      : "bg-[#0f172a] border-[#1e293b] text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <Icon className={`w-7 h-7 mb-2 ${isSelected ? "text-red-400" : "text-slate-400"}`} aria-hidden="true" />
                  <span className="text-xs font-bold font-mono">{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end pt-4">
            <button
              onClick={() => setStep(2)}
              className="flex items-center space-x-2 px-6 py-3 bg-red-950 hover:bg-red-900 border border-red-500 text-red-200 font-bold font-mono rounded text-sm min-h-[48px]"
            >
              <span>Next: Confirm Location</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Screen 2: Where? */}
      {step === 2 && (
        <div className="space-y-4 font-mono text-xs">
          <div className="bg-[#0f172a] p-4 rounded-lg border border-[#1e293b] space-y-3">
            <label className="block text-slate-400 text-xs font-bold">STREET ADDRESS / LANDMARK</label>
            <div className="flex space-x-2">
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 5th Avenue & 23rd St or Landmark"
                className="flex-1 bg-[#0a0f1c] border border-[#1e293b] rounded p-3 text-slate-100 outline-none focus:border-red-500"
              />
              <button
                onClick={handleUseGps}
                className="px-4 py-2 bg-[#1e293b] hover:bg-slate-800 border border-[#334155] rounded text-emerald-400 font-bold flex items-center space-x-1.5"
                aria-label="Detect GPS coordinates automatically"
              >
                <MapPin className="w-4 h-4" />
                <span>{t.btn_use_gps}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">LATITUDE</label>
                <input
                  type="number"
                  step="0.0001"
                  value={latitude}
                  onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-slate-200"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">LONGITUDE</label>
                <input
                  type="number"
                  step="0.0001"
                  value={longitude}
                  onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-slate-200"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-4">
            <button
              onClick={() => setStep(1)}
              className="flex items-center space-x-2 px-4 py-2 bg-[#11192a] border border-[#334155] text-slate-300 font-mono rounded text-xs min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              onClick={() => setStep(3)}
              className="flex items-center space-x-2 px-6 py-3 bg-red-950 hover:bg-red-900 border border-red-500 text-red-200 font-bold font-mono rounded text-sm min-h-[48px]"
            >
              <span>Next: Situation Details</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Screen 3: Tell us more */}
      {step === 3 && (
        <div className="space-y-4 font-mono text-xs">
          <div className="bg-[#0f172a] p-5 rounded-lg border border-[#1e293b] space-y-4">
            {/* Patient count */}
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-slate-200 font-bold">PEOPLE AFFECTED / INJURED</label>
                <span className="text-[10px] text-slate-400">Estimated count on scene</span>
              </div>
              <div className="flex items-center space-x-3">
                {[1, 2, 3, 4, "5+"].map((cnt, idx) => (
                  <button
                    key={idx}
                    onClick={() => setPatientCount(typeof cnt === "number" ? cnt : 5)}
                    className={`w-10 h-10 rounded font-bold border ${
                      patientCount === (typeof cnt === "number" ? cnt : 5)
                        ? "bg-red-950 border-red-500 text-red-300"
                        : "bg-[#0a0f1c] border-[#1e293b] text-slate-400"
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            {/* Urgency Slider */}
            <div>
              <div className="flex justify-between mb-1">
                <label className="text-slate-200 font-bold">URGENCY LEVEL: {urgency.toFixed(1)} / 10.0</label>
                <span className="text-red-400 font-bold">
                  {urgency >= 8.5 ? "CRITICAL LIFE THREAT" : urgency >= 6.5 ? "HIGH PRIORITY" : "MODERATE"}
                </span>
              </div>
              <input
                type="range"
                min="1.0"
                max="10.0"
                step="0.5"
                value={urgency}
                onChange={(e) => setUrgency(parseFloat(e.target.value))}
                className="w-full accent-red-500 h-2 bg-slate-800 rounded"
              />
            </div>

            {/* Accessibility Checklist */}
            <div className="space-y-2 pt-2 border-t border-[#1e293b]">
              <label className="block text-slate-200 font-bold">
                ACCESSIBILITY & VULNERABILITY REQUIREMENTS
              </label>
              <p className="text-[10px] text-slate-400">
                Is anyone unable to walk, hear, see, breathe, or communicate?
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {[
                  "Wheelchair User / Trapped",
                  "Oxygen Dependent / Breathing Issue",
                  "Hearing / Speech Impaired",
                  "Vision Impaired",
                  "Elderly / Bedridden",
                  "Pediatric / Infant"
                ].map((need, idx) => {
                  const isChecked = accessibilityNeeds.includes(need);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleAccessibilityNeed(need)}
                      className={`flex items-center space-x-2 p-2.5 rounded border text-left text-[11px] font-mono ${
                        isChecked
                          ? "bg-amber-950/60 border-amber-500 text-amber-200 font-bold"
                          : "bg-[#0a0f1c] border-[#1e293b] text-slate-400"
                      }`}
                    >
                      <span>{isChecked ? "☑" : "☐"}</span>
                      <span>{need}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description and Phone */}
            <div className="space-y-3 pt-2 border-t border-[#1e293b]">
              <div>
                <label className="block text-slate-300 mb-1">ADDITIONAL SITUATION DETAILS (OPTIONAL)</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe visible injuries, hazards, fire, entrapment, or specific symptoms..."
                  className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">CALLER CONTACT PHONE (FOR DISPATCH CONFIRMATION)</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="e.g. 555-0199"
                  className="w-full bg-[#0a0f1c] border border-[#1e293b] rounded p-2 text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-4">
            <button
              onClick={() => setStep(2)}
              className="flex items-center space-x-2 px-4 py-2 bg-[#11192a] border border-[#334155] text-slate-300 font-mono rounded text-xs min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              onClick={() => setStep(4)}
              className="flex items-center space-x-2 px-6 py-3 bg-red-950 hover:bg-red-900 border border-red-500 text-red-200 font-bold font-mono rounded text-sm min-h-[48px]"
            >
              <span>Next: Review & Confirm</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Screen 4: Confirm Emergency */}
      {step === 4 && (
        <div className="space-y-4 font-mono text-xs">
          <div className="bg-[#0f172a] p-6 rounded-lg border border-red-500/80 space-y-4">
            <div className="flex items-center space-x-2 text-red-400 font-bold border-b border-[#1e293b] pb-3 text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>CONFIRM EMERGENCY BROADCAST</span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                <span className="text-[10px] text-slate-500 block">EMERGENCY TYPE</span>
                <span className="font-bold text-slate-100 text-sm">{selectedType}</span>
              </div>
              <div className="p-3 bg-slate-900 border border-[#1e293b] rounded">
                <span className="text-[10px] text-slate-500 block">URGENCY & PEOPLE</span>
                <span className="font-bold text-red-400 text-sm">{urgency.toFixed(1)}/10.0 • {patientCount} Person(s)</span>
              </div>
              <div className="col-span-2 p-3 bg-slate-900 border border-[#1e293b] rounded">
                <span className="text-[10px] text-slate-500 block">LOCATION</span>
                <span className="font-bold text-slate-200">{address} ({latitude.toFixed(4)}, {longitude.toFixed(4)})</span>
              </div>
              {accessibilityNeeds.length > 0 && (
                <div className="col-span-2 p-3 bg-amber-950/40 border border-amber-800 rounded">
                  <span className="text-[10px] text-amber-400 block font-bold">ACCESSIBILITY NEEDS:</span>
                  <span className="text-amber-200">{accessibilityNeeds.join(", ")}</span>
                </div>
              )}
            </div>

            {/* Giant Action Button */}
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full py-4 bg-red-600 hover:bg-red-500 text-white font-bold font-mono text-base rounded shadow-lg shadow-red-950 flex items-center justify-center space-x-2 min-h-[56px] transition active:scale-[0.99]"
              aria-label="Request emergency assistance now"
            >
              <Activity className="w-6 h-6 animate-pulse" />
              <span>{isSubmitting ? "BROADCASTING TO DISPATCH..." : t.btn_request_help}</span>
            </button>
          </div>

          <div className="flex justify-start pt-2">
            <button
              onClick={() => setStep(3)}
              className="flex items-center space-x-2 px-4 py-2 bg-[#11192a] border border-[#334155] text-slate-300 font-mono rounded text-xs min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
