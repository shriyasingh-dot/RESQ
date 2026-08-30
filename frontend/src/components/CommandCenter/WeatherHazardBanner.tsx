import React, { useState, useEffect } from "react";
import { CloudRain, Wind, Eye, AlertTriangle } from "lucide-react";

export const WeatherHazardBanner: React.FC = () => {
  const [weatherData, setWeatherData] = useState<any>(null);
  const [pressureData, setPressureData] = useState<any>(null);

  const fetchWeather = async () => {
    try {
      const [wRes, pRes] = await Promise.all([
        fetch("http://localhost:8000/api/weather/current"),
        fetch("http://localhost:8000/api/weather/pressure")
      ]);
      if (wRes.ok && pRes.ok) {
        setWeatherData(await wRes.json());
        setPressureData(await pRes.json());
      }
    } catch (e) {
      console.warn("Failed to fetch weather telemetry:", e);
    }
  };

  useEffect(() => {
    fetchWeather();
    const interval = setInterval(fetchWeather, 15000);
    return () => clearInterval(interval);
  }, []);

  if (!weatherData || !pressureData) return null;

  return (
    <div className="bg-[#0b1220] border-b border-[#1e293b] px-6 py-2 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
      {/* Current Conditions Strip */}
      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-1.5 text-blue-400 font-bold">
          <CloudRain className="w-4 h-4" />
          <span>{weatherData.temperature_c}°C {weatherData.condition}</span>
        </div>
        <div className="flex items-center space-x-1 text-slate-400">
          <Eye className="w-3.5 h-3.5" />
          <span>Vis: {weatherData.visibility}</span>
        </div>
        <div className="flex items-center space-x-1 text-slate-400">
          <Wind className="w-3.5 h-3.5" />
          <span>Wind: {weatherData.wind_speed}</span>
        </div>
      </div>

      {/* Hazard Pressure Correlation */}
      <div className="flex items-center space-x-3">
        {pressureData.is_adverse && (
          <div className="flex items-center space-x-1.5 px-2.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/80 text-amber-300 font-bold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>METEOROLOGICAL PRESSURE: Flood incidents {pressureData.flood_incident_pressure}</span>
          </div>
        )}
        <span className="text-slate-400 hidden xl:inline">{pressureData.advisory}</span>
      </div>
    </div>
  );
};
