import { useState } from 'react';
import { Heart, Play } from 'lucide-react';
import { safeImageUrl } from '../lib/validators';
import type { Anime } from '../types/anistream';

interface HeroSectionProps {
  anime: Anime;
  isFavorite: boolean;
  onWatch: (anime: Anime) => void;
  onToggleFavorite: (animeId: string) => void;
}

export function HeroSection({ anime, isFavorite, onWatch, onToggleFavorite }: HeroSectionProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const backdrop = safeImageUrl(anime.bannerUrl || anime.coverUrl);

  return (
    <section className="relative w-full overflow-hidden border-b border-white/[0.08] bg-canvas">
      <div className="relative min-h-[420px] sm:min-h-[480px] lg:min-h-[520px] flex items-end">
        {/* Background artwork */}
        {!imgFailed && backdrop ? (
          <img
            src={backdrop}
            alt={anime.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1b1f33] via-[#0f1320] to-canvas" />
        )}

        {/* Measured contrast scrims */}
        <div className="absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-canvas via-transparent to-canvas/30" />

        {/* Content */}
        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-2xl space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300 tabular-nums">
              <span className="text-accent-soft font-semibold">Destaque</span>
              <span aria-hidden="true">·</span>
              <span>{anime.genre}</span>
              <span aria-hidden="true">·</span>
              <span>{anime.type}</span>
              <span aria-hidden="true">·</span>
              <span>{anime.year}</span>
              <span aria-hidden="true">·</span>
              <span>{anime.episodesCount} ep.</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.06] [text-wrap:balance]">
              {anime.title}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              {anime.synopsis}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onWatch(anime)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Play className="w-4 h-4 fill-current" />
                Assistir Agora
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(anime.id)}
                className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  isFavorite
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/20'
                    : 'bg-white/[0.06] border-white/[0.12] text-slate-100 hover:bg-white/[0.12]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current text-rose-400' : ''}`} />
                {isFavorite ? 'Favoritado' : 'Favoritar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
