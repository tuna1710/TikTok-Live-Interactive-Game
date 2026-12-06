import { EventEmitter } from 'node:events';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import type { LiveConnectionStatus, LiveEventStats } from '../src/types/game.js';

export interface TikTokModuleEvents {
  status: (payload: {
    status: LiveConnectionStatus;
    uniqueId?: string;
    roomId?: string;
    message?: string;
  }) => void;
  chat: (payload: { sender: string; message: string; userId: string; avatarUrl?: string }) => void;
  gift: (payload: {
    sender: string;
    giftName: string;
    diamondCount: number;
    count: number;
    totalCount: number;
    userId: string;
    avatarUrl?: string;
  }) => void;
  like: (payload: { sender: string; count: number; total: number; avatarUrl?: string }) => void;
  follow: (payload: { sender: string; userId: string; avatarUrl?: string }) => void;
  viewers: (payload: { viewers: number }) => void;
  stats: (payload: LiveEventStats) => void;
}

interface ResolvedRoom {
  uniqueId: string;
  roomId?: string;
  isLive?: boolean;
  offlineConfirmed?: boolean;
}

export function normalizeTikTokTarget(raw: string): { target: string; isNumericRoomId: boolean } {
  let clean = raw.trim();
  const urlMatch = clean.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/i);
  if (urlMatch && urlMatch[1]) {
    clean = urlMatch[1];
  }
  const roomQueryMatch = clean.match(/[?&]room_id=(\d{10,})/i);
  if (roomQueryMatch && roomQueryMatch[1]) {
    return { target: roomQueryMatch[1], isNumericRoomId: true };
  }
  clean = clean.replace(/^@+/, '').split(/[/?#]/)[0].trim();
  const isNumericRoomId = /^\d{10,}$/.test(clean);
  return { target: clean, isNumericRoomId };
}

async function resolveRoomDirect(rawInput: string): Promise<ResolvedRoom> {
  const { target, isNumericRoomId } = normalizeTikTokTarget(rawInput);
  if (!target) {
    throw new Error('Vui lòng nhập @username, link Live hoặc Room ID TikTok.');
  }

  if (isNumericRoomId) {
    return { uniqueId: `room_${target}`, roomId: target, isLive: true };
  }

  // Step 1: Try TikTok api-live/user/room/ (reliable even from cloud IPs)
  try {
    const apiUrl = `https://www.tiktok.com/api-live/user/room/?aid=1988&sourceType=54&uniqueId=${encodeURIComponent(target)}`;
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        Referer: `https://www.tiktok.com/@${target}/live`,
      },
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        statusCode?: number;
        data?: {
          user?: { roomId?: string };
          liveRoom?: { status?: number };
        };
      };

      const roomId = json?.data?.user?.roomId;
      const status = json?.data?.liveRoom?.status;
      if (roomId) {
        if (status === 4) {
          return { uniqueId: target, roomId, isLive: false, offlineConfirmed: true };
        }
        return { uniqueId: target, roomId, isLive: true };
      }
    }
  } catch {
    // Fall through to HTML lookup / connector built-in resolution
  }

  // Step 2: Try scraping TikTok live page HTML (SIGI_STATE or __UNIVERSAL_DATA_FOR_REHYDRATION__)
  try {
    const pageUrl = `https://www.tiktok.com/@${encodeURIComponent(target)}/live`;
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      const html = await res.text();
      const sigiMatch = html.match(/<script id="SIGI_STATE" type="application\/json">(.*?)<\/script>/);
      if (sigiMatch?.[1]) {
        const parsed = JSON.parse(sigiMatch[1]) as {
          LiveRoom?: {
            liveRoomUserInfo?: {
              user?: { roomId?: string };
              liveRoom?: { status?: number };
            };
          };
        };
        const info = parsed?.LiveRoom?.liveRoomUserInfo;
        const roomId = info?.user?.roomId;
        const status = info?.liveRoom?.status;
        if (roomId) {
          return {
            uniqueId: target,
            roomId,
            isLive: status !== 4,
            offlineConfirmed: status === 4,
          };
        }
      }

      const roomIdRegex = html.match(/"roomId"\s*:\s*"(\d{10,})"/);
      if (roomIdRegex?.[1]) {
        return { uniqueId: target, roomId: roomIdRegex[1], isLive: true };
      }
    }
  } catch {
    // Fall through to TikTokLiveConnection built-in resolver
  }

  return { uniqueId: target };
}

/**
 * Modular TikTok Live Connector (inspired by Vua Tieng Viet 2 architecture).
 * Passwordless 1-click connection with multi-source room resolution and auto-reconnect.
 */
export class TikTokLiveModule extends EventEmitter {
  private conn: TikTokLiveConnection | null = null;
  private status: LiveConnectionStatus = 'offline';
  private activeTarget: string = '';
  private activeRoomId: string = '';
  private giftRepeatTracker = new Map<string, number>();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private manualDisconnect = false;
  private stats: LiveEventStats = { chats: 0, gifts: 0, likes: 0, follows: 0 };

  public getStatus(): LiveConnectionStatus {
    return this.status;
  }

  public getStats(): LiveEventStats {
    return { ...this.stats };
  }

  private emitStatus(status: LiveConnectionStatus, message?: string) {
    this.status = status;
    this.emit('status', {
      status,
      uniqueId: this.activeTarget || undefined,
      roomId: this.activeRoomId || undefined,
      message,
    });
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async cleanupConnection() {
    this.giftRepeatTracker.clear();
    if (this.conn) {
      try {
        this.conn.removeAllListeners();
        await this.conn.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      this.conn = null;
    }
  }

  public async disconnect(silent = false): Promise<void> {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.reconnectAttempts = 0;
    await this.cleanupConnection();
    this.activeTarget = '';
    this.activeRoomId = '';
    if (!silent) {
      this.emitStatus('offline');
    }
  }

  public async connect(rawTarget: string, isRetry = false): Promise<void> {
    this.clearReconnectTimer();
    if (!isRetry) {
      this.manualDisconnect = false;
      this.reconnectAttempts = 0;
      this.stats = { chats: 0, gifts: 0, likes: 0, follows: 0 };
      this.emit('stats', this.getStats());
    }

    await this.cleanupConnection();

    let resolved: ResolvedRoom;
    try {
      resolved = await resolveRoomDirect(rawTarget);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tên kênh TikTok không hợp lệ.';
      this.emitStatus('error', msg);
      return;
    }

    this.activeTarget = resolved.uniqueId;
    this.emitStatus(isRetry ? 'reconnecting' : 'connecting');

    if (resolved.offlineConfirmed) {
      this.emitStatus('error', `@${resolved.uniqueId} hiện chưa bật Live hoặc đã tắt Live.`);
      return;
    }

    let hasConnected = false;
    try {
      const conn = new TikTokLiveConnection(resolved.uniqueId, {
        processInitialData: false,
        // When we already resolved roomId, skip webcast/room/info/ to avoid datacenter IP blocks
        fetchRoomInfoOnConnect: !resolved.roomId,
        enableExtendedGiftInfo: false,
        ...(process.env.SIGN_API_KEY ? { signApiKey: process.env.SIGN_API_KEY } : {}),
      });
      this.conn = conn;

      const extractAvatarUrl = (user: unknown): string | undefined => {
        if (!user || typeof user !== 'object') return undefined;
        const u = user as {
          avatarThumb?: { urlList?: string[] };
          avatarMedium?: { urlList?: string[] };
          avatarLarge?: { urlList?: string[] };
          profilePictureUrl?: string;
          profilePicture?: { url?: string[]; urls?: string[] };
        };
        return (
          u.avatarThumb?.urlList?.[0] ||
          u.avatarMedium?.urlList?.[0] ||
          u.avatarLarge?.urlList?.[0] ||
          u.profilePictureUrl ||
          u.profilePicture?.url?.[0] ||
          u.profilePicture?.urls?.[0] ||
          undefined
        );
      };

      conn.on(WebcastEvent.CHAT, (data) => {
        const sender = data.user?.nickname || 'Người xem';
        const content = data.content || '';
        if (!content) return;
        this.stats.chats += 1;
        this.emit('chat', {
          sender,
          message: content,
          userId: data.user?.id || sender,
          avatarUrl: extractAvatarUrl(data.user),
        });
        this.emit('stats', this.getStats());
      });

      conn.on(WebcastEvent.GIFT, (data) => {
        const sender = data.user?.nickname || 'Mạnh Thường Quân';
        const giftName = data.gift?.name || 'Quà TikTok';
        const diamondCount = Number(data.gift?.diamondCount || 1);
        const repeatCount = Number(data.repeatCount || 1);
        const isComboGift = Boolean(data.gift?.combo);

        let delta = repeatCount;
        if (isComboGift && data.groupId) {
          const key = `${data.user?.id || sender}:${data.giftId}:${data.groupId}`;
          const prevCount = this.giftRepeatTracker.get(key) || 0;
          delta = Math.max(0, repeatCount - prevCount);
          this.giftRepeatTracker.set(key, repeatCount);
          if (data.repeatEnd) {
            this.giftRepeatTracker.delete(key);
          }
        }

        if (delta <= 0) return;

        this.stats.gifts += delta;
        this.emit('gift', {
          sender,
          giftName,
          diamondCount,
          count: delta,
          totalCount: repeatCount,
          userId: data.user?.id || sender,
          avatarUrl: extractAvatarUrl(data.user),
        });
        this.emit('stats', this.getStats());
      });

      conn.on(WebcastEvent.LIKE, (data) => {
        const sender = data.user?.nickname || 'Khán giả';
        const count = Number(data.count || 1);
        const total = Number(data.total || 0);
        this.stats.likes += count;
        this.emit('like', { sender, count, total, avatarUrl: extractAvatarUrl(data.user) });
        this.emit('stats', this.getStats());
      });

      conn.on(WebcastEvent.FOLLOW, (data) => {
        const sender = data.user?.nickname || 'Bạn mới';
        this.stats.follows += 1;
        this.emit('follow', {
          sender,
          userId: data.user?.id || sender,
          avatarUrl: extractAvatarUrl(data.user),
        });
        this.emit('stats', this.getStats());
      });

      conn.on(WebcastEvent.ROOM_USER, (data) => {
        const viewers = Number(data.total || 0);
        if (viewers > 0) {
          this.emit('viewers', { viewers });
        }
      });

      conn.on(WebcastEvent.STREAM_END, () => {
        this.manualDisconnect = true;
        this.emitStatus('offline', `Phiên Live của @${this.activeTarget} đã kết thúc.`);
        void this.cleanupConnection();
      });

      conn.on(ControlEvent.DISCONNECTED, () => {
        if (this.conn !== conn || this.manualDisconnect || !hasConnected) return;
        this.scheduleReconnect(rawTarget);
      });

      conn.on(ControlEvent.ERROR, (err) => {
        if (!hasConnected || this.manualDisconnect) return;
        const errMsg = err instanceof Error ? err.message : String(err || 'Lỗi kết nối');
        console.error(`[TikTok Module Stream Error @${this.activeTarget}]`, errMsg);
      });

      const state = await conn.connect(resolved.roomId);
      hasConnected = true;
      this.reconnectAttempts = 0;
      this.activeRoomId = state.roomId || resolved.roomId || '';
      this.emitStatus('connected');
    } catch (err) {
      await this.cleanupConnection();
      const errName = err instanceof Error ? err.constructor.name : '';
      const rawMsg = err instanceof Error ? err.message : String(err || 'Không thể kết nối');
      console.error(`[TikTok Module Connect Error @${resolved.uniqueId}]`, errName, rawMsg);

      let friendlyMsg = `Không kết nối được tới @${resolved.uniqueId}: ${rawMsg}`;
      if (errName === 'UserOfflineError' || /isn't online|offline|not live/i.test(rawMsg)) {
        friendlyMsg = `@${resolved.uniqueId} hiện chưa bật Live hoặc đã tắt Live.`;
      } else if (errName === 'InvalidUniqueIdError' || /invalid uniqueId|not found/i.test(rawMsg)) {
        friendlyMsg = `Không tìm thấy tài khoản TikTok @${resolved.uniqueId}.`;
      } else if (
        errName === 'SignatureRateLimitError' ||
        /429|rate limit|too many connections/i.test(rawMsg)
      ) {
        friendlyMsg = `Máy chủ ký TikTok (EulerStream) đang giới hạn kết nối tạm thời (429). Vui lòng đợi 30–60 giây rồi bấm Kết Nối lại.`;
      } else if (/Failed to retrieve Room ID|Failed to extract/i.test(rawMsg)) {
        friendlyMsg = `Không tìm được Room ID của @${resolved.uniqueId}. Hãy chắc chắn kênh đang bật Live hoặc nhập trực tiếp Room ID số.`;
      }

      this.emitStatus('error', friendlyMsg);
    }
  }

  private scheduleReconnect(rawTarget: string) {
    if (this.manualDisconnect || this.reconnectAttempts >= 3) {
      this.emitStatus('offline', `Đã ngắt kết nối khỏi @${this.activeTarget}.`);
      return;
    }
    this.reconnectAttempts += 1;
    const delayMs = this.reconnectAttempts * 3000;
    this.emitStatus(
      'reconnecting',
      `Mất kết nối với @${this.activeTarget}, đang tự kết nối lại (${this.reconnectAttempts}/3)...`
    );
    this.reconnectTimer = setTimeout(() => {
      if (!this.manualDisconnect) {
        void this.connect(rawTarget, true);
      }
    }, delayMs);
  }
}
