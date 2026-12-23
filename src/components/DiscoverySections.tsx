import { useMemo, useState } from 'react';
import { Clock, Eye, Flame, Play, Sparkles } from 'lucide-react';
import { formatRelativeDate, formatViewsCount, safeImageUrl } from '../lib/validators';
import type {
  Anime,
  AnimeStats,
  LatestEpisode,
  UserAccount,
  WatchHistoryEntry,
} from '../types/anistream';
import { AnimeCard } from './AnimeCard';

interface DiscoverySectionsProps {
  animes: Anime[];
  latestEpisodes: LatestEpisode[];
  animeStats: AnimeStats[];
  account: UserAccount | null;
  history: WatchHistoryEntry[];
  onOpenAnime: (anime: Anime, episodeNumber?: number | null) => void;
}

interface ResolvedLatestItem {
  id: string;
  anime: Anime;
  episodeNumber: number;
  episodeLabel: string;
  durationLabel: string;
  artworkUrl: string;
  timeLabel: string;
}

interface RankedAnimeItem {
  anime: Anime;
  views: number;
}

interface RecommendedAnimeItem {
  anime: Anime;
  reason: string;
}

function LatestEpisodeCard({
  item,
  onOpen,
}: {
  item: ResolvedLatestItem;
  onOpen: (anime: Anime, epNum: number) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeArtworkUrl = safeImageUrl(item.artworkUrl);

  return (
    <button
      type="button"
      onClick={() => onOpen(item.anime, item.episodeNumber)}
      className="group text-left w-full flex flex-col gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl transition-transform duration-200 hover:-translate-y-0.5"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-surface border border-white/[0.08] group-hover:border-accent/50 transition-colors">
        {!imgFailed && safeArtworkUrl ? (
          <img
            src={safeArtworkUrl}
            alt={`${item.anime.title} — Ep. ${item.episodeNumber}`}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-elevated via-surface to-canvas flex items-center justify-center">
            <Play className="w-7 h-7 text-slate-600" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white tabular-nums">
          <span className="px-2 py-0.5 rounded-md bg-accent/90 text-white">
            Ep. {item.episodeNumber}
          </span>
          {item.durationLabel && (
            <span className="text-slate-200 drop-shadow">{item.durationLabel}</span>
          )}
        </div>

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="w-11 h-11 rounded-full bg-accent/95 text-white flex items-center justify-center shadow-lg">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </div>
      </div>

      <div className="space-y-0.5 px-0.5 min-w-0">
        <h3 className="text-sm font-semibold text-slate-100 truncate group-hover:text-white transition-colors">
          {item.anime.title}
        </h3>
        <p className="text-xs text-slate-400 truncate">{item.episodeLabel}</p>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate tabular-nums">
          <span>{item.anime.type}</span>
          <span aria-hidden="true">·</span>
          <span>{item.timeLabel}</span>
        </div>
      </div>
    </button>
  );
}

function MostWatchedCard({
  item,
  rank,
  onOpen,
}: {
  item: RankedAnimeItem;
  rank: number;
  onOpen: (anime: Anime) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const rankAccent =
    rank === 1
      ? 'text-amber-300'
      : rank === 2
      ? 'text-slate-200'
      : rank === 3
      ? 'text-orange-300'
      : 'text-slate-500';

  return (
    <button
      type="button"
      onClick={() => onOpen(item.anime)}
      className="group flex items-center gap-3.5 p-3 rounded-xl bg-surface border border-white/[0.08] hover:border-accent/50 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span
        className={`font-display text-2xl font-extrabold w-7 text-center shrink-0 tabular-nums leading-none ${rankAccent}`}
      >
        {rank}
      </span>

      <div className="relative w-14 h-20 rounded-lg overflow-hidden shrink-0 bg-elevated border border-white/[0.06]">
        {!imgFailed && safeImageUrl(item.anime.coverUrl) ? (
          <img
            src={safeImageUrl(item.anime.coverUrl)}
            alt={item.anime.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Play className="w-4 h-4 text-slate-600" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-sm font-semibold text-slate-100 truncate group-hover:text-white transition-colors">
          {item.anime.title}
        </h3>
        <p className="text-xs text-slate-400 truncate tabular-nums">
          {item.anime.genre} · {item.anime.type} · {item.anime.episodesCount} ep.
        </p>
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#14b8a6] tabular-nums">
          <Eye className="w-3.5 h-3.5 shrink-0" />
          {formatViewsCount(item.views)}
        </p>
      </div>
    </button>
  );
}

export function DiscoverySections({
  animes,
  latestEpisodes,
  animeStats,
  account,
  history,
  onOpenAnime,
}: DiscoverySectionsProps) {
  const animeById = useMemo(() => {
    const map = new Map<string, Anime>();
    for (const a of animes) map.set(a.id, a);
    return map;
  }, [animes]);

  const viewsByAnimeId = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of animeStats) map.set(s.animeId, s.views);
    return map;
  }, [animeStats]);

  // 1. Últimos episódios (strictly real /latestEpisodes; falls back to real catalog animes with episodesCount > 0 if feed not populated yet)
  const resolvedLatest = useMemo<ResolvedLatestItem[]>(() => {
    const items: ResolvedLatestItem[] = [];
    for (const ep of latestEpisodes) {
      const anime = animeById.get(ep.animeId);
      if (!anime) continue;
      items.push({
        id: ep.id,
        anime,
        episodeNumber: ep.number,
        episodeLabel: ep.title,
        durationLabel: ep.durationLabel || '24 min',
        artworkUrl: ep.animeBannerUrl || anime.bannerUrl || ep.animeCoverUrl || anime.coverUrl,
        timeLabel: formatRelativeDate(ep.updatedAt),
      });
      if (items.length >= 8) break;
    }

    if (items.length === 0) {
      const withEps = animes
        .filter((a) => a.episodesCount > 0)
        .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))
        .slice(0, 8);
      for (const anime of withEps) {
        items.push({
          id: `catalog-${anime.id}`,
          anime,
          episodeNumber: anime.episodesCount,
          episodeLabel:
            anime.episodesCount === 1
              ? '1 episódio disponível'
              : `${anime.episodesCount} episódios disponíveis`,
          durationLabel: anime.status,
          artworkUrl: anime.bannerUrl || anime.coverUrl,
          timeLabel: formatRelativeDate(anime.updatedAt),
        });
      }
    }

    return items;
  }, [latestEpisodes, animeById, animes]);

  // 2. Mais assistidos (strictly ranked by real /animeStats views desc)
  const { mostWatched, hasRealViews } = useMemo<{
    mostWatched: RankedAnimeItem[];
    hasRealViews: boolean;
  }>(() => {
    const tracked: RankedAnimeItem[] = [];
    for (const stat of animeStats) {
      const anime = animeById.get(stat.animeId);
      if (!anime || stat.views <= 0) continue;
      tracked.push({ anime, views: stat.views });
    }
    tracked.sort((a, b) => b.views - a.views);

    if (tracked.length > 0) {
      return { mostWatched: tracked.slice(0, 6), hasRealViews: true };
    }

    // Honest zero-view fallback from real catalog so section is still interactive
    const fallback = [...animes]
      .sort((a, b) => Number(b.featured) - Number(a.featured) || (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))
      .slice(0, 3)
      .map((anime) => ({ anime, views: 0 }));
    return { mostWatched: fallback, hasRealViews: false };
  }, [animeStats, animeById, animes]);

  // 3. Recomendações de animes (personalized from user's real favorites, watch history, watch later + stats)
  const { recommendations, recommendationSubtitle } = useMemo<{
    recommendations: RecommendedAnimeItem[];
    recommendationSubtitle: string;
  }>(() => {
    const genreScores = new Map<string, number>();
    const typeScores = new Map<string, number>();
    const seenIds = new Set<string>();
    const favIds = new Set(account?.favorites || []);
    const laterIds = new Set(account?.watchLater || []);
    const histIds = new Set(history.map((h) => h.animeId));

    const addWeight = (animeId: string, weight: number) => {
      const a = animeById.get(animeId);
      if (!a) return;
      genreScores.set(a.genre, (genreScores.get(a.genre) || 0) + weight);
      typeScores.set(a.type, (typeScores.get(a.type) || 0) + weight);
    };

    for (const id of favIds) {
      addWeight(id, 3);
      seenIds.add(id);
    }
    for (const id of histIds) {
      addWeight(id, 2);
      seenIds.add(id);
    }
    for (const id of laterIds) {
      addWeight(id, 1);
    }

    let topGenre = '';
    let topGenreScore = 0;
    for (const [g, score] of genreScores.entries()) {
      if (score > topGenreScore) {
        topGenre = g;
        topGenreScore = score;
      }
    }

    const hasPersonalization = topGenreScore > 0;
    const maxViews = Math.max(1, ...Array.from(viewsByAnimeId.values()));

    const scored = animes.map((anime) => {
      const genreBonus = hasPersonalization ? (genreScores.get(anime.genre) || 0) * 10 : 0;
      const typeBonus = hasPersonalization ? (typeScores.get(anime.type) || 0) * 3 : 0;
      const unseenBonus = seenIds.has(anime.id) ? -12 : 6;
      const featuredBonus = anime.featured ? 8 : 0;
      const viewsBonus = ((viewsByAnimeId.get(anime.id) || 0) / maxViews) * 10;
      const recencyBonus = Math.min(4, (anime.updatedAt?.toMillis?.() ?? 0) / 1e13);
      const score = genreBonus + typeBonus + unseenBonus + featuredBonus + viewsBonus + recencyBonus;

      let reason = 'Destaque do catálogo';
      if (hasPersonalization && genreScores.get(anime.genre)) {
        reason = `Porque você curte ${anime.genre}`;
      } else if ((viewsByAnimeId.get(anime.id) || 0) > 0) {
        reason = 'Em alta entre os membros';
      } else if (anime.featured) {
        reason = 'Destaque selecionado';
      } else if (anime.status === 'Em Exibição') {
        reason = 'Em exibição agora';
      }

      return { anime, score, reason };
    });

    scored.sort((a, b) => b.score - a.score);

    const picks = scored.slice(0, 5).map(({ anime, reason }) => ({ anime, reason }));
    const subtitle = hasPersonalization
      ? `Sugestões baseadas nos seus interesses em ${topGenre} e no que está em alta.`
      : 'Títulos selecionados para você descobrir no catálogo.';

    return { recommendations: picks, recommendationSubtitle: subtitle };
  }, [animes, animeById, account, history, viewsByAnimeId]);

  if (animes.length === 0) return null;

  return (
    <div className="space-y-12">
      {/* Últimos Episódios */}
      {resolvedLatest.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-accent-soft">
                <Clock className="w-3.5 h-3.5" />
                <span>Lançamentos recentes</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Últimos episódios
              </h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums shrink-0">
              {resolvedLatest.length} atualizado(s)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {resolvedLatest.map((item) => (
              <LatestEpisodeCard
                key={item.id}
                item={item}
                onOpen={(anime, epNum) => onOpenAnime(anime, epNum)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Mais Assistidos */}
      {mostWatched.length > 0 && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#14b8a6]">
                <Flame className="w-3.5 h-3.5" />
                <span>Ranking da comunidade</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Mais assistidos
              </h2>
            </div>
            {!hasRealViews && (
              <p className="text-xs text-slate-400">
                Assista com sua conta conectada para movimentar o ranking.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {mostWatched.map((item, idx) => (
              <MostWatchedCard
                key={item.anime.id}
                item={item}
                rank={idx + 1}
                onOpen={(anime) => onOpenAnime(anime, null)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recomendações */}
      {recommendations.length > 0 && (
        <section className="space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Para você</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Recomendações
            </h2>
            <p className="text-sm text-slate-400">{recommendationSubtitle}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
            {recommendations.map(({ anime, reason }) => (
              <div key={anime.id} className="space-y-1.5">
                <AnimeCard
                  anime={anime}
                  isFavorite={Boolean(account?.favorites.includes(anime.id))}
                  onOpen={(a) => onOpenAnime(a, null)}
                />
                <p className="text-[11px] text-accent-soft/90 truncate px-0.5">{reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
