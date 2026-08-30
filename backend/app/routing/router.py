import networkx as nx
import numpy as np
import math
from typing import List, Tuple, Dict, Any

class CityRouter:
    def __init__(self):
        self.graph = nx.Graph()
        self.node_positions: Dict[int, Tuple[float, float]] = {}
        self.hospitals: List[Dict[str, Any]] = []
        self.stations: List[Dict[str, Any]] = []
        self.initialize_city_graph()

    def haversine_distance(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate the great-circle distance between two points in km."""
        R = 6371.0  # Earth's radius in km
        phi1 = math.radians(lat1)
        phi2 = math.radians(lat2)
        delta_phi = math.radians(lat2 - lat1)
        delta_lambda = math.radians(lon2 - lon1)

        a = math.sin(delta_phi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2)**2
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        return R * c

    def initialize_city_graph(self):
        """Build a synthetic city road network graph with sectors."""
        # Boundaries: Downtown/Manhattan-like bounding box
        # Lat: 40.7000 to 40.8000, Lng: -74.0200 to -73.9200
        
        # 1. Create a 6x6 grid of main intersections (nodes 0 to 35)
        node_id = 0
        lat_range = np.linspace(40.7000, 40.8000, 6)
        lng_range = np.linspace(-74.0200, -73.9200, 6)
        
        for i, lat in enumerate(lat_range):
            for j, lng in enumerate(lng_range):
                self.graph.add_node(node_id, type="intersection", lat=lat, lng=lng, district=self.get_district_by_coords(lat, lng))
                self.node_positions[node_id] = (lat, lng)
                node_id += 1

        # 2. Add edges between adjacent grid intersections
        # horizontal edges
        for r in range(6):
            for c in range(5):
                n1 = r * 6 + c
                n2 = n1 + 1
                dist = self.haversine_distance(self.node_positions[n1][0], self.node_positions[n1][1],
                                               self.node_positions[n2][0], self.node_positions[n2][1])
                # Alternate between Main Avenue (speed limit 50km/h) and local streets (30km/h)
                speed_limit = 50.0 if r % 2 == 0 else 30.0
                self.graph.add_edge(n1, n2, distance=dist, speed_limit=speed_limit, base_traffic=1.0)

        # vertical edges
        for r in range(5):
            for c in range(6):
                n1 = r * 6 + c
                n2 = (r + 1) * 6 + c
                dist = self.haversine_distance(self.node_positions[n1][0], self.node_positions[n1][1],
                                               self.node_positions[n2][0], self.node_positions[n2][1])
                speed_limit = 50.0 if c % 2 == 0 else 30.0
                self.graph.add_edge(n1, n2, distance=dist, speed_limit=speed_limit, base_traffic=1.0)

        # 3. Place 4 Hospitals
        self.hospitals = [
            {"id": 101, "name": "City Trauma Center", "lat": 40.7180, "lng": -74.0050, "trauma_level": "HIGH", "capacity": 50, "icu": 10},
            {"id": 102, "name": "Northside General Hospital", "lat": 40.7850, "lng": -73.9900, "trauma_level": "MEDIUM", "capacity": 40, "icu": 5},
            {"id": 103, "name": "East River Medical Center", "lat": 40.7450, "lng": -73.9350, "trauma_level": "HIGH", "capacity": 45, "icu": 8},
            {"id": 104, "name": "Westside Community Clinic", "lat": 40.7550, "lng": -74.0100, "trauma_level": "LOW", "capacity": 20, "icu": 2}
        ]
        
        for hosp in self.hospitals:
            h_id = hosp["id"]
            self.graph.add_node(h_id, type="hospital", lat=hosp["lat"], lng=hosp["lng"], district=self.get_district_by_coords(hosp["lat"], hosp["lng"]))
            self.node_positions[h_id] = (hosp["lat"], hosp["lng"])
            # Connect to closest intersection
            closest_node = self.find_nearest_node(hosp["lat"], hosp["lng"], exclude_special=True)
            dist = self.haversine_distance(hosp["lat"], hosp["lng"], self.node_positions[closest_node][0], self.node_positions[closest_node][1])
            self.graph.add_edge(h_id, closest_node, distance=dist, speed_limit=30.0, base_traffic=1.0)

        # 4. Place 4 Ambulance Stations
        self.stations = [
            {"id": 201, "name": "Downtown Station 1", "lat": 40.7100, "lng": -73.9950},
            {"id": 202, "name": "North Station 2", "lat": 40.7900, "lng": -73.9700},
            {"id": 203, "name": "East Station 3", "lat": 40.7350, "lng": -73.9450},
            {"id": 204, "name": "West Station 4", "lat": 40.7600, "lng": -73.9950}
        ]
        
        for st in self.stations:
            s_id = st["id"]
            self.graph.add_node(s_id, type="station", lat=st["lat"], lng=st["lng"], district=self.get_district_by_coords(st["lat"], st["lng"]))
            self.node_positions[s_id] = (st["lat"], st["lng"])
            closest_node = self.find_nearest_node(st["lat"], st["lng"], exclude_special=True)
            dist = self.haversine_distance(st["lat"], st["lng"], self.node_positions[closest_node][0], self.node_positions[closest_node][1])
            self.graph.add_edge(s_id, closest_node, distance=dist, speed_limit=30.0, base_traffic=1.0)

    def get_district_by_coords(self, lat: float, lng: float) -> str:
        """Determine district/sector based on grid division of latitude and longitude."""
        # Split bounding box: Lat [40.7000, 40.8000], Lng [-74.0200, -73.9200]
        # Lat range divided in 2, Lng range divided in 3 -> 6 districts
        lat_idx = 0 if lat < 40.7500 else 1
        if lng < -73.9866:
            lng_idx = 0
        elif lng < -73.9533:
            lng_idx = 1
        else:
            lng_idx = 2
            
        districts_grid = [
            ["West Sector", "Downtown", "East Sector"],
            ["North Sector", "West Sector", "Industrial Zone"]
        ]
        # Keep safety defaults
        try:
            return districts_grid[lat_idx][lng_idx]
        except IndexError:
            return "Downtown"

    def find_nearest_node(self, lat: float, lng: float, exclude_special: bool = False) -> int:
        """Find the closest intersection node in the network to the given coordinates."""
        best_node = -1
        best_dist = float("inf")
        for node_id, data in self.graph.nodes(data=True):
            if exclude_special and data.get("type") in ["hospital", "station"]:
                continue
            dist = self.haversine_distance(lat, lng, data["lat"], data["lng"])
            if dist < best_dist:
                best_dist = dist
                best_node = node_id
        return best_node

    def get_route(self, start_lat: float, start_lng: float, end_lat: float, end_lng: float, 
                  traffic_level: str = "NORMAL", weather: str = "SUNNY") -> Dict[str, Any]:
        """
        Calculate route between two points. Maps coordinates to nearest intersections
        and runs Dijkstra's algorithm.
        """
        start_node = self.find_nearest_node(start_lat, start_lng)
        end_node = self.find_nearest_node(end_lat, end_lng)
        
        # Traffic multiplier
        traffic_mult = 1.0
        if traffic_level == "HEAVY":
            traffic_mult = 2.5
        elif traffic_level == "CONGESTED":
            traffic_mult = 4.0
            
        # Weather multiplier
        weather_mult = 1.0
        if weather == "RAINY":
            weather_mult = 1.2
        elif weather == "SNOWY":
            weather_mult = 1.6

        # Define dynamic weight helper
        def weight_func(u, v, d):
            dist = d["distance"]
            speed = d["speed_limit"]
            base_traffic = d.get("base_traffic", 1.0)
            
            # effective speed in km/h
            effective_speed = speed / (base_traffic * traffic_mult * weather_mult)
            # travel time in hours
            travel_time_hours = dist / effective_speed
            # travel time in seconds
            return travel_time_hours * 3600.0

        try:
            path_nodes = nx.shortest_path(self.graph, source=start_node, target=end_node, weight=weight_func)
            
            # Build route details
            path_coords = []
            
            # Start at original lat/lng
            path_coords.append([start_lat, start_lng])
            for node in path_nodes:
                path_coords.append([self.graph.nodes[node]["lat"], self.graph.nodes[node]["lng"]])
            path_coords.append([end_lat, end_lng])
            
            # Calculate total distance and total eta (seconds)
            total_dist_km = 0.0
            total_eta_seconds = 0.0
            
            # Compute distance and eta step-by-step
            for i in range(len(path_nodes) - 1):
                u = path_nodes[i]
                v = path_nodes[i+1]
                edge_data = self.graph[u][v]
                dist = edge_data["distance"]
                speed = edge_data["speed_limit"]
                effective_speed = speed / (edge_data.get("base_traffic", 1.0) * traffic_mult * weather_mult)
                
                total_dist_km += dist
                total_eta_seconds += (dist / effective_speed) * 3600.0
            
            # Add small terminal segment buffers
            start_buffer_dist = self.haversine_distance(start_lat, start_lng, self.graph.nodes[start_node]["lat"], self.graph.nodes[start_node]["lng"])
            end_buffer_dist = self.haversine_distance(self.graph.nodes[end_node]["lat"], self.graph.nodes[end_node]["lng"], end_lat, end_lng)
            
            total_dist_km += (start_buffer_dist + end_buffer_dist)
            total_eta_seconds += ((start_buffer_dist + end_buffer_dist) / 30.0) * 3600.0 # 30km/h avg in terminal segments
            
            return {
                "path": path_coords,
                "distance_km": round(total_dist_km, 2),
                "eta_seconds": round(total_eta_seconds, 1),
                "traffic_level": traffic_level
            }
        except nx.NetworkXNoPath:
            # Fallback path (direct line)
            dist = self.haversine_distance(start_lat, start_lng, end_lat, end_lng)
            eta = (dist / 30.0) * 3600.0
            return {
                "path": [[start_lat, start_lng], [end_lat, end_lng]],
                "distance_km": round(dist, 2),
                "eta_seconds": round(eta, 1),
                "traffic_level": traffic_level
            }

# Instantiate the global city router
city_router = CityRouter()
