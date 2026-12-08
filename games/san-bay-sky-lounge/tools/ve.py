# Vẽ asset bằng ComfyUI (Flux.2 Klein) qua tool có sẵn của dai-dao-pk.
#   python tools/ve.py            -> vẽ hết, mỗi món N bản (hạt giống ngẫu nhiên) vào anh-goc/
#   python tools/ve.py rome khach -> chỉ vẽ món có tên chứa chữ đó
# ComfyUI phải đang chạy ở 127.0.0.1:8188. Sau khi chọn bản đẹp: python tools/cat-nen.py
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMFY = ROOT.parent / 'dai-dao-pk' / 'tools' / 'comfy-ve.py'
OUT = ROOT / 'anh-goc'

STYLE = ('flat vector illustration, cozy modern 2D game art, soft rounded shapes, clean thin outlines, '
         'gentle gradients, warm palette, no text, no letters, no logos, no watermark')
CUT = 'isolated on a plain solid flat magenta #FF00FF background, nothing else in the background, no shadow on the ground'
WINDOW = ('panoramic landscape seen from an airport, warm golden sunset sky with soft drifting clouds, '
          'flat empty grey airport tarmac in the bottom quarter, no airplanes, no people')

# tên, cỡ ảnh, số bản, prompt
ASSETS = [
    ('canh-da-nang', '1024x432', 3, f'Da Nang Vietnam, a long golden dragon-shaped arch bridge over a calm river, modern city skyline, distant green mountains, {WINDOW}, {STYLE}'),
    ('canh-phu-quoc', '1024x432', 3, f'Phu Quoc island Vietnam, tropical beach with coconut palm trees, turquoise sea, small wooden fishing boats, {WINDOW}, {STYLE}'),
    ('canh-tokyo', '1024x432', 3, f'Japan, snowy Mount Fuji in the distance, a five-storey red pagoda, pink cherry blossom trees, small city roofs, {WINDOW}, {STYLE}'),
    ('canh-seoul', '1024x432', 3, f'Seoul Korea, a slim white communication tower on top of a green hill, traditional Korean palace roofs, modern buildings, {WINDOW}, {STYLE}'),
    ('canh-paris', '1024x432', 3, f'Paris France in daytime, the Eiffel Tower in the distance, cream stone buildings with grey roofs, tree-lined river, {WINDOW}, {STYLE}'),
    ('canh-cairo', '1024x432', 3, f'Giza Egypt, three great pyramids in golden desert sand, a few camels, palm trees, {WINDOW}, {STYLE}'),
    ('canh-rome', '1024x432', 3, f'Rome Italy, the ancient Colosseum amphitheater, tall cypress and umbrella pine trees, terracotta roofs, {WINDOW}, {STYLE}'),
    ('may-bay', '1024x432', 3, f'side view of one cute rounded white passenger jet airliner parked, facing right, muted teal and gold stripe along the body, round windows, landing gear down, whole plane visible, {CUT}, {STYLE}'),
    ('sanh', '1088x864', 3, f'cozy modern airport check-in hall interior seen from slightly above, polished cream tiled floor, '
     f'a small coffee corner with round wooden tables and potted plants on the left side, a VIP lounge with soft teal sofas on the right side, '
     f'warm wood wall panels, big empty open floor in the middle, empty, no people, no counters, {STYLE}'),
    ('nv-nu', '512x768', 3, f'one cute chibi young Vietnamese female airline check-in staff, navy blue uniform with a gold neck scarf, neat bun hair, friendly smile, waving one hand, front view, full body, exactly two arms, natural hands, {CUT}, {STYLE}'),
    ('nv-nam', '512x768', 3, f'one cute chibi young Vietnamese male airline check-in staff, navy blue uniform with a gold tie, short neat black hair, friendly smile, holding a small ticket scanner, front view, full body, exactly two arms, natural hands, {CUT}, {STYLE}'),
    ('khach-nu', '512x768', 6, f'one cute chibi young woman traveler seen from directly behind, walking away, long hair or ponytail, pulling a small rolling suitcase, colorful dress or jacket, back of the head visible, full body, {CUT}, {STYLE}'),
    ('khach-lon', '512x768', 4, f'one cute chibi middle-aged traveler seen from directly behind, walking away, short grey hair, wearing a cardigan, pulling a small rolling suitcase, back of the head visible, full body, {CUT}, {STYLE}'),
    ('khach', '512x768', 8, f'one cute chibi traveler seen from directly behind, walking away, pulling a small rolling suitcase, casual colorful clothes, back of the head visible, full body, {CUT}, {STYLE}'),
]


# thành phố thêm sau: lấy prompt từ destinations.json + destinations-en.json (mục "scene", null = đã có ảnh)
for f in ('destinations.json', 'destinations-en.json'):
    for d in json.loads((ROOT / 'src' / 'data' / f).read_text(encoding='utf-8')):
        if d.get('scene'):
            ASSETS.append((f"canh-{d['slug']}", '1024x432', 2, f"{d['scene']}, {WINDOW}, {STYLE}"))

# 4 bộ đồng phục mới (bộ 1 = nv-nu / nv-nam gốc): vẽ lại từ ảnh gốc, giữ nguyên người, chỉ đổi đồ
DONG_PHUC = {
    2: ('a burgundy red airline uniform with a cream neck scarf', 'a burgundy red airline suit with a cream tie'),
    3: ('an emerald green airline uniform with a white neck scarf', 'an emerald green airline suit with a white tie'),
    4: ('a light sky blue airline uniform with a navy neck scarf and a small pillbox hat', 'a light sky blue airline suit with a navy tie and a pilot-style cap'),
    5: ('a Vietnamese ao dai airline uniform: a long red silk tunic reaching the ankles, split into a front panel and a back panel from the waist, worn over loose white silk trousers, small gold trim on the collar, no Chinese qipao', 'a white airline suit with gold buttons and a red tie'),
}
for k, (nu, nam) in DONG_PHUC.items():
    for who, outfit in (('nu', nu), ('nam', nam)):
        ASSETS.append((f'dp-{who}-{k}', '512x768', 3,
                       f'the same chibi airline staff character from the reference image, same face, same hair, same pose, same art style, '
                       f'now wearing {outfit}, front view, full body, {CUT}', ROOT / 'anh-goc' / f'nv-{who}-goc.png'))

# nền cảnh cất cánh (màn dọc): đường băng nhìn ngang, trời hoàng hôn
ASSETS.append(('duong-bang', '720x1280', 3, 'a long empty airport runway seen from the side at ground level, runway lights and white markings, '
               'grass edge, distant control tower and hills, huge warm sunset sky with big soft clouds filling the upper two thirds, '
               f'no airplanes, no people, {STYLE}'))


def main():
    want = sys.argv[1:]
    for name, size, n, prompt, *ref in ASSETS:
        if want and not any(w in name for w in want):
            continue
        for k in range(1, n + 1):
            out = OUT / f'{name}-{k}.png'
            if out.exists():
                continue
            subprocess.run([sys.executable, str(COMFY), str(out), prompt, *map(str, ref), '--size', size], check=True)


if __name__ == '__main__':
    main()
