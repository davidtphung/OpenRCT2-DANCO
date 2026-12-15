// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// Rec button + "Make timelapse video" dialog. See timelapse.ts for capture and beat-synced rendering.

import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { RefObject } from 'preact';
import { TRACKS, currentTrackIndex, isMusicOn, isMuted, trackLength } from '../game/audio';
import { track as trackEvent } from '../platform/telemetry';
import { CLIP_LENGTHS, TimelapseRecorder, planCuts, renderTimelapse, shareOrDownload, videoType, type FrameStats } from './timelapse';

const recorder = new TimelapseRecorder();

const fmtLen = (s: number) => (s < 60 ? `${s} seconds` : s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} minutes` : `${s / 60} minute${s === 60 ? '' : 's'}`);

export function TimelapseControls(props: { canvas: RefObject<HTMLCanvasElement | null>; tick: number; date: string; caption: string; title: string; stats?: FrameStats }) {
  const [, force] = useState(0);
  const [dialog, setDialog] = useState(false);
  useEffect(() => {
    recorder.onChange = () => force((n) => n + 1);
    return () => {
      recorder.onChange = null;
    };
  }, []);
  useEffect(() => {
    recorder.onTick(props.canvas.current, props.tick, props.date, props.caption, props.stats);
  });
  // Keep recording while paused: a frame a second of whatever is on screen.
  useEffect(() => {
    if (!recorder.recording) return;
    const id = window.setInterval(() => recorder.onTick(props.canvas.current, props.tick, props.date, props.caption, props.stats), 1000);
    return () => window.clearInterval(id);
  }, [recorder.recording, props.tick]);

  const toggle = () => {
    if (recorder.recording) {
      recorder.stop();
      setDialog(true);
    } else if (props.canvas.current) {
      recorder.start(props.canvas.current);
    }
    force((n) => n + 1);
  };

  return (
    <>
      <button
        class={`btn small ${recorder.recording ? 'rec-on' : ''}`}
        onClick={toggle}
        aria-pressed={recorder.recording}
        aria-label={recorder.recording ? 'Stop recording the timelapse' : 'Record a timelapse video'}
        title={recorder.recording ? `Recording: ${recorder.frames.length} frames. Click to stop and make the video` : 'Record a timelapse video of your city'}
        data-testid="rec"
      >
        {recorder.recording ? `■ ${recorder.frames.length}` : '● Rec'}
      </button>
      {!recorder.recording && recorder.frames.length > 0 && !dialog && (
        <button class="btn small" onClick={() => setDialog(true)} title="Make a video from your last recording" data-testid="rec-open">
          🎬
        </button>
      )}
      {dialog && createPortal(<TimelapseDialog title={props.title} onClose={() => setDialog(false)} />, document.body)}
    </>
  );
}

function TimelapseDialog(props: { title: string; onClose: () => void }) {
  const frames = recorder.frames;
  const [seconds, setSeconds] = useState<number>(60);
  const [track, setTrack] = useState<number>(isMusicOn() ? currentTrackIndex() : 0);
  const [phase, setPhase] = useState<'pick' | 'render' | 'done' | 'error'>('pick');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; ext: string } | null>(null);
  const [error, setError] = useState('');
  const preview = useRef<HTMLCanvasElement>(null);
  const abort = useRef<AbortController | null>(null);
  const supported = videoType();
  const song = TRACKS[track]!;
  const plan = planCuts(frames.length, seconds, song.bpm, song.beat);
  const span = frames.length ? `${frames[0]!.date} to ${frames[frames.length - 1]!.date}` : '';

  const make = async () => {
    trackEvent('timelapse', { seconds, frames: frames.length });
    setPhase('render');
    setProgress(0);
    abort.current = new AbortController();
    try {
      const r = await renderTimelapse({
        frames,
        seconds,
        track,
        title: props.title,
        subtitle: span,
        portrait: recorder.portrait,
        monitor: !isMuted(),
        preview: () => preview.current,
        onProgress: setProgress,
        signal: abort.current.signal,
      });
      setResult(r);
      setPhase('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not make the video.');
      setPhase('error');
    }
  };

  return (
    <div class="modal-back portal" role="dialog" aria-modal="true" aria-label="Make a timelapse video" data-testid="timelapse">
      <div class="card timelapse">
        <h3>Timelapse video</h3>
        <p class="muted" style={{ margin: '4px 0 10px' }}>
          {frames.length} frames captured, {span}. Cuts land on the song's beats, whatever speed you played at.
        </p>
        {phase === 'pick' && (
          <>
            {!supported && <p class="neg">This browser cannot record video. Try Chrome, Edge, Firefox or Safari.</p>}
            <label class="field">
              <span>Length</span>
              <select value={seconds} onChange={(e) => setSeconds(Number((e.target as HTMLSelectElement).value))} data-testid="tl-length">
                {CLIP_LENGTHS.map((l) => (
                  <option key={l} value={l}>
                    {fmtLen(l)}
                  </option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>Song</span>
              <select value={track} onChange={(e) => setTrack(Number((e.target as HTMLSelectElement).value))} data-testid="tl-song">
                {TRACKS.map((t, i) => (
                  <option key={t.file} value={i}>
                    {t.title} ({trackLength(t.len)}, {Math.round(t.bpm)} BPM)
                  </option>
                ))}
              </select>
            </label>
            <p class="dim" style={{ fontSize: '0.85em' }}>
              A new frame every {plan.beatsPerCut === 0.5 ? 'half beat' : plan.beatsPerCut === 1 ? 'beat' : `${plan.beatsPerCut} beats`} ({plan.cut.toFixed(2)} s), {plan.cuts} cuts. Rendering takes as long as the clip; keep this tab open.
            </p>
            <div class="row" style={{ gap: '6px', justifyContent: 'flex-end' }}>
              <button class="btn" onClick={props.onClose}>
                Close
              </button>
              <button class="btn primary" disabled={!supported || frames.length < 2} onClick={() => void make()} data-testid="tl-make">
                Make video
              </button>
            </div>
          </>
        )}
        {(phase === 'render' || phase === 'done') && <canvas ref={preview} class="tl-preview" aria-label="Video preview" />}
        {phase === 'render' && (
          <>
            <div class="bar" style={{ margin: '8px 0' }}>
              <i style={{ width: `${Math.min(100, (progress / seconds) * 100)}%` }} />
            </div>
            <div class="row" style={{ justifyContent: 'space-between' }}>
              <span class="dim">
                Rendering {Math.floor(progress)} / {seconds} s
              </span>
              <button class="btn small" onClick={() => abort.current?.abort()}>
                Cancel
              </button>
            </div>
          </>
        )}
        {phase === 'done' && result && (
          <div class="row" style={{ gap: '6px', justifyContent: 'flex-end', marginTop: '8px' }}>
            <button class="btn" onClick={() => setPhase('pick')}>
              Make another
            </button>
            <button class="btn primary" onClick={() => void shareOrDownload(result.blob, `powered-land-timelapse-${seconds}s.${result.ext}`)} data-testid="tl-save">
              Save video ({(result.blob.size / 1e6).toFixed(1)} MB)
            </button>
            <button class="btn" onClick={props.onClose}>
              Done
            </button>
          </div>
        )}
        {phase === 'error' && (
          <>
            <p class="neg">{error}</p>
            <div class="row" style={{ justifyContent: 'flex-end', gap: '6px' }}>
              <button class="btn" onClick={() => setPhase('pick')}>
                Back
              </button>
              <button class="btn" onClick={props.onClose}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
