import { useState } from 'react';
import { Heart, Play } from 'lucide-react';
import { safeImageUrl } from '../lib/validators';
import type { Anime } from '../types/anistream';

interface AnimeCardProps {
  anime: Anime;
  isFavorite?: boolean;
  onOpen: (anime: Anime) => void;
}

export function AnimeCard({ anime, isFavorite = false, onOpen }: AnimeCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeCoverUrl = safeImageUrl(anime.coverUrl);

  return (
    <button
      type="button"
      onClick={() => onOpen(anime)}
      className="group text-left w-full flex flex-col gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-surface border border-white/[0.08] group-hover:border-accent/50 transition-colors">
        {!imgFailed && safeCoverUrl ? (
          <img
            src={safeCoverUrl}
            alt={anime.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-elevated via-surface to-canvas flex flex-col items-center justify-center p-4 text-center">
            <Play className="w-7 h-7 text-slate-500 mb-2" />
            <span className="text-xs font-semibold text-slate-300 line-clamp-2">{anime.title}</span>
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-center pb-4">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-white text-xs font-semibold shadow-lg">
            <Play className="w-3.5 h-3.5 fill-current" />
            Assistir
          </span>
        </div>

        {isFavorite && (
          <span
            aria-label="Favoritado"
            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/65 backdrop-blur-sm flex items-center justify-center text-rose-400"
          >
            <Heart className="w-3.5 h-3.5 fill-current" />
          </span>
        )}
      </div>

      <div className="space-y-1 px-0.5 min-w-0">
        <h3 className="text-sm font-semibold text-slate-100 truncate group-hover:text-white transition-colors">
          {anime.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate tabular-nums">
          <span>{anime.genre}</span>
          <span aria-hidden="true">·</span>
          <span>{anime.type}</span>
          <span aria-hidden="true">·</span>
          <span>{anime.episodesCount} ep.</span>
        </div>
      </div>
    </button>
  );
}
