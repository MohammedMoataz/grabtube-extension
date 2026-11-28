import { describe, expect, it } from 'vitest';
import { chooseTarget } from '../src/links';

const V = 'https://www.youtube.com/watch?v=abc12345';
const L = 'https://www.youtube.com/playlist?list=PLxxxxxxxxxx';

describe('chooseTarget', () => {
  it('plain watch URL is a video', () => {
    expect(chooseTarget('https://www.youtube.com/watch?v=abc12345')).toEqual({ kind: 'video', videoUrl: V, key: 'v:abc12345|l:' });
  });

  it('youtu.be with list is both', () => {
    expect(chooseTarget('https://youtu.be/abc12345?list=PLxxxxxxxxxx')).toEqual({
      kind: 'both', videoUrl: V, playlistUrl: L, key: 'v:abc12345|l:PLxxxxxxxxxx',
    });
  });

  it('watch with list, index and t is both, and the video URL drops index/t', () => {
    expect(chooseTarget('https://www.youtube.com/watch?v=abc12345&list=PLxxxxxxxxxx&index=3&t=42s')).toEqual({
      kind: 'both', videoUrl: V, playlistUrl: L, key: 'v:abc12345|l:PLxxxxxxxxxx',
    });
  });

  it('playlist page is a playlist', () => {
    expect(chooseTarget(L)).toEqual({ kind: 'playlist', playlistUrl: L, key: 'v:|l:PLxxxxxxxxxx' });
  });

  it('video inside a Mix list is offered as the video only', () => {
    expect(chooseTarget('https://www.youtube.com/watch?v=abc12345&list=RDabc12345xyz')).toEqual({
      kind: 'video', videoUrl: V, key: 'v:abc12345|l:',
    });
  });

  it('Mix list without a video is rejected as mix_only', () => {
    expect(chooseTarget('https://www.youtube.com/playlist?list=RDabc12345xyz')).toEqual({ kind: 'invalid', reason: 'mix_only' });
  });

  it('shorts URL is a video', () => {
    expect(chooseTarget('https://www.youtube.com/shorts/abc12345')).toEqual({ kind: 'video', videoUrl: V, key: 'v:abc12345|l:' });
  });

  it('music.youtube.com watch URL is a video', () => {
    expect(chooseTarget('https://music.youtube.com/watch?v=abc12345')).toEqual({ kind: 'video', videoUrl: V, key: 'v:abc12345|l:' });
  });

  it('non-YouTube URL is rejected as not_youtube', () => {
    expect(chooseTarget('https://vimeo.com/123')).toEqual({ kind: 'invalid', reason: 'not_youtube' });
  });

  it('empty input is rejected as not_youtube', () => {
    expect(chooseTarget('')).toEqual({ kind: 'invalid', reason: 'not_youtube' });
  });

  it('browser-internal URL is rejected as not_youtube', () => {
    expect(chooseTarget('chrome://extensions')).toEqual({ kind: 'invalid', reason: 'not_youtube' });
  });

  it('offers a YouTube Music album list (RDCLAK) as a playlist', () => {
    expect(chooseTarget('https://music.youtube.com/playlist?list=RDCLAK5uy_abc123def456')).toEqual({
      kind: 'playlist',
      playlistUrl: 'https://www.youtube.com/playlist?list=RDCLAK5uy_abc123def456',
      key: 'v:|l:RDCLAK5uy_abc123def456',
    });
  });
});
