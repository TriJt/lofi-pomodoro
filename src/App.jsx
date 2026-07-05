import { useState, useRef, useEffect, useMemo, useCallback } from 'react';

// ---------- Tự động lấy toàn bộ mp3 trong src/music ----------
// Chỉ cần bỏ file .mp3 vào thư mục src/music, Vite sẽ tự nhận diện
// khi bạn chạy `npm run dev` (hoặc build lại). Không cần sửa code.
const musicModules = import.meta.glob('./music/*.mp3', { eager: true });

const DEFAULT_TRACKS = Object.entries(musicModules)
  .map(([path, mod]) => ({
    name: path.split('/').pop().replace(/\.[^/.]+$/, ''),
    url: mod.default,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

// ---------- 3 cấp độ ----------
const PRESETS = {
  classic: { focus: 25, brk: 5, long: 15, cycles: 4, label: '😊 Classic' },
  productive: { focus: 50, brk: 10, long: 20, cycles: 4, label: '🧠 Productive' },
  beast: { focus: 90, brk: 15, long: 30, cycles: 4, label: '🔥 Beast' },
};

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function makeInitialEngine(mode = 'classic') {
  const p = PRESETS[mode];
  return {
    mode,
    phase: 'focus', // 'focus' | 'break' | 'long'
    cycle: 1,
    remaining: p.focus * 60,
    running: false,
    focusMin: p.focus,
    breakMin: p.brk,
    longMin: p.long,
    totalCycles: p.cycles,
  };
}

function minutesForPhase(engine, phase) {
  if (phase === 'focus') return engine.focusMin;
  if (phase === 'break') return engine.breakMin;
  return engine.longMin;
}

// Tính trạng thái kế tiếp khi bộ đếm về 0
function advance(engine) {
  let { phase, cycle, totalCycles } = engine;
  if (phase === 'focus') {
    phase = cycle >= totalCycles ? 'long' : 'break';
  } else if (phase === 'break') {
    cycle += 1;
    phase = 'focus';
  } else {
    cycle = 1;
    phase = 'focus';
  }
  const next = { ...engine, phase, cycle };
  next.remaining = minutesForPhase(next, phase) * 60;
  return next;
}

function buildSequence(totalCycles) {
  const seq = [];
  for (let i = 1; i <= totalCycles; i++) {
    seq.push({ type: 'focus', cycle: i });
    seq.push(i < totalCycles ? { type: 'break', cycle: i } : { type: 'long', cycle: i });
  }
  return seq;
}

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 660;
    g.gain.value = 0.15;
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    o.stop(ctx.currentTime + 0.9);
  } catch (e) {
    /* ignore */
  }
}

export default function App() {
  const [engine, setEngine] = useState(() => makeInitialEngine('classic'));
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.7);

  const audioRef = useRef(null);
  const prevPhaseRef = useRef(engine.phase);
  const tracks = useMemo(() => DEFAULT_TRACKS, []);

  // ---------- Đồng hồ đếm ngược ----------
  useEffect(() => {
    if (!engine.running) return;
    const id = setInterval(() => {
      setEngine((prev) => {
        if (prev.remaining > 1) {
          return { ...prev, remaining: prev.remaining - 1 };
        }
        return advance(prev);
      });
    }, 1000);
    return () => clearInterval(id);
  }, [engine.running]);

  // ---------- Chuông báo khi đổi pha ----------
  useEffect(() => {
    if (prevPhaseRef.current !== engine.phase) {
      playChime();
      prevPhaseRef.current = engine.phase;
    }
  }, [engine.phase, engine.cycle]);

  // ---------- Đổi màu nền khi nghỉ ----------
  useEffect(() => {
    document.body.classList.toggle('phase-break', engine.phase !== 'focus');
  }, [engine.phase]);

  // ---------- Nhạc tự chạy theo bộ đếm giờ ----------
  // Đây là phần sửa lỗi "không nghe được nhạc": việc play() được gọi
  // ngay trong lúc người dùng bấm nút Bắt đầu (một hành động chuột thật),
  // nên trình duyệt luôn cho phép phát, không bị chặn autoplay.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || tracks.length === 0) return;
    if (engine.running) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [engine.running, tracks.length]);

  // ---------- Đổi bài ----------
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || tracks.length === 0) return;
    if (isPlaying || engine.running) {
      audio.play().catch(() => {});
    }
  }, [trackIndex]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const applyPreset = useCallback((mode) => {
    setEngine(makeInitialEngine(mode));
  }, []);

  const resetTimer = useCallback(() => {
    setEngine((prev) => ({
      ...prev,
      running: false,
      phase: 'focus',
      cycle: 1,
      remaining: prev.focusMin * 60,
    }));
  }, []);

  const toggleRunning = useCallback(() => {
    setEngine((prev) => ({ ...prev, running: !prev.running }));
  }, []);

  const updateSetting = useCallback((field, value, min, max) => {
    const v = clamp(parseInt(value, 10) || 1, min, max);
    setEngine((prev) => {
      const next = { ...prev, mode: 'custom', [field]: v, running: false };
      next.phase = 'focus';
      next.cycle = 1;
      next.remaining = next.focusMin * 60;
      return next;
    });
  }, []);

  const nextTrack = useCallback(() => {
    if (tracks.length === 0) return;
    setTrackIndex((i) => (i + 1) % tracks.length);
  }, [tracks.length]);

  const prevTrack = useCallback(() => {
    if (tracks.length === 0) return;
    setTrackIndex((i) => (i - 1 + tracks.length) % tracks.length);
  }, [tracks.length]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || tracks.length === 0) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  }, [tracks.length]);

  // Space để bắt đầu / tạm dừng (bỏ qua khi đang gõ trong ô input)
  useEffect(() => {
    const handler = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
        e.preventDefault();
        toggleRunning();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [toggleRunning]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen();
    }
  };

  const sequence = buildSequence(engine.totalCycles);
  const currentTrack = tracks[trackIndex];

  let phaseText;
  if (engine.phase === 'focus') phaseText = <>Tập trung — Vòng {engine.cycle}/{engine.totalCycles}</>;
  else if (engine.phase === 'break') phaseText = <>Nghỉ ngắn — Vòng {engine.cycle}/{engine.totalCycles}</>;
  else phaseText = <>Nghỉ dài</>;

  return (
    <>
      <video className="bg-video" autoPlay loop muted playsInline src="/videos/background.mp4" />
      <div className="bg-overlay" />
      <div className="wrap">
      <h1 className="brand">🎧 Lofi Focus</h1>
      <p className="tagline">Pomodoro cùng nhạc lofi của riêng bạn</p>

      <div className={`deck ${engine.running ? 'running' : ''}`}>
        <div className="reels">
          <div className="reel"><div className="hub" /></div>
          <div className="reel"><div className="hub" /></div>
        </div>

        <div className="mode-row">
          {Object.entries(PRESETS).map(([key, p]) => (
            <button
              key={key}
              className={`mode-btn ${engine.mode === key ? 'active' : ''}`}
              onClick={() => applyPreset(key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="phase-label"><b>{phaseText}</b></div>
        <div className="timer">{formatTime(engine.remaining)}</div>

        <div className="dots">
          {sequence.map((s, i) => {
            const isBreakType = s.type === 'break' || s.type === 'long';
            const active = s.type === engine.phase && s.cycle === engine.cycle;
            return (
              <div
                key={i}
                className={`dot ${isBreakType ? 'break' : 'focus'} ${active ? 'active' : ''}`}
              />
            );
          })}
        </div>

        <div className="controls-row">
          <button className="btn primary" onClick={toggleRunning}>
            {engine.running ? 'Tạm dừng' : engine.remaining < minutesForPhase(engine, engine.phase) * 60 ? 'Tiếp tục' : 'Bắt đầu'}
          </button>
          <button className="btn" onClick={resetTimer}>Đặt lại</button>
          <button className="btn icon" onClick={toggleFullscreen} title="Toàn màn hình">⛶</button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">Tùy chỉnh thời gian (phút)</div>
        <div className="custom-grid">
          <label>
            Tập trung
            <input
              type="number" min="1" max="180"
              value={engine.focusMin}
              onChange={(e) => updateSetting('focusMin', e.target.value, 1, 180)}
            />
          </label>
          <label>
            Nghỉ ngắn
            <input
              type="number" min="1" max="60"
              value={engine.breakMin}
              onChange={(e) => updateSetting('breakMin', e.target.value, 1, 60)}
            />
          </label>
          <label>
            Nghỉ dài
            <input
              type="number" min="1" max="90"
              value={engine.longMin}
              onChange={(e) => updateSetting('longMin', e.target.value, 1, 90)}
            />
          </label>
          <label>
            Số vòng trước nghỉ dài
            <input
              type="number" min="1" max="10"
              value={engine.totalCycles}
              onChange={(e) => updateSetting('totalCycles', e.target.value, 1, 10)}
            />
          </label>
        </div>
      </div>

      <div className="panel">
        <div className="music-title">
          <span>🎵 Nhạc trong thư mục src/music</span>
        </div>

        {tracks.length === 0 ? (
          <div className="now-playing">
            Chưa thấy file mp3 nào. Hãy thêm file vào thư mục <code>src/music</code> rồi chạy lại <code>npm run dev</code>.
          </div>
        ) : (
          <>
            <div className="now-playing">{currentTrack?.name}</div>
            <div className="music-controls">
              <button className="btn icon" onClick={prevTrack}>⏮</button>
              <button className="btn icon" onClick={togglePlayPause}>{isPlaying ? '⏸' : '▶'}</button>
              <button className="btn icon" onClick={nextTrack}>⏭</button>
              <input
                type="range" min="0" max="100" value={Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
              />
            </div>
            <div className={`bars ${isPlaying ? 'animate' : ''}`}>
              <span /><span /><span /><span /><span />
            </div>
            <ul className="playlist">
              {tracks.map((t, i) => (
                <li
                  key={t.url}
                  className={i === trackIndex ? 'active' : ''}
                  onClick={() => setTrackIndex(i)}
                >
                  {t.name}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <footer>Nhạc tự động phát khi bạn bấm Bắt đầu, và tạm dừng khi bạn tạm dừng đếm giờ.</footer>

      {tracks.length > 0 && (
        <audio
          ref={audioRef}
          src={currentTrack?.url}
          onEnded={nextTrack}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        />
      )}
      </div>
    </>
  );
}
