export type UserRole = "COMMANDER" | "DISPATCHER" | "RESPONDER" | "RESOURCE_MGR" | "PUBLIC";

export type IncidentStatus = 
  | "NEW"
  | "ACKNOWLEDGED"
  | "TRIAGED"
  | "ASSIGNED"
  | "EN_ROUTE"
  | "ARRIVED"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "CANCELLED"
  | "ESCALATED";

export type PriorityLevel = "P1" | "P2" | "P3" | "P4";
export type SeverityLevel = "CRITICAL" | "HIGH" | "MODERATE" | "LOW";

export interface IncidentStatusHistory {
  id: number;
  incident_id: number;
  from_status?: string;
  to_status: string;
  actor_name: string;
  actor_role: string;
  notes?: string;
  timestamp: string;
}

export interface Incident {
  id: number;
  tracking_code: string;
  timestamp: string;
  updated_at: string;
  incident_type: string;
  priority_level: PriorityLevel;
  severity: SeverityLevel;
  urgency: number;
  patient_count: number;
  address?: string;
  latitude: number;
  longitude: number;
  sector: string;
  accessibility_needs?: string;
  description?: string;
  contact_phone?: string;
  status: IncidentStatus;
  is_escalated: boolean;
  confidence: number;
  priority_score: number;
  waiting_time: number;
  reasons?: string;
  assigned_responder_id?: number;
  assigned_resource_id?: number;
  hospital_id?: number;
  created_by: string;
  resolved_at?: string;
  status_history: IncidentStatusHistory[];
}

export interface Responder {
  id: number;
  name: string;
  role: string;
  unit: string;
  phone?: string;
  status: "AVAILABLE" | "ASSIGNED" | "EN_ROUTE" | "ON_SCENE" | "BUSY" | "OFFLINE";
  latitude: number;
  longitude: number;
  battery_level: number;
  connectivity: "ONLINE" | "WEAK" | "OFFLINE";
  current_incident_id?: number;
  last_seen: string;
}

export interface Resource {
  id: number;
  name: string;
  type: string;
  capability: string;
  status: "AVAILABLE" | "ASSIGNED" | "EN_ROUTE" | "AT_INCIDENT" | "TRANSPORTING" | "AT_HOSPITAL" | "MAINTENANCE" | "OFFLINE";
  latitude: number;
  longitude: number;
  station_name: string;
  equipment_manifest?: string;
  current_incident_id?: number;
  target_hospital_id?: number;
  current_path?: string;
  path_index: number;
  eta_seconds: number;
}

export interface Hospital {
  id: number;
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  total_capacity: number;
  occupied_beds: number;
  ed_load: number;
  icu_capacity: number;
  icu_occupied: number;
  trauma_level: "HIGH" | "MEDIUM" | "LOW";
  est_treatment_time: number;
}

export interface Shelter {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  total_capacity: number;
  current_occupancy: number;
  status: "OPEN" | "FULL" | "EVACUATING" | "CLOSED";
  accessible_entrance: boolean;
  medical_support: boolean;
  food_supply: boolean;
  water_supply: boolean;
  backup_power: boolean;
  contact_phone?: string;
  notes?: string;
}

export interface EmergencyAlert {
  id: number;
  title: string;
  severity: "CRITICAL" | "HIGH" | "ADVISORY";
  affected_area: string;
  message: string;
  recommended_action: string;
  shelter_id?: number;
  is_active: boolean;
  created_at: string;
  expires_at?: string;
}

export interface AuditLog {
  id: number;
  timestamp: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details?: string;
  ip_address: string;
}

export interface OfflineActionItem {
  client_id: string;
  action_type: "CREATE_INCIDENT" | "UPDATE_STATUS" | "UPDATE_RESPONDER";
  payload: any;
  queued_at: string;
  status: "PENDING" | "SYNCING" | "SYNCED" | "FAILED";
}

export interface SimulationState {
  running: boolean;
  speed_multiplier: number;
  active_scenario: string;
  tick_count: number;
  weather: string;
  traffic_level: string;
  strategy: string;
  last_sync: string;
  metrics: {
    active_incidents: number;
    critical_incidents: number;
    active_responders: number;
    available_resources: number;
    avg_response_time: string;
    critical_response_time: string;
    shelter_capacity: string;
    active_alerts: number;
  };
  incidents: Incident[];
  responders: Responder[];
  resources: Resource[];
  hospitals: Hospital[];
  shelters: Shelter[];
  alerts: EmergencyAlert[];
}
