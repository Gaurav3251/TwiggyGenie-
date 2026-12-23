"""Preset delivery areas, so no geocoding service is needed. The first one is the city default."""

AREAS: dict[str, list[dict]] = {
    "Bengaluru": [
        {"name": "MG Road", "lat": 12.975, "lng": 77.606},
        {"name": "Koramangala", "lat": 12.935, "lng": 77.624},
        {"name": "Hebbal", "lat": 13.035, "lng": 77.597},
    ],
    "Mumbai": [
        {"name": "Bandra", "lat": 19.06, "lng": 72.836},
        {"name": "Andheri", "lat": 19.119, "lng": 72.847},
        {"name": "Powai", "lat": 19.118, "lng": 72.905},
    ],
    "Delhi": [
        {"name": "Connaught Place", "lat": 28.63, "lng": 77.217},
        {"name": "Karol Bagh", "lat": 28.652, "lng": 77.19},
        {"name": "Hauz Khas", "lat": 28.549, "lng": 77.2},
    ],
    "Hyderabad": [
        {"name": "Banjara Hills", "lat": 17.415, "lng": 78.448},
        {"name": "Hitech City", "lat": 17.443, "lng": 78.377},
        {"name": "Secunderabad", "lat": 17.44, "lng": 78.498},
    ],
    "Chennai": [
        {"name": "T. Nagar", "lat": 13.042, "lng": 80.234},
        {"name": "Adyar", "lat": 13.006, "lng": 80.257},
        {"name": "Anna Nagar", "lat": 13.085, "lng": 80.21},
    ],
    "Pune": [
        {"name": "Shivajinagar", "lat": 18.531, "lng": 73.844},
        {"name": "Kothrud", "lat": 18.507, "lng": 73.807},
        {"name": "Viman Nagar", "lat": 18.567, "lng": 73.914},
    ],
}
