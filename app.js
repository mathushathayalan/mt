const PARIS = { lat: 48.8566, lon: 2.3522, name: 'Paris' };
const LIMITS = { velib: 200, fountains: 200 };
const API = {
  velib: 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/velib-disponibilite-en-temps-reel/records?limit=50',
  fountains: 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/fontaines-a-boire/records?limit=50',
};

const state = {
  velib: [],
  fountains: [],
  weather: null,
  air: null,
  userPosition: null,
};

const nodes = {
  navToggle: document.getElementById('navToggle'),
  siteNav: document.getElementById('siteNav'),
  heroTemp: document.getElementById('heroTemp'),
  heroAqi: document.getElementById('heroAqi'),
  heroStations: document.getElementById('heroStations'),
  heroFountains: document.getElementById('heroFountains'),
  velibCount: document.getElementById('velibCount'),
  velibUpdated: document.getElementById('velibUpdated'),
  velibSearch: document.getElementById('velibSearch'),
  velibSearchCount: document.getElementById('velibSearchCount'),
  velibList: document.getElementById('velibList'),
  fountainSearch: document.getElementById('fountainSearch'),
  fountainList: document.getElementById('fountainList'),
  fountainCount: document.getElementById('fountainCount'),
  currentTemp: document.getElementById('currentTemp'),
  apparentTemp: document.getElementById('apparentTemp'),
  humidity: document.getElementById('humidity'),
  windSpeed: document.getElementById('windSpeed'),
  weatherSummary: document.getElementById('weatherSummary'),
  weatherEmoji: document.getElementById('weatherEmoji'),
  airQualityLabel: document.getElementById('airQualityLabel'),
  airQualityValue: document.getElementById('airQualityValue'),
  aqiBarFill: document.getElementById('aqiBarFill'),
  pm25: document.getElementById('pm25'),
  pm10: document.getElementById('pm10'),
  no2: document.getElementById('no2'),
  ozone: document.getElementById('ozone'),
  smartTip: document.getElementById('smartTip'),
  locateVelibBtn: document.getElementById('locateVelibBtn'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  chatMessages: document.getElementById('chatMessages'),
};

const velibMap = L.map('velibMap', { zoomControl: true }).setView([PARIS.lat, PARIS.lon], 13);
const fountainMap = L.map('fountainMap', { zoomControl: true }).setView([PARIS.lat, PARIS.lon], 13);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(velibMap);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors',
}).addTo(fountainMap);

const velibLayer = L.layerGroup().addTo(velibMap);
const fountainLayer = L.layerGroup().addTo(fountainMap);
let userMarker = null;

init();

async function init() {
  installUiEvents();
  showLoadingState();
  await Promise.allSettled([loadVelibStations(), loadFountains(), loadEnvironment()]);
  setTimeout(() => {
    velibMap.invalidateSize();
    fountainMap.invalidateSize();
  }, 250);
}

function installUiEvents() {
  nodes.navToggle?.addEventListener('click', () => nodes.siteNav.classList.toggle('open'));
  nodes.velibSearch?.addEventListener('input', () => renderVelib(nodes.velibSearch.value));
  nodes.fountainSearch?.addEventListener('input', () => renderFountains(nodes.fountainSearch.value));
  nodes.locateVelibBtn?.addEventListener('click', () => locateUser());

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', () => {
      setTimeout(() => {
        velibMap.invalidateSize();
        fountainMap.invalidateSize();
      }, 250);
    });
  });

  nodes.chatForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = nodes.chatInput.value.trim();
    if (!message) return;

    appendMessage('user', message);
    nodes.chatInput.value = '';
    appendMessage('assistant', 'Je réfléchis…', true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, context: buildChatContext() }),
      });

      const data = await response.json();
      removeTypingMessage();
      appendMessage('assistant', data.text || data.error || 'Réponse indisponible.');
    } catch (error) {
      removeTypingMessage();
      appendMessage('assistant', "Le chatbot n'est pas disponible pour le moment. Vérifiez le backend et la clé API.");
    }
  });
}

function showLoadingState() {
  nodes.velibList.innerHTML = '<div class="loader">Chargement des stations Vélib’…</div>';
  nodes.fountainList.innerHTML = '<div class="loader">Chargement des fontaines…</div>';
}

async function fetchPaginatedRecords(baseUrl, maxRecords = 200) {
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil(maxRecords / pageSize));
  const requests = [];

  for (let i = 0; i < pages; i += 1) {
    const url = new URL(baseUrl);
    url.searchParams.set('limit', String(pageSize));
    url.searchParams.set('offset', String(i * pageSize));
    requests.push(fetch(url.toString()).then(ensureJson));
  }

  const responses = await Promise.all(requests);
  return responses.flatMap((payload) => payload.results || []);
}

function ensureJson(response) {
  if (!response.ok) {
    throw new Error(`Erreur API (${response.status})`);
  }
  return response.json();
}

async function loadVelibStations() {
  try {
    const results = await fetchPaginatedRecords(API.velib, 200);
    state.velib = results
      .map((station) => normalizeVelibStation(station))
      .filter((station) => Number.isFinite(station.lat) && Number.isFinite(station.lon));

    nodes.heroStations.textContent = String(state.velib.length);
    nodes.velibCount.textContent = String(state.velib.length);
    nodes.velibUpdated.textContent = formatTime(state.velib[0]?.lastUpdated || new Date().toISOString());

    renderVelib();
  } catch (error) {
    nodes.velibList.innerHTML = '<div class="empty-state">Impossible de charger les stations Vélib’. Vérifiez que le site est lancé via un serveur local.</div>';
    nodes.velibSearchCount.textContent = '0 résultat';
    console.error(error);
  }
}

function normalizeVelibStation(station) {
  const coords = station.coordonnees_geo || station.geo_point_2d || station.geo || station.coordinates || {};
  const lat = coords.lat ?? coords[1] ?? station.lat ?? station.latitude;
  const lon = coords.lon ?? coords.lng ?? coords[0] ?? station.lon ?? station.longitude;
  const city = station.nom_arrondissement_communes || 'Paris';

  return {
    id: station.stationcode || station.station_code || station.recordid || `${station.name}-${lat}-${lon}`,
    name: station.name || 'Station Vélib’',
    address: city,
    lat: Number(lat),
    lon: Number(lon),
    bikes: Number(station.numbikesavailable ?? station.num_bikes_available ?? 0),
    mechanical: Number(station.mechanical ?? station.num_mechanical_bikes ?? 0),
    ebike: Number(station.ebike ?? station.num_ebikes_available ?? 0),
    docks: Number(station.numdocksavailable ?? station.num_docks_available ?? 0),
    capacity: Number(station.capacity ?? 0),
    isInstalled: String(station.is_installed ?? 'OUI') === 'OUI',
    lastUpdated: station.duedate || station.last_updated || station.date,
  };
}

function renderVelib(search = '') {
  const query = search.trim().toLowerCase();
  const filtered = state.velib
    .filter((station) => `${station.name} ${station.address}`.toLowerCase().includes(query))
    .sort((a, b) => {
      const distanceA = Number.isFinite(a.distance) ? a.distance : Infinity;
      const distanceB = Number.isFinite(b.distance) ? b.distance : Infinity;
      if (distanceA !== distanceB) return distanceA - distanceB;
      return b.bikes - a.bikes;
    })
    .slice(0, LIMITS.velib);

  nodes.velibSearchCount.textContent = `${filtered.length} résultat${filtered.length > 1 ? 's' : ''}`;
  velibLayer.clearLayers();
  nodes.velibList.innerHTML = '';

  if (!filtered.length) {
    nodes.velibList.innerHTML = '<div class="empty-state">Aucune station ne correspond à votre recherche.</div>';
    return;
  }

  const bounds = [];

  filtered.forEach((station) => {
    const isRich = station.bikes > 5;
    const marker = L.circleMarker([station.lat, station.lon], {
      radius: 8,
      weight: 2,
      color: isRich ? '#7ef7c2' : '#ff7b8a',
      fillColor: isRich ? '#7ef7c2' : '#ff7b8a',
      fillOpacity: 0.72,
    }).addTo(velibLayer);

    marker.bindPopup(velibPopup(station));
    marker.bindTooltip(escapeHtml(station.name), { direction: 'top', offset: [0, -8] });
    marker.on('mouseover', () => marker.openTooltip());
    marker.on('mouseout', () => marker.closeTooltip());
    bounds.push([station.lat, station.lon]);

    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'list-item';
    item.innerHTML = `
      <div class="result-row">
        <h4>${escapeHtml(station.name)}</h4>
        <strong>${station.bikes} vélos</strong>
      </div>
      <p>${escapeHtml(station.address)}</p>
      <div class="result-badges">
        <span>Électriques : ${station.ebike}</span>
        <span>Mécaniques : ${station.mechanical}</span>
        <span>Bornes libres : ${station.docks}</span>
        ${Number.isFinite(station.distance) ? `<span>${station.distance.toFixed(2)} km</span>` : ''}
      </div>
    `;

    item.addEventListener('click', () => {
      velibMap.flyTo([station.lat, station.lon], 16, { duration: 0.6 });
      marker.openPopup();
      document.querySelectorAll('#velibList .list-item').forEach((el) => el.classList.remove('active'));
      item.classList.add('active');
    });

    nodes.velibList.appendChild(item);
  });

  if (!state.userPosition && bounds.length) {
    velibMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
  }
}

function velibPopup(station) {
  return `
    <div class="custom-popup">
      <h4>${escapeHtml(station.name)}</h4>
      <p>${escapeHtml(station.address)}</p>
      <p><strong>${station.bikes}</strong> vélos disponibles</p>
      <p>⚡ ${station.ebike} électriques • 🚲 ${station.mechanical} mécaniques</p>
      <p>🅿️ ${station.docks} bornes libres</p>
    </div>
  `;
}

async function loadFountains() {
  try {
    const results = await fetchPaginatedRecords(API.fountains, 200);
    state.fountains = results
      .map((fountain) => normalizeFountain(fountain))
      .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon));

    nodes.heroFountains.textContent = String(state.fountains.length);
    nodes.fountainCount.textContent = String(state.fountains.length);
    renderFountains();
  } catch (error) {
    nodes.fountainList.innerHTML = '<div class="empty-state">Impossible de charger les fontaines. Vérifiez que le site est lancé via un serveur local.</div>';
    console.error(error);
  }
}

function normalizeFountain(fountain) {
  const coords = fountain.geo_point_2d || fountain.geo_shape?.geometry?.coordinates || fountain.geom_x_y || {};
  const rawLat = coords.lat ?? coords[1] ?? fountain.latitude;
  const rawLon = coords.lon ?? coords[0] ?? fountain.longitude;
  const streetNumber = fountain.no_voirie_pair || fountain.no_voirie_impair || '';
  const street = [streetNumber, fountain.voie].filter(Boolean).join(' ');

  return {
    id: fountain.gid || fountain.recordid || `${fountain.modele}-${rawLat}-${rawLon}`,
    name: fountain.modele || fountain.type_objet || 'Fontaine à eau',
    district: fountain.commune || 'Paris',
    address: street || fountain.adresse || fountain.voie || 'Adresse non renseignée',
    status: String(fountain.dispo || fountain.etat || 'OUI') === 'OUI' ? 'Disponible' : 'Indisponible',
    type: fountain.type_objet || fountain.modele || 'Fontaine',
    lat: Number(rawLat),
    lon: Number(rawLon),
  };
}

function renderFountains(search = '') {
  const query = search.trim().toLowerCase();
  const filtered = state.fountains
    .filter((item) => `${item.name} ${item.address} ${item.type} ${item.district}`.toLowerCase().includes(query))
    .slice(0, LIMITS.fountains);

  fountainLayer.clearLayers();
  nodes.fountainList.innerHTML = '';

  if (!filtered.length) {
    nodes.fountainList.innerHTML = '<div class="empty-state">Aucune fontaine ne correspond à votre recherche.</div>';
    return;
  }

  const bounds = [];

  filtered.forEach((item) => {
    const marker = L.marker([item.lat, item.lon]).addTo(fountainLayer);
    marker.bindPopup(`
      <div class="custom-popup">
        <h4>${escapeHtml(item.name)}</h4>
        <p>${escapeHtml(item.address)}</p>
        <p>Type : ${escapeHtml(item.type)}</p>
        <p>Statut : ${escapeHtml(item.status)}</p>
      </div>
    `);
    marker.bindTooltip(escapeHtml(item.address), { direction: 'top', offset: [0, -8] });
    marker.on('mouseover', () => marker.openTooltip());
    marker.on('mouseout', () => marker.closeTooltip());
    bounds.push([item.lat, item.lon]);

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'list-item';
    card.innerHTML = `
      <div class="result-row">
        <h4>${escapeHtml(item.name)}</h4>
        <strong>${escapeHtml(item.status)}</strong>
      </div>
      <p>${escapeHtml(item.address)}</p>
      <div class="result-badges">
        <span>${escapeHtml(item.type)}</span>
        <span>${escapeHtml(item.district)}</span>
      </div>
    `;

    card.addEventListener('click', () => {
      fountainMap.flyTo([item.lat, item.lon], 16, { duration: 0.6 });
      marker.openPopup();
      document.querySelectorAll('#fountainList .list-item').forEach((el) => el.classList.remove('active'));
      card.classList.add('active');
    });

    nodes.fountainList.appendChild(card);
  });

  if (bounds.length) {
    fountainMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
  }
}

async function loadEnvironment() {
  try {
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${PARIS.lat}&longitude=${PARIS.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=Europe%2FParis`;
    const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${PARIS.lat}&longitude=${PARIS.lon}&current=european_aqi,us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&timezone=Europe%2FParis`;

    const [weatherResponse, airResponse] = await Promise.all([fetch(weatherUrl), fetch(airUrl)]);
    const weatherData = await ensureJson(weatherResponse);
    const airData = await ensureJson(airResponse);

    state.weather = weatherData.current || null;
    state.air = airData.current || null;

    const weather = state.weather || {};
    const air = state.air || {};
    const label = weatherCodeToLabel(weather.weather_code);
    const emoji = weatherCodeToEmoji(weather.weather_code);
    const airLabel = airQualityLabel(air.european_aqi ?? air.us_aqi ?? 0);
    const airValue = Number(air.european_aqi ?? air.us_aqi ?? 0);

    nodes.currentTemp.textContent = `${round(weather.temperature_2m)}°C`;
    nodes.apparentTemp.textContent = `${round(weather.apparent_temperature)}°C`;
    nodes.humidity.textContent = `${round(weather.relative_humidity_2m)}%`;
    nodes.windSpeed.textContent = `${round(weather.wind_speed_10m)} km/h`;
    nodes.weatherSummary.textContent = label;
    nodes.weatherEmoji.textContent = emoji;
    nodes.heroTemp.textContent = `${round(weather.temperature_2m)}°C`;

    nodes.airQualityLabel.textContent = airLabel;
    nodes.airQualityValue.textContent = String(airValue);
    nodes.heroAqi.textContent = String(airValue);
    nodes.aqiBarFill.style.width = `${Math.min(100, Math.max(10, airValue))}%`;
    nodes.pm25.textContent = valueWithUnit(air.pm2_5, 'µg/m³');
    nodes.pm10.textContent = valueWithUnit(air.pm10, 'µg/m³');
    nodes.no2.textContent = valueWithUnit(air.nitrogen_dioxide, 'µg/m³');
    nodes.ozone.textContent = valueWithUnit(air.ozone, 'µg/m³');
    nodes.smartTip.textContent = buildSmartTip(weather, air);
  } catch (error) {
    console.error(error);
  }
}

function buildSmartTip(weather, air) {
  const aqi = Number(air.european_aqi ?? air.us_aqi ?? 0);
  const temp = Number(weather.temperature_2m ?? 0);
  if (aqi >= 70) {
    return "La qualité de l'air est dégradée : privilégiez les trajets courts, les itinéraires moins circulés et les efforts intenses en extérieur en dehors des pics.";
  }
  if (temp >= 27) {
    return "Il fait chaud : combinez la carte des fontaines à eau avec vos trajets Vélib' pour prévoir des pauses hydratation dans la ville.";
  }
  if (Number(weather.wind_speed_10m ?? 0) > 25) {
    return "Vent soutenu : pour un trajet vélo, vérifiez les stations les mieux dotées avant de partir et anticipez un temps de parcours un peu plus long.";
  }
  return "Conditions plutôt favorables : c'est un bon moment pour privilégier la mobilité douce et organiser un trajet urbain à vélo ou à pied.";
}

function locateUser() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      state.userPosition = { lat: coords.latitude, lon: coords.longitude };
      velibMap.flyTo([coords.latitude, coords.longitude], 14, { duration: 0.8 });

      if (userMarker) userMarker.remove();
      userMarker = L.marker([coords.latitude, coords.longitude]).addTo(velibMap).bindPopup('Vous êtes ici');
      userMarker.openPopup();

      state.velib = state.velib.map((station) => ({
        ...station,
        distance: distanceInKm(coords.latitude, coords.longitude, station.lat, station.lon),
      }));

      renderVelib(nodes.velibSearch.value);
    },
    () => {
      appendMessage('assistant', 'Je ne peux pas accéder à votre position. Vous pouvez quand même utiliser la recherche de station.');
    }
  );
}

function buildChatContext() {
  const topVelib = state.velib.slice(0, 5).map((s) => ({
    station: s.name,
    bikes: s.bikes,
    ebikes: s.ebike,
    docks: s.docks,
  }));

  return {
    city: PARIS.name,
    weather: state.weather,
    air: state.air,
    fountainsLoaded: state.fountains.length,
    topVelib,
  };
}

function appendMessage(role, text, typing = false) {
  if (!nodes.chatMessages) return;
  const div = document.createElement('div');
  div.className = `message ${role}`;
  if (typing) div.dataset.typing = 'true';
  div.textContent = text;
  nodes.chatMessages.appendChild(div);
  nodes.chatMessages.scrollTop = nodes.chatMessages.scrollHeight;
}

function removeTypingMessage() {
  const typing = nodes.chatMessages?.querySelector('[data-typing="true"]');
  if (typing) typing.remove();
}

function weatherCodeToLabel(code) {
  const labels = {
    0: 'Ciel dégagé',
    1: 'Peu nuageux',
    2: 'Partiellement nuageux',
    3: 'Couvert',
    45: 'Brume',
    48: 'Brouillard givrant',
    51: 'Bruine légère',
    61: 'Pluie faible',
    63: 'Pluie modérée',
    65: 'Pluie soutenue',
    71: 'Neige faible',
    80: 'Averses légères',
    81: 'Averses modérées',
    82: 'Averses fortes',
    95: 'Orage',
  };
  return labels[code] || 'Conditions variables';
}

function weatherCodeToEmoji(code) {
  if (code === 0) return '☀️';
  if ([1, 2].includes(code)) return '⛅';
  if ([3, 45, 48].includes(code)) return '☁️';
  if ([51, 61, 63, 65, 80, 81, 82].includes(code)) return '🌧️';
  if ([71].includes(code)) return '❄️';
  if ([95].includes(code)) return '⛈️';
  return '🌤️';
}

function airQualityLabel(value) {
  if (value <= 20) return 'Très bon';
  if (value <= 40) return 'Bon';
  if (value <= 60) return 'Moyen';
  if (value <= 80) return 'Dégradé';
  if (value <= 100) return 'Mauvais';
  return 'Très mauvais';
}

function formatTime(value) {
  if (!value) return '--';
  try {
    return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
  } catch {
    return '--';
  }
}

function round(value) {
  return Number.isFinite(Number(value)) ? Math.round(Number(value)) : '--';
}

function valueWithUnit(value, unit) {
  return Number.isFinite(Number(value)) ? `${Math.round(Number(value))} ${unit}` : `-- ${unit}`;
}

function distanceInKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
// CHATBOT GEMINI
async function sendMessageToAI(message) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Erreur chatbot");
  }

  return data.text;
}

// gestion bouton
document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("sendBtn");
  const input = document.getElementById("chatInput");
  const messages = document.getElementById("chatMessages");

  if (!btn || !input || !messages) return;

  btn.addEventListener("click", async () => {
    const message = input.value.trim();
    if (!message) return;

    // message utilisateur
    const userMsg = document.createElement("div");
    userMsg.textContent = "Vous : " + message;
    messages.appendChild(userMsg);

    input.value = "";

    try {
      const reply = await sendMessageToAI(message);

      const botMsg = document.createElement("div");
      botMsg.textContent = "Assistant : " + reply;
      messages.appendChild(botMsg);
    } catch (error) {
      const err = document.createElement("div");
      err.textContent = "Erreur : " + error.message;
      messages.appendChild(err);
    }
  });
});