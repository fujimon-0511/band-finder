"use client";
// 代表曲の一覧と30秒試聴プレーヤーです。
// 1曲再生すると、ほかの曲は自動で止まります。

import { useRef, useState } from "react";
import type { Song } from "@/lib/music";
import { youtubeSongLink } from "@/lib/links";

export function SongList({ band, songs }: { band: string; songs: Song[] }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);

  const toggle = (i: number) => {
    const song = songs[i];
    if (!song.preview) return;
    if (playing === i) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    audio.current?.pause();
    const a = new Audio(song.preview);
    a.volume = 0.7;
    a.ontimeupdate = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
    a.onended = () => setPlaying(null);
    a.onerror = () => setPlaying(null);
    audio.current = a;
    setProgress(0);
    a.play().then(
      () => setPlaying(i),
      () => setPlaying(null),
    );
  };

  return (
    <ol className="songs">
      {songs.map((s, i) => (
        <li key={`${s.title}-${i}`} className={`song ${playing === i ? "is-playing" : ""}`}>
          <span className="song-no">{i + 1}</span>
          <div className="song-art">
            {s.artwork && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.artwork} alt="" loading="lazy" />
            )}
          </div>
          <div className="song-info">
            <strong className="song-title">{s.title}</strong>
            {s.album && <span className="song-album">{s.album}</span>}
            {playing === i && (
              <span className="song-progress" aria-hidden>
                <span style={{ width: `${progress * 100}%` }} />
              </span>
            )}
          </div>
          <div className="song-actions">
            {s.preview ? (
              <button type="button" className="btn btn-play" onClick={() => toggle(i)} aria-pressed={playing === i}>
                {playing === i ? "■ 停止" : "▶ 30秒試聴"}
              </button>
            ) : (
              <span className="help">試聴なし</span>
            )}
            <a className="btn btn-yt" href={youtubeSongLink(band, s.title)} target="_blank" rel="noopener noreferrer">
              YouTubeで聴く ↗
            </a>
            {s.pageUrl && (
              <a className="link-small" href={s.pageUrl} target="_blank" rel="noopener noreferrer">
                {s.pageLabel} ↗
              </a>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
