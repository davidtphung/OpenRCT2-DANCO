// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The soundtrack player on the landing page: album art, now playing, a scrubber, and a round
// control dial (drag around the ring to move through the track; previous, next and play in the
// middle), plus the full track list. An original design for this game, built to platform standards:
// 44-point touch targets, keyboard and screen-reader support, and no motion when it is turned off.

import { useEffect, useRef, useState } from 'preact/hooks';
import { musicState, musicVolume, nextTrack, pauseMusic, playTrackAt, prevTrack, resumeMusic, seekMusic, setMusicVolume, TRACKS, trackLength, currentTrackIndex } from '../game/audio';

function useMusic() {
  const [st, setSt] = useState(() => ({ ...musicState(), idx: currentTrackIndex() }));
  useEffect(() => {
    const tick = () => setSt({ ...musicState(), idx: currentTrackIndex() });
    const t = setInterval(tick, 250);
    window.addEventListener('plt-track', tick);
    return () => {
      clearInterval(t);
      window.removeEventListener('plt-track', tick);
    };
  }, []);
  return st;
}

const Icon = {
  play: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
    </svg>
  ),
  pause: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4.2" height="14" rx="1.2" />
      <rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />
    </svg>
  ),
  prev: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="6" width="2.4" height="12" rx="1" />
      <path d="M19 6.8v10.4a.8.8 0 0 1-1.22.68L11 13.2v4a.8.8 0 0 1-1.22.68l-.2-.12L3.9 12.68a.8.8 0 0 1 0-1.36l5.68-3.08.2-.12A.8.8 0 0 1 11 8.8v4L17.78 6.1A.8.8 0 0 1 19 6.8z" transform="translate(1 0)" />
    </svg>
  ),
  next: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="17.6" y="6" width="2.4" height="12" rx="1" />
      <path d="M5 6.8v10.4a.8.8 0 0 0 1.22.68L13 13.2v4a.8.8 0 0 0 1.22.68l.2-.12 5.68-3.08a.8.8 0 0 0 0-1.36l-5.68-3.08-.2-.12A.8.8 0 0 0 13 8.8v4L6.22 6.1A.8.8 0 0 0 5 6.8z" transform="translate(-1 0)" />
    </svg>
  ),
  low: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z" />
    </svg>
  ),
  high: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9.5h3.2L10.5 6v12l-4.3-3.5H3z" />
      <path d="M14 9a4 4 0 0 1 0 6M16.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </svg>
  ),
};

/** Round control: drag around the ring to scrub; previous, next and play/pause in the middle. */
function Dial(props: { time: number; duration: number; playing: boolean }) {
  const ring = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const frac = drag ?? (props.duration > 0 ? Math.min(1, props.time / props.duration) : 0);
  const fracAt = (e: PointerEvent): number => {
    const r = ring.current!.getBoundingClientRect();
    const a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)));
    return ((a / (2 * Math.PI) + 1) % 1);
  };
  const onRing = (e: PointerEvent) => {
    const r = ring.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    // Only the ring scrubs; the middle belongs to the buttons.
    return Math.hypot(dx, dy) > r.width * 0.33;
  };
  return (
    <div
      class={`dial ${drag !== null ? 'dragging' : ''}`}
      ref={ring}
      style={{ '--p': `${frac * 360}deg` }}
      role="slider"
      tabIndex={0}
      aria-label="Position in track"
      aria-valuemin={0}
      aria-valuemax={Math.round(props.duration)}
      aria-valuenow={Math.round(frac * props.duration)}
      aria-valuetext={`${trackLength(frac * props.duration)} of ${trackLength(props.duration)}`}
      onPointerDown={(e) => {
        // Buttons on the dial handle their own clicks; only bare ring scrubs.
        if ((e.target as HTMLElement).closest('button') || !onRing(e)) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDrag(fracAt(e));
      }}
      onPointerMove={(e) => drag !== null && setDrag(fracAt(e))}
      onPointerUp={() => {
        if (drag !== null) seekMusic(drag * props.duration);
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') seekMusic(props.time + 10);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') seekMusic(props.time - 10);
        else if (e.key === ' ' || e.key === 'Enter') (props.playing ? pauseMusic : resumeMusic)();
        else return;
        e.preventDefault();
      }}
      data-testid="dial"
    >
      <span class="dial-mark" aria-hidden="true">
        NLT143
      </span>
      <button class="dial-btn prev" type="button" aria-label="Previous track" onClick={prevTrack} data-testid="player-prev">
        {Icon.prev}
      </button>
      <button class="dial-btn next" type="button" aria-label="Next track" onClick={nextTrack} data-testid="player-next">
        {Icon.next}
      </button>
      <span class="dial-time num" aria-hidden="true">
        {trackLength(frac * props.duration)}
      </span>
      <button class={`dial-center ${props.playing ? 'on' : ''}`} type="button" aria-label={props.playing ? 'Pause' : 'Play'} onClick={() => (props.playing ? pauseMusic() : resumeMusic())} data-testid="player-play">
        {props.playing ? Icon.pause : Icon.play}
      </button>
    </div>
  );
}

export function LandingPlayer() {
  const st = useMusic();
  const playing = st.on && !st.paused && !st.muted;
  const t = TRACKS[st.idx] ?? TRACKS[0]!;
  const dur = st.duration || t.len;
  const [vol, setVol] = useState(musicVolume());
  return (
    <section class="ost" aria-label="Original soundtrack">
      <div class="player" data-testid="landing-player">
        <div class={`player-art ${playing ? 'playing' : ''}`}>
          <img src="./art/ost-cover.jpg" alt="Powered Land Tycoon original game soundtrack cover" loading="lazy" />
        </div>
        <div class="player-now" aria-live="polite">
          <div class="eyebrow">{playing ? 'Now playing' : 'Ready to play'}</div>
          <div class="player-title" data-testid="player-title">
            {t.title}
          </div>
          <div class="player-sub">
            Track {st.idx + 1} of {TRACKS.length} · David T Phung
          </div>
        </div>
        <div class="player-scrub">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(dur))}
            step={1}
            value={Math.round(Math.min(st.time, dur))}
            onInput={(e) => seekMusic(Number((e.target as HTMLInputElement).value))}
            aria-label="Position in track"
            style={{ '--fill': `${dur > 0 ? (Math.min(st.time, dur) / dur) * 100 : 0}%` }}
          />
          <div class="row player-times num">
            <span>{trackLength(Math.min(st.time, dur))}</span>
            <span>-{trackLength(Math.max(0, dur - st.time))}</span>
          </div>
        </div>
        <Dial time={st.time} duration={dur} playing={playing} />
        <div class="row player-vol">
          <span class="vi">{Icon.low}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={vol}
            onInput={(e) => {
              const v = Number((e.target as HTMLInputElement).value);
              setVol(v);
              setMusicVolume(v);
            }}
            aria-label="Music volume"
            style={{ '--fill': `${vol * 100}%` }}
          />
          <span class="vi">{Icon.high}</span>
        </div>
      </div>
      <div class="ost-list">
        <div class="ost-credit">
          Music by <b>David T Phung</b> · powered by <b class="nlt143">NLT143 RESEARCH</b>
        </div>
        <div class="eyebrow">Original game soundtrack</div>
        <h2>{TRACKS.length} original tracks</h2>
        <p class="dim">Analog-synth electronica, grand ambient, urban grooves, world fusion and one soulful city-jazz classic, studio-mastered for the game.</p>
        <ol>
          {TRACKS.map((tr, i) => {
            const cur = i === st.idx && st.on;
            return (
              <li key={tr.file}>
                <button class={`track ${cur ? 'cur' : ''}`} type="button" onClick={() => (cur && playing ? pauseMusic() : cur ? resumeMusic() : playTrackAt(i))} aria-label={`${cur && playing ? 'Pause' : 'Play'} ${tr.title}`} aria-current={cur ? 'true' : undefined}>
                  <span class="ix">{cur && playing ? <span class="eq" aria-hidden="true"><i /><i /><i /></span> : i + 1}</span> <span class="grow">{tr.title}</span> <span class="len num">{trackLength(tr.len)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
