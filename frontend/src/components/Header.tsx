import React from "react";
import { Shield, Globe, Eye, Wifi, WifiOff, RefreshCw } from "lucide-react";
import type { UserRole } from "../types";
import type { Language } from "../i18n/translations";
import { translations } from "../i18n/translations";

interface HeaderProps {
  currentRole: UserRole;
  setRole: (role: UserRole) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  accessibilityMode: boolean;
  setAccessibilityMode: (enabled: boolean) => void;
  isOnline: boolean;
  pendingSyncCount: number;
  onSyncNow: () => void;
  activeScenario: string;
  simRunning: boolean;
  onToggleSim: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  setRole,
  language,
  setLanguage,
  accessibilityMode,
  setAccessibilityMode,
  isOnline,
  pendingSyncCount,
  onSyncNow,
  activeScenario,
  simRunning,
  onToggleSim
}) => {
  const t = translations[language];

  return (
    <header
      role="banner"
      className={`flex items-center justify-between px-6 py-3 border-b shrink-0 transition-colors ${
        accessibilityMode
          ? "bg-black border-yellow-400 text-white"
          : "bg-[#0c1322] border-[#1e293b] text-slate-100"
      }`}
    >
      {/* Brand & Identity */}
      <div className="flex items-center space-x-3">
        <div
          aria-hidden="true"
          className={`flex items-center justify-center w-10 h-10 rounded font-bold ${
            accessibilityMode
              ? "bg-yellow-400 text-black border-2 border-yellow-300 font-mono text-xl"
              : "bg-red-950 border border-red-500 text-red-500"
          }`}
        >
          <Shield className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className={`font-bold tracking-wider ${accessibilityMode ? "text-xl text-yellow-300 font-mono" : "text-base text-slate-100"}`}>
              {t.app_title}
            </h1>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                accessibilityMode
                  ? "bg-yellow-400 text-black border border-yellow-200"
                  : "bg-red-950 text-red-400 border border-red-900/60"
              }`}
            >
              OPS CONTROL
            </span>
            <span
              aria-label="System operational status"
              className="flex items-center space-x-1 text-[11px] font-mono text-emerald-400 font-bold ml-2 bg-emerald-950/60 border border-emerald-800/80 px-2 py-0.5 rounded"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
              <span>● {t.operational}</span>
            </span>
          </div>
          <p className="text-[10px] text-slate-400 font-mono">{t.app_subtitle}</p>
        </div>
      </div>

      {/* Center Operational Strip: Scenario & Sync */}
      <div className="hidden lg:flex items-center space-x-4">
        {/* Offline / Online indicator */}
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center space-x-2 px-3 py-1 rounded text-xs font-mono font-bold border ${
            isOnline
              ? "bg-emerald-950/40 border-emerald-800 text-emerald-300"
              : "bg-amber-950/80 border-amber-500 text-amber-300 animate-pulse"
          }`}
        >
          {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>{isOnline ? t.online : `${t.offline} (${pendingSyncCount} ${t.queued_actions})`}</span>
          {pendingSyncCount > 0 && isOnline && (
            <button
              onClick={onSyncNow}
              className="ml-2 underline hover:text-white flex items-center space-x-1"
              aria-label="Synchronize queued actions now"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Sync</span>
            </button>
          )}
        </div>

        {/* Scenario mode indicator */}
        <div className="text-[11px] font-mono text-slate-300 bg-[#11192a] px-3 py-1 rounded border border-[#1e293b] flex items-center space-x-2">
          <span className="text-slate-500">CONDITIONS:</span>
          <span className="font-bold text-slate-200">{activeScenario}</span>
          <button
            onClick={onToggleSim}
            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
              simRunning
                ? "bg-amber-950 border-amber-500 text-amber-300"
                : "bg-emerald-950 border-emerald-500 text-emerald-300"
            }`}
          >
            {simRunning ? "PAUSE SIM" : "RESUME SIM"}
          </button>
        </div>
      </div>

      {/* Right Controls: Role Switcher, Accessibility Mode, Language */}
      <div className="flex items-center space-x-3">
        {/* Role Selector */}
        <div className="flex flex-col">
          <label htmlFor="role-select" className="text-[9px] text-slate-400 font-mono">
            {t.role}
          </label>
          <select
            id="role-select"
            value={currentRole}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className={`text-xs rounded px-2 py-1 outline-none font-mono font-bold border ${
              accessibilityMode
                ? "bg-black text-yellow-300 border-yellow-400 focus:ring-2 focus:ring-yellow-400"
                : "bg-[#11192a] text-slate-200 border-[#334155] focus:border-red-500"
            }`}
          >
            <option value="COMMANDER">{t.role_commander}</option>
            <option value="DISPATCHER">{t.role_dispatcher}</option>
            <option value="RESPONDER">{t.role_responder}</option>
            <option value="RESOURCE_MGR">{t.role_resource_mgr}</option>
            <option value="PUBLIC">{t.role_public}</option>
          </select>
        </div>

        {/* Accessibility Toggle */}
        <button
          onClick={() => setAccessibilityMode(!accessibilityMode)}
          aria-pressed={accessibilityMode}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded text-xs font-bold font-mono transition border min-h-[38px] ${
            accessibilityMode
              ? "bg-yellow-400 text-black border-yellow-300 shadow-md ring-2 ring-yellow-400"
              : "bg-[#11192a] hover:bg-slate-800 text-slate-300 border-[#334155]"
          }`}
          aria-label="Toggle High-Contrast Emergency Accessibility Mode"
        >
          <Eye className="w-4 h-4" />
          <span className="hidden sm:inline">{t.high_contrast}</span>
        </button>

        {/* Language Selector */}
        <button
          onClick={() => setLanguage(language === "en" ? "hi" : "en")}
          className={`flex items-center space-x-1 px-2.5 py-1.5 rounded text-xs font-mono font-bold border min-h-[38px] ${
            accessibilityMode
              ? "bg-black text-yellow-300 border-yellow-400"
              : "bg-[#11192a] hover:bg-slate-800 text-slate-300 border-[#334155]"
          }`}
          aria-label={`Change language. Current: ${language === "en" ? "English" : "Hindi"}`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>{language === "en" ? "HI" : "EN"}</span>
        </button>
      </div>
    </header>
  );
};
