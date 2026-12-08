import type { Destination } from './config';
import { EN } from './lang';

/** Thời tiết hiện tại của thành phố từ Open-Meteo (miễn phí, không cần khoá; chỉ gửi toạ độ thành phố). */
export interface Weather {
  temp: number; // độ C, làm tròn
  sky: string; // "trời quang", "có mưa"...
}

// mã thời tiết WMO -> lời đọc
function skyOf(code: number) {
  if (EN) return skyEn(code);
  if (code === 0) return 'trời quang';
  if (code <= 2) return 'trời ít mây';
  if (code === 3) return 'trời nhiều mây';
  if (code <= 48) return 'có sương mù';
  if (code <= 57) return 'có mưa phùn';
  if (code <= 67) return 'có mưa';
  if (code <= 77) return 'có tuyết';
  if (code <= 82) return 'có mưa rào';
  if (code <= 86) return 'có mưa tuyết';
  return 'có dông';
}

function skyEn(code: number) {
  if (code === 0) return 'clear skies';
  if (code <= 2) return 'a few clouds';
  if (code === 3) return 'cloudy skies';
  if (code <= 48) return 'some fog';
  if (code <= 57) return 'light drizzle';
  if (code <= 67) return 'rain';
  if (code <= 77) return 'snow';
  if (code <= 82) return 'rain showers';
  if (code <= 86) return 'snow showers';
  return 'thunderstorms';
}

export async function fetchWeather(d: Destination): Promise<Weather | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${d.lat}&longitude=${d.lon}&current=temperature_2m,weather_code`;
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const c = (await r.json())?.current;
    if (typeof c?.temperature_2m !== 'number' || typeof c?.weather_code !== 'number') return null;
    return { temp: Math.round(c.temperature_2m), sky: skyOf(c.weather_code) };
  } catch {
    return null; // mất mạng / chậm: bỏ câu thời tiết
  }
}
