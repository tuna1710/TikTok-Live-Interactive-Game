# Giọng loa tiếng Anh bằng Kokoro (giọng nữ af_heart, chạy trên máy) + hiệu ứng loa ffmpeg (dùng chung với loa-vieneu.py).
#   E:\Capcut\voiceclone\.venv\Scripts\python.exe tools/loa-kokoro.py          -> làm hết
#   ... tools/loa-kokoro.py --thieu                                            -> chỉ làm file chưa có
#   ... tools/loa-kokoro.py cat-canh mo-cong-tokyo                             -> chỉ làm câu có tên đó
# Ra public/audio/loa/en-<tên>.mp3; game bản tiếng Anh tự dùng (src/game/loa.ts). Lời phải khớp GAME_EN trong config.ts.
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'audio' / 'loa'
VOICE = 'af_heart'

sys.path.insert(0, str(ROOT / 'tools'))
FX = __import__('loa-vieneu').FX_LOA
FX_CO_TRUONG = __import__('loa-vieneu').FX_CO_TRUONG

SO = 'zero one two three four five six seven eight nine'.split()
DATA = json.loads((ROOT / 'src' / 'data' / 'destinations-en.json').read_text(encoding='utf-8'))

THONG_BAO = [
    'Before boarding, please have your boarding pass and ID ready.',
    'Passengers who have checked in, please proceed to the security checkpoint.',
    'At security, please place your phone, laptop and any metal items in the tray.',
    'Liquids in your carry-on must be no more than one hundred milliliters per bottle, packed in a clear bag.',
    'Power banks must stay in your carry-on, not in checked luggage.',
    'Please do not leave your bags unattended anywhere in the terminal.',
    'This is a no-smoking terminal, including e-cigarettes. Thank you for your cooperation.',
    'Passengers traveling with small children, elderly passengers, or anyone needing assistance, please let our staff know so you can board first.',
    'Please store your carry-on in the overhead bin or under the seat in front of you.',
    'Boarding gates close before departure. Please be at your gate on time.',
    'Please make sure you have all your belongings before leaving the waiting area.',
    'Your boarding pass shows your seat and gate number. Please keep an eye on the flight information screens.',
]
TIEP_VIEN = ['Next passenger, please!', 'Have a lovely flight!', 'Safe travels!', 'All set, this way please!']


def chuyen(f: str) -> str:  # 'SL 432' -> 'S L four three two'
    return 'S L ' + ' '.join(SO[int(c)] for c in f[3:])


def cong(g: str) -> str:  # 'A1' -> 'A one'
    return f'{g[0]} {SO[int(g[1:])]}'


def lines():
    for d in DATA:
        s, city, f, g = d['slug'], d['doc'], chuyen(d['flight']), cong(d['gate'])
        yield f'mo-cong-{s}', FX, (f'Attention please. Flight {f} to {city} is now boarding at gate {g}. '
                                   'Join the live to get your ticket, and drop a comment to board first.')
        yield f'goi-cuoi-{s}', FX, f'Final call for flight {f} to {city}. Passengers, please proceed to gate {g} immediately.'
        yield f'ha-canh-{s}', FX_CO_TRUONG, f'Ladies and gentlemen, welcome to {city}.'
        yield f'chuc-{s}', FX_CO_TRUONG, d['chuc']
    yield 'cat-canh', FX, ('Ladies and gentlemen, we are preparing for takeoff. Please fasten your seatbelt, return your seat '
                           'to the upright position, and switch your phone to airplane mode. Thank you.')
    yield 'mua-buu-thiep', FX, 'Postcard shower! Thanks for all the likes, everyone.'
    for k, t in enumerate(TIEP_VIEN, 1):
        yield f'tiep-vien-{k}', FX, t
    for k, t in enumerate(THONG_BAO, 1):
        yield f'thong-bao-{k}', FX, t


def main():
    want = sys.argv[1:]
    todo = list(lines())
    if '--thieu' in want:
        todo = [l for l in todo if not (OUT / f'en-{l[0]}.mp3').exists()]
    elif want:
        todo = [l for l in todo if l[0] in want]
    OUT.mkdir(parents=True, exist_ok=True)
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline  # chỉ có trong .venv của voiceclone

    pipe = KPipeline(lang_code='a')
    tmp = Path(tempfile.mkdtemp())
    for name, fx, text in todo:
        audio = np.concatenate([np.asarray(a) for _, _, a in pipe(text, voice=VOICE, speed=0.95)])
        wav = tmp / f'{name}.wav'
        sf.write(wav, audio, 24000)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-af', fx,
                        '-ac', '1', '-ar', '44100', '-b:a', '128k', str(OUT / f'en-{name}.mp3')], check=True)
        print('xong', name, flush=True)


if __name__ == '__main__':
    main()
