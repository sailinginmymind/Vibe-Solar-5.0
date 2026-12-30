const KEY = 'vibe_solar_location_v1';

export const LocationService = {
  saved() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || null;
    } catch {
      return null;
    }
  },

  save(location) {
    localStorage.setItem(KEY, JSON.stringify(location));
  },

  clear() {
    localStorage.removeItem(KEY);
  },

  async gps() {
    if (!navigator.geolocation) {
      throw new Error('Geolocalizzazione non supportata');
    }

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        pos => {
          resolve({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            altitude: Number.isFinite(pos.coords.altitude) ? pos.coords.altitude : null,
            heading: Number.isFinite(pos.coords.heading) ? pos.coords.heading : null,
            speed: Number.isFinite(pos.coords.speed) ? pos.coords.speed : null,
            label: 'Posizione GPS',
            source: 'gps',
            updatedAt: new Date().toISOString()
          });
        },
        err => {
          const messages = {
            1: 'Permesso posizione negato',
            2: 'Posizione non disponibile',
            3: 'Timeout geolocalizzazione'
          };
          reject(new Error(messages[err.code] || 'Posizione non disponibile'));
        },
        { enableHighAccuracy: true, timeout: 18000, maximumAge: 120000 }
      );
    });
  },

  async search(query) {
    const q = String(query || '').trim();
    if (!q) throw new Error('Inserisci una località');

    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', q);
    url.searchParams.set('count', '1');
    url.searchParams.set('language', 'it');
    url.searchParams.set('format', 'json');

    const response = await fetch(url);
    if (!response.ok) throw new Error('Ricerca località non disponibile');

    const data = await response.json();
    const r = data.results?.[0];
    if (!r) throw new Error('Località non trovata');

    return {
      lat: r.latitude,
      lon: r.longitude,
      label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
      source: 'manual',
      updatedAt: new Date().toISOString()
    };
  }
};