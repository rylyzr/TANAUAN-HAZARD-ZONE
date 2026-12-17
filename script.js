// ============================================================
// Map Initialization & Basemaps
// ============================================================
const DEFAULT_CENTER = [11.1107, 125.0164]; // Tanauan, Leyte
const DEFAULT_ZOOM = 13;

const GEOJSON_URL = "https://raw.githubusercontent.com/rylyzr/ICT-FINAL-PROJECT/refs/heads/main/tanauan_data_final_with_capacity_notes.geojson";

const map = L.map("map", {
  center: DEFAULT_CENTER,
  zoom: DEFAULT_ZOOM,
  minZoom: 11,
  maxZoom: 19
});

const osmStreet = L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19
  }
);

const esriSatellite = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  {
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    maxZoom: 19
  }
);

const esriTopo = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
  {
    attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
    maxZoom: 19
  }
);

const openTopoMap = L.tileLayer(
  "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
  {
    attribution: "Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap",
    maxZoom: 17
  }
);

const cartoLight = L.tileLayer(
  "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
  {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    subdomains: "abcd",
    maxZoom: 19
  }
);

const cartoDark = L.tileLayer(
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    subdomains: "abcd",
    maxZoom: 19
  }
);

osmStreet.addTo(map);

L.control.layers(
  {
    "Street Map (OSM)": osmStreet,
    "Satellite Imagery (Esri)": esriSatellite,
    "Topographic (Esri)": esriTopo,
    "Terrain / Contours (OpenTopoMap)": openTopoMap,
    "Light Minimal (CARTO)": cartoLight,
    "Dark Mode (CARTO)": cartoDark
  },
  null,
  { collapsed: false }
).addTo(map);

L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);

// ============================================================
// Live Cursor Coordinates Readout
// ============================================================
const cursorCoordsEl = document.getElementById("cursor-coords");
map.on("mousemove", (event) => {
  const { lat, lng } = event.latlng;
  cursorCoordsEl.textContent = `Cursor: ${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`;
});

// ============================================================
// Command Center Reference Point
// ============================================================
const commandCenterLat = 11.1107;
const commandCenterLon = 125.0164;
const commandCenterName = "Tanauan Municipal Hall / MDRRMO Reference Point";

L.marker([commandCenterLat, commandCenterLon])
  .addTo(map)
  .bindPopup(
    `<div class="popup-card">
      <h3>${commandCenterName}</h3>
      <p><strong>Role:</strong> Primary Command &amp; Reference Point</p>
      <p><strong>Coordinates:</strong> ${commandCenterLat.toFixed(4)}° N, ${commandCenterLon.toFixed(4)}° E</p>
    </div>`
  );

// ============================================================
// Helpers & State
// ============================================================
const featureLayerGroup = L.layerGroup().addTo(map);
const routeLayerGroup = L.layerGroup().addTo(map);

let allRecords = [];
let activeType = "all";
let activeRisk = "all";
let searchQuery = "";

const searchInput = document.getElementById("search-input");
const typeFilters = document.getElementById("type-filters");
const riskFilters = document.getElementById("risk-filters");
const locationListEl = document.getElementById("location-list");
const visibleCountEl = document.getElementById("visible-count");
const nearestBannerEl = document.getElementById("nearest-banner");

function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFeatureColor(featureType, riskLevel) {
  if (featureType === "Evacuation Center") {
    return "#2563eb";
  }

  switch (riskLevel) {
    case "High":
      return "#dc2626";
    case "Moderate":
      return "#f59e0b";
    case "Low":
      return "#16a34a";
    default:
      return "#6b7280";
  }
}

function getSwatchClass(featureType, riskLevel) {
  if (featureType === "Evacuation Center") return "safe";
  switch (riskLevel) {
    case "High":
      return "high";
    case "Moderate":
      return "moderate";
    case "Low":
      return "low";
    default:
      return "ref";
  }
}

function formatDistance(meters) {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

function showBanner(text, isError = false) {
  nearestBannerEl.textContent = text;
  nearestBannerEl.className = isError ? "nearest-banner error" : "nearest-banner";
  nearestBannerEl.hidden = false;
}

function clearRouteAndBanner() {
  routeLayerGroup.clearLayers();
  nearestBannerEl.hidden = true;
  nearestBannerEl.textContent = "";
}

// ============================================================
// Nearest Evacuation Center Finder
// ============================================================
function getNearestEvacuationCenter(originLatLng) {
  const shelters = allRecords.filter(
    (rec) => rec.props.feature_type === "Evacuation Center"
  );

  if (shelters.length === 0) {
    return null;
  }

  let nearest = null;
  let minDistance = Infinity;

  for (const shelter of shelters) {
    const dist = originLatLng.distanceTo(shelter.latlng);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = shelter;
    }
  }

  return { shelter: nearest, distance: minDistance };
}

function findNearestEvacuationCenter(originLatLng, originLabel) {
  const result = getNearestEvacuationCenter(originLatLng);

  if (!result) {
    showBanner("No evacuation centers available in the dataset.", true);
    return;
  }

  const { shelter: nearest, distance: minDistance } = result;

  routeLayerGroup.clearLayers();

  if (!featureLayerGroup.hasLayer(nearest.marker)) {
    nearest.marker.addTo(routeLayerGroup);
  }

  const routeLine = L.polyline([originLatLng, nearest.latlng], {
    color: "#2563eb",
    weight: 3,
    dashArray: "8, 6",
    opacity: 0.9
  }).addTo(routeLayerGroup);

  map.fitBounds(routeLine.getBounds(), { padding: [60, 60], maxZoom: 16 });
  nearest.marker.openPopup();

  showBanner(
    `Nearest shelter to ${originLabel}: ${nearest.props.name} (${formatDistance(minDistance)} straight-line)`
  );
}

// ============================================================
// Filtering & Rendering
// ============================================================
function updateOverviewStats(records) {
  const total = records.length;
  const high = records.filter((r) => r.props.risk_level === "High").length;
  const mod = records.filter((r) => r.props.risk_level === "Moderate").length;
  const safe = records.filter(
    (r) => r.props.feature_type === "Evacuation Center"
  ).length;

  document.getElementById("stat-total").textContent = total;
  document.getElementById("stat-high").textContent = high;
  document.getElementById("stat-mod").textContent = mod;
  document.getElementById("stat-safe").textContent = safe;
}

function applyFilters() {
  const query = searchQuery.trim().toLowerCase();

  const filtered = allRecords.filter((rec) => {
    const { name, feature_type, risk_level, capacity_or_notes } = rec.props;

    if (activeType !== "all" && feature_type !== activeType) {
      return false;
    }
    if (activeRisk !== "all" && risk_level !== activeRisk) {
      return false;
    }
    if (query) {
      const haystack = `${name} ${feature_type} ${risk_level} ${capacity_or_notes}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  featureLayerGroup.clearLayers();
  for (const rec of filtered) {
    rec.marker.addTo(featureLayerGroup);
  }

  renderLocationList(filtered);
}

function renderLocationList(records) {
  visibleCountEl.textContent = records.length;
  locationListEl.innerHTML = "";

  if (records.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "No matching locations found.";
    locationListEl.appendChild(empty);
    return;
  }

  for (const rec of records) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "location-item";

    const swatch = document.createElement("span");
    swatch.className = `swatch ${getSwatchClass(
      rec.props.feature_type,
      rec.props.risk_level
    )}`;

    const meta = document.createElement("div");
    meta.className = "location-meta";

    const nameEl = document.createElement("span");
    nameEl.className = "location-name";
    nameEl.textContent = rec.props.name;

    const subEl = document.createElement("span");
    subEl.className = "location-sub";
    subEl.textContent = `${rec.props.feature_type} • ${rec.props.risk_level}`;

    meta.appendChild(nameEl);
    meta.appendChild(subEl);
    button.appendChild(swatch);
    button.appendChild(meta);

    button.addEventListener("click", () => {
      map.flyTo(rec.latlng, 16, { duration: 0.6 });
      rec.marker.openPopup();
    });

    li.appendChild(button);
    locationListEl.appendChild(li);
  }
}

// ============================================================
// UI Event Listeners
// ============================================================
searchInput.addEventListener("input", (event) => {
  searchQuery = event.target.value;
  applyFilters();
});

typeFilters.addEventListener("click", (event) => {
  const btn = event.target.closest(".chip");
  if (!btn) return;
  activeType = btn.dataset.type;
  typeFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  applyFilters();
});

riskFilters.addEventListener("click", (event) => {
  const btn = event.target.closest(".chip");
  if (!btn) return;
  activeRisk = btn.dataset.risk;
  riskFilters.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  btn.classList.add("active");
  applyFilters();
});

document.getElementById("btn-locate").addEventListener("click", () => {
  if (!navigator.geolocation) {
    showBanner("Geolocation is not supported by your browser.", true);
    return;
  }

  showBanner("Requesting your current location...");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const userLatLng = L.latLng(
        position.coords.latitude,
        position.coords.longitude
      );

      findNearestEvacuationCenter(userLatLng, "your location");

      L.circleMarker(userLatLng, {
        radius: 8,
        fillColor: "#111827",
        color: "#ffffff",
        weight: 2,
        fillOpacity: 1
      })
        .addTo(routeLayerGroup)
        .bindPopup("<strong>Your Current Location</strong>");
    },
    (err) => {
      showBanner(`Unable to get location: ${err.message}`, true);
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

document.getElementById("btn-reset").addEventListener("click", () => {
  clearRouteAndBanner();
  searchQuery = "";
  searchInput.value = "";
  activeType = "all";
  activeRisk = "all";

  typeFilters.querySelectorAll(".chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.type === "all");
  });
  riskFilters.querySelectorAll(".chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.risk === "all");
  });

  applyFilters();
  map.closePopup();
  map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.6 });
});

// ============================================================
// Load GeoJSON Data via Link
// ============================================================
fetch(GEOJSON_URL)
  .then((response) => {
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return response.json();
  })
  .then((geojsonData) => {
    allRecords = (geojsonData.features || []).map((feature) => {
      const props = feature.properties || {};
      const [lon, lat] = feature.geometry.coordinates;
      const latlng = L.latLng(lat, lon);
      const isEvac = props.feature_type === "Evacuation Center";
      const fillColor = getFeatureColor(props.feature_type, props.risk_level);

      const marker = L.circleMarker(latlng, {
        radius: isEvac ? 10 : 8,
        fillColor,
        color: "#111827",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.85
      });

      return { props, latlng, lon, lat, isEvac, fillColor, marker };
    });

    for (const rec of allRecords) {
      const { props, latlng, lon, lat, isEvac, fillColor, marker } = rec;
      const isHighOrModerate =
        !isEvac && (props.risk_level === "High" || props.risk_level === "Moderate");
      const nearestInfo = isHighOrModerate
        ? getNearestEvacuationCenter(latlng)
        : null;

      const distanceHTML = nearestInfo
        ? `<p><strong>Nearest Evac Center:</strong> ${escapeHTML(nearestInfo.shelter.props.name)} (${formatDistance(nearestInfo.distance)})</p>`
        : "";

      const nearestBtnHTML = isEvac
        ? ""
        : `<button type="button" class="popup-btn" data-find-nearest="true">Find Nearest Evacuation Center</button>`;

      const popupHTML = `
        <div class="popup-card">
          <h3>${escapeHTML(props.name)}</h3>
          <p><strong>Type:</strong> ${escapeHTML(props.feature_type)}</p>
          <p>
            <strong>Risk Level:</strong>
            <span class="badge" style="background-color: ${fillColor};">
              ${escapeHTML(props.risk_level)}
            </span>
          </p>
          <p><strong>Coordinates:</strong> ${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E</p>
          ${distanceHTML}
          <p><strong>Remarks:</strong> ${escapeHTML(props.capacity_or_notes)}</p>
          ${nearestBtnHTML}
        </div>
      `;

      marker.bindPopup(popupHTML);

      if (!isEvac) {
        marker.on("popupopen", (e) => {
          const popupEl = e.popup.getElement();
          if (!popupEl) return;
          const btn = popupEl.querySelector("[data-find-nearest]");
          if (btn) {
            btn.addEventListener("click", () => {
              findNearestEvacuationCenter(latlng, props.name);
            });
          }
        });
      }
    }

    updateOverviewStats(allRecords);
    applyFilters();
  })
  .catch((error) => {
    console.error("Failed to load GeoJSON data:", error);
    showBanner("Failed to load hazard GeoJSON data from the provided link.", true);
  });