const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const number = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;

/**
 * Profiles use local wall-clock hours [0,24). If endHour <= startHour,
 * the load crosses midnight. Days use JS weekday numbering: 0=Sun ... 6=Sat.
 */
export const LoadEngine = {
  normalize(profile = {}) {
    return {
      id: String(profile.id || `load_${Math.random().toString(36).slice(2, 9)}`),
      name: String(profile.name || 'Carico').trim().slice(0, 60),
      powerW: clamp(number(profile.powerW), 0, 100000),
      startHour: clamp(number(profile.startHour), 0, 23.99),
      endHour: clamp(number(profile.endHour, 24), 0, 24),
      days: Array.isArray(profile.days) ? [...new Set(profile.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))] : [0,1,2,3,4,5,6],
      enabled: profile.enabled !== false
    };
  },
  isActive(profile, date) {
    const p = this.normalize(profile);
    if (!p.enabled || p.powerW <= 0 || p.days.length === 0) return false;
    const hour = date.getUTCHours() + date.getUTCMinutes() / 60;
    const day = date.getUTCDay();
    if (p.endHour > p.startHour) return p.days.includes(day) && hour >= p.startHour && hour < p.endHour;
    if (p.endHour < p.startHour) {
      if (hour >= p.startHour) return p.days.includes(day);
      if (hour < p.endHour) return p.days.includes((day + 6) % 7);
    }
    return false;
  },
  wattsAt(profiles = [], date) {
    return profiles.reduce((sum, p) => sum + (this.isActive(p, date) ? this.normalize(p).powerW : 0), 0);
  },
  hourlySeries(profiles = [], times = []) {
    return times.map(item => {
      const date = item instanceof Date ? item : new Date(item.time || item);
      const durationHours = Math.max(0, number(item.durationHours, 1));
      return { time: date.toISOString(), durationHours, loadW: this.wattsAt(profiles, date), loadWh: this.wattsAt(profiles, date) * durationHours };
    });
  },
  summary(profiles = []) {
    const normalized = profiles.map(p => this.normalize(p));
    const dailyWhByDay = Array(7).fill(0);
    let peakW = 0;
    // Integrate in 15-minute steps, respecting local day and overnight schedules.
    for (let day = 0; day < 7; day++) {
      const base = Date.UTC(2026, 0, 4 + day, 0, 0, 0, 0); // Sunday, stable UTC wall-clock reference
      for (let m = 0; m < 1440; m += 15) {
        const d = new Date(base + m * 60000);
        const watts = this.wattsAt(normalized, d);
        peakW = Math.max(peakW, watts);
        dailyWhByDay[day] += watts * 0.25;
      }
    }
    const weeklyWh = dailyWhByDay.reduce((a,b) => a+b, 0);
    return { weeklyWh, averageDailyWh: weeklyWh / 7, peakW, dailyWhByDay };
  }
};
