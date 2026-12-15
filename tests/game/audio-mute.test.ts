// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
// The speaker button is a master mute: it must silence the soundtrack, not only sound effects.
import { describe, expect, it, vi } from 'vitest';

class FakeAudio {
  src = '';
  volume = 1;
  muted = false;
  paused = true;
  preload = '';
  onended: (() => void) | null = null;
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
}

describe('master mute', () => {
  it('mutes and unmutes the music player, and playing a track unmutes', async () => {
    const made: FakeAudio[] = [];
    vi.stubGlobal(
      'Audio',
      class extends FakeAudio {
        constructor() {
          super();
          made.push(this);
        }
      },
    );
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, clearInterval() {}, setInterval: () => 0 });
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    const a = await import('../../src/game/audio');
    a.setMusic(true);
    expect(made).toHaveLength(1);
    const player = made[0]!;
    expect(player.muted).toBe(false);
    a.setMuted(true);
    expect(a.isMuted()).toBe(true);
    expect(player.muted).toBe(true);
    expect(store.get('plt.muted')).toBe('1');
    a.nextTrack();
    expect(player.muted).toBe(true); // a new track stays muted
    a.setMuted(false);
    expect(player.muted).toBe(false);
    a.setMuted(true);
    a.playTrackAt(3);
    expect(a.isMuted()).toBe(false);
    expect(player.muted).toBe(false);
    vi.unstubAllGlobals();
  });
});
