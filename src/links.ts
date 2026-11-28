// Decide what a pasted or tab URL should download. This is the single place the extension
// limits itself to YouTube (spec §9 "B" lifts it later).
import { classifyLink, extractPlaylistId, extractVideoId } from '@web/islands/link-utils';

export type Target =
  | { kind: 'invalid'; reason: 'not_youtube' | 'mix_only' }
  | { kind: 'video'; videoUrl: string; key: string }
  | { kind: 'playlist'; playlistUrl: string; key: string }
  | { kind: 'both'; videoUrl: string; playlistUrl: string; key: string };

const videoUrlOf = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const playlistUrlOf = (id: string) => `https://www.youtube.com/playlist?list=${id}`;
// YouTube "Mix" lists are auto-generated and endless; only the video is offered.
// RDCLAK lists share the prefix but are YouTube Music's finite, curated playlists.
const isMix = (listId: string) => listId.startsWith('RD') && !listId.startsWith('RDCLAK');

export function chooseTarget(raw: string): Target {
  if (classifyLink(raw).kind === 'invalid') return { kind: 'invalid', reason: 'not_youtube' };
  const url = new URL(raw.trim());
  const videoId = extractVideoId(url);
  // The web's extractPlaylistId ignores youtu.be; share links often carry ?list= there too.
  const listSource = url.hostname === 'youtu.be' ? new URL(`https://www.youtube.com/${url.search}`) : url;
  const rawListId = extractPlaylistId(listSource);
  const listId = rawListId && !isMix(rawListId) ? rawListId : null;
  const key = `v:${videoId ?? ''}|l:${listId ?? ''}`;

  if (videoId && listId) {
    return { kind: 'both', videoUrl: videoUrlOf(videoId), playlistUrl: playlistUrlOf(listId), key };
  }
  if (videoId) return { kind: 'video', videoUrl: videoUrlOf(videoId), key };
  if (listId) return { kind: 'playlist', playlistUrl: playlistUrlOf(listId), key };
  return { kind: 'invalid', reason: rawListId ? 'mix_only' : 'not_youtube' };
}
