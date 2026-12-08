/** Thứ tiếng của buổi live: chọn ở trang điều khiển, server ghi vào trang (window.__LANG). Đổi tiếng thì mọi trang tải lại. */
export const EN = ((window as { __LANG?: string }).__LANG ?? import.meta.env.VITE_LANG) === 'en';
/** Chọn chữ theo thứ tiếng */
export const L = <T,>(vi: T, en: T): T => (EN ? en : vi);
