# Tạo giọng loa sân bay bằng VieNeu-TTS (E:\02_AI\VieNeu-TTS) + lồng hiệu ứng loa bằng ffmpeg.
#   E:\02_AI\VieNeu-TTS\.venv\Scripts\python.exe tools/loa-vieneu.py            -> làm hết 23 câu
#   ... tools/loa-vieneu.py cat-canh mo-cong-rome                               -> chỉ làm câu có tên đó
# Giọng thô (wav) ở am-goc/ (không commit), bản cuối ở public/audio/loa/<tên>.mp3 (game tự dùng).
# Chữ viết theo cách đọc (SL 427 -> ét lờ bốn hai bảy) để máy đọc đúng; câu gốc xem KICH-BAN-THU-AM.md.
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'am-goc'
OUT = ROOT / 'public' / 'audio' / 'loa'

LOA = 'Mai Anh'  # nữ, Bắc, giọng tin tức. Chủ kênh chốt: mọi câu loa / tiếp viên / cơ trưởng đều giọng nữ này
CO_TRUONG = LOA

SO = 'không một hai ba bốn năm sáu bảy tám chín'.split()
CHU = {'A': 'a', 'B': 'bê', 'C': 'xê', 'D': 'đê'}
# danh sách thành phố dùng chung với game: src/data/destinations.json
DEST = [(d['slug'], d['doc'], d['flight'][3:], f"{CHU[d['gate'][0]]} {SO[int(d['gate'][1])]}")
        for d in json.loads((ROOT / 'src' / 'data' / 'destinations.json').read_text(encoding='utf-8'))]
CHUC = {d['slug']: d['chuc'] for d in json.loads((ROOT / 'src' / 'data' / 'destinations.json').read_text(encoding='utf-8'))}
# câu loa hàng không, phát lúc rảnh ở sảnh (game: GAME.paLines, file thong-bao-1..12)
THONG_BAO = [
    'Trước khi lên máy bay, quý khách vui lòng chuẩn bị sẵn thẻ lên máy bay và giấy tờ tùy thân.',
    'Quý khách đã làm thủ tục vui lòng di chuyển tới khu vực kiểm tra an ninh.',
    'Khi qua cửa an ninh, quý khách vui lòng bỏ điện thoại, máy tính xách tay và đồ kim loại vào khay.',
    'Chất lỏng trong hành lý xách tay không quá một trăm mi li lít mỗi chai, và đựng trong túi trong suốt.',
    'Pin sạc dự phòng phải để trong hành lý xách tay, không được để trong hành lý ký gửi.',
    'Quý khách vui lòng không để hành lý mà không có người trông coi trong nhà ga.',
    'Nhà ga không hút thuốc, kể cả thuốc lá điện tử. Xin cảm ơn quý khách đã hợp tác.',
    'Quý khách đi cùng trẻ nhỏ, người cao tuổi hoặc cần hỗ trợ, vui lòng báo nhân viên tại quầy để được lên máy bay trước.',
    'Hành lý xách tay vui lòng đặt gọn trong khoang hành lý phía trên, hoặc dưới ghế ngồi phía trước.',
    'Cửa lên máy bay sẽ đóng trước giờ khởi hành. Quý khách vui lòng có mặt tại cửa đúng giờ.',
    'Quý khách vui lòng kiểm tra lại tư trang trước khi rời khu vực chờ.',
    'Thẻ lên máy bay của quý khách có ghi số ghế và cửa ra máy bay, vui lòng theo dõi bảng thông tin chuyến bay.',
]
TIEP_VIEN = ['Xin mời quý khách tiếp theo!', 'Chúc quý khách bay vui vẻ!', 'Chúc quý khách thượng lộ bình an!', 'Xong rồi, mời quý khách qua cổng!']

# hiệu ứng: loa trần nhà ga (lọc dải, nén, vang sảnh) / bộ đàm buồng lái (lọc hẹp, vang ít)
FX_LOA = ('highpass=f=280,lowpass=f=4300,equalizer=f=2200:t=q:w=1.2:g=4,'
          'acompressor=threshold=-20dB:ratio=4:attack=5:release=120,'
          'apad=pad_dur=1.2,aecho=0.85:0.75:95|190|300|450:0.32|0.22|0.15|0.08,'
          'loudnorm=I=-16:TP=-1.5')
FX_CO_TRUONG = ('highpass=f=380,lowpass=f=3300,equalizer=f=1600:t=q:w=1:g=5,'
                'acompressor=threshold=-22dB:ratio=6:attack=3:release=80,'
                'apad=pad_dur=0.6,aecho=0.8:0.5:45|110:0.18|0.08,loudnorm=I=-16:TP=-1.5')


def chuyen(so: str) -> str:
    return 'ét lờ ' + ' '.join(SO[int(c)] for c in so)


def lines():
    for slug, city, so, cong in DEST:
        yield f'mo-cong-{slug}', LOA, FX_LOA, (
            f'Xin chú ý. Chuyến bay {chuyen(so)} đi {city} đang mở cổng tại cửa {cong}. '
            f'Quý khách vào lai là có vé, bình luận để lên máy bay trước nha.')
        yield f'goi-cuoi-{slug}', LOA, FX_LOA, (
            f'Thông báo gọi lần cuối cho chuyến bay {chuyen(so)} đi {city}. '
            f'Quý khách vui lòng di chuyển ngay tới cửa {cong}.')
        yield f'ha-canh-{slug}', CO_TRUONG, FX_CO_TRUONG, f'Kính thưa quý khách, chào mừng quý khách đã đến với {city}.'
        yield f'chuc-{slug}', CO_TRUONG, FX_CO_TRUONG, CHUC[slug]
    yield 'cat-canh', LOA, FX_LOA, ('Kính thưa quý khách, chuyến bay chuẩn bị cất cánh. Quý khách vui lòng thắt dây an toàn, '
                                    'dựng thẳng lưng ghế và chuyển điện thoại sang chế độ máy bay. Xin cảm ơn.')
    yield 'mua-buu-thiep', LOA, FX_LOA, 'Mưa bưu thiếp! Cảm ơn cả nhà thả tim nha.'
    for k, t in enumerate(TIEP_VIEN, 1):
        yield f'tiep-vien-{k}', LOA, FX_LOA, t
    for k, t in enumerate(THONG_BAO, 1):
        yield f'thong-bao-{k}', LOA, FX_LOA, t


def main():
    want = sys.argv[1:]
    todo = [l for l in lines() if not want or l[0] in want]
    if '--thieu' in want:  # chỉ làm file chưa có
        todo = [l for l in lines() if not (OUT / f'{l[0]}.mp3').exists()]
    RAW.mkdir(exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    from vieneu import Vieneu  # chỉ có trong .venv của VieNeu-TTS

    tts = Vieneu()
    for name, voice, fx, text in todo:
        wav = RAW / f'{name}.wav'
        tts.save(tts.infer(text, voice=voice), str(wav))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-af', fx,
                        '-ac', '1', '-ar', '44100', '-b:a', '128k', str(OUT / f'{name}.mp3')], check=True)
        print('xong', name)


if __name__ == '__main__':
    main()
