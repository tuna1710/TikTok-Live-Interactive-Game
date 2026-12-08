import { IS_STAGE } from './live/page';
import { StageFrame } from './live/StageFrame';
import { Dashboard } from './live/Dashboard';
import { useGame } from './game/useGame';
import { GameStage } from './game/GameStage';
import { HidePanel, SimPanel } from './game/parts';
import { EN } from './game/lang';
import { sendControl } from './live/page';

export default function App() {
  const game = useGame();

  // Trang cho TikTok LIVE Studio: chỉ có màn hình game
  if (IS_STAGE) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-black">
        <StageFrame>
          <GameStage game={game} />
        </StageFrame>
      </div>
    );
  }

  // Trang điều khiển
  return (
    <Dashboard
      status={game.status}
      channelName={game.channelName}
      autoLive={{ durationMs: 90_000, comment: () => 'đi chơi thôi' }}
      top={
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 p-4 text-sm text-white">
          <span className="font-bold">Thứ tiếng:</span>
          {(
            [
              ['vi', '🇻🇳 Tiếng Việt (30 thành phố)', !EN],
              ['en', '🇬🇧 English (50 cities)', EN],
            ] as const
          ).map(([v, label, on]) => (
            <button
              key={v}
              className={`rounded-lg px-3 py-1.5 ${on ? 'bg-sky-500 font-bold' : 'bg-slate-700 hover:bg-slate-600'}`}
              onClick={() => !on && confirm('Đổi tiếng sẽ tải lại trang stage, chuyến đang bay bị xoá. Đổi?') && sendControl('setLang', v)}
            >
              {label}
            </button>
          ))}
        </div>
      }
      extra={
        <div className="space-y-3 rounded-2xl bg-slate-900 p-4">
          <div className="text-sm font-bold text-white">Sân bay: giả lập + ẩn tên</div>
          <SimPanel />
          <HidePanel />
          <p className="text-xs text-slate-400">Trên trang stage: phím D bật bảng giả lập, phím M tắt/bật nhạc.</p>
        </div>
      }
      preview={
        <StageFrame maxHeight={720}>
          <GameStage game={game} />
        </StageFrame>
      }
    />
  );
}
