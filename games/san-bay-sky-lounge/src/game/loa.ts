import { DESTINATIONS } from './config';
import { EN } from './lang';

/**
 * Câu loa thu sẵn: public/audio/loa/<tên>.mp3 (danh sách + lời trong public/audio/loa/KICH-BAN-THU-AM.md).
 * Có file thì phát file, thiếu file thì giọng máy đọc câu dự phòng. Bỏ file vào rồi tải lại trang là ăn.
 */
const NAMES = [
  'cat-canh',
  'mua-buu-thiep',
  'tiep-vien-1',
  'tiep-vien-2',
  'tiep-vien-3',
  'tiep-vien-4',
  ...Array.from({ length: 12 }, (_, i) => `thong-bao-${i + 1}`),
  ...DESTINATIONS.flatMap((d) => [`mo-cong-${d.slug}`, `goi-cuoi-${d.slug}`, `ha-canh-${d.slug}`, `chuc-${d.slug}`]),
];

const PRE = EN ? 'en-' : ''; // bản tiếng Anh: file en-<tên>.mp3 (giọng Kokoro, tools/loa-kokoro.py)
const have = new Set<string>();
// Vite trả trang index.html (200) cho file không có, nên phải xem loại nội dung là âm thanh
/** Xong khi đã kiểm hết file (chuyến đầu chờ cái này rồi mới mở cổng) */
export const loaReady = Promise.all(
  NAMES.map((n) =>
    fetch(`/audio/loa/${PRE}${n}.mp3`, { method: 'HEAD' })
      .then((r) => void (r.ok && r.headers.get('content-type')?.startsWith('audio') && have.add(n)))
      .catch(() => {}),
  ),
);

/** Câu đọc: file thu sẵn nếu có, không thì câu dự phòng cho giọng máy */
export const rec = (name: string, fallback: string) => (have.has(name) ? `@/audio/loa/${PRE}${name}.mp3` : fallback);
