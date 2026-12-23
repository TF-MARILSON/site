import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { GENRES } from '../data/shopItems';
import type { Anime, Friendship } from '../types/anistream';
import { AnimeCard } from './AnimeCard';
import { UserSearchPanel } from './UserSearchPanel';

interface ExploreViewProps {
  animes: Anime[];
  favorites: string[];
  initialMode?: 'animes' | 'perfis';
  onModeChange?: (mode: 'animes' | 'perfis') => void;
  onOpenAnime: (anime: Anime) => void;
  currentUid?: string;
  friendships?: Friendship[];
  onSignIn?: () => void;
  onSendRequest?: (recipientUid: string) => Promise<void>;
  onAcceptRequest?: (friendshipId: string) => Promise<void>;
  onRemoveFriendship?: (friendshipId: string) => Promise<void>;
  onOpenChat?: (friendshipId: string) => void;
  onEditOwnProfile?: () => void;
}

export function ExploreView({
  animes,
  favorites,
  initialMode = 'animes',
  onModeChange,
  onOpenAnime,
  currentUid,
  friendships,
  onSignIn,
  onSendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onOpenChat,
  onEditOwnProfile,
}: ExploreViewProps) {
  const [mode, setMode] = useState<'animes' | 'perfis'>(initialMode);
  const [queryText, setQueryText] = useState('');
  const [genre, setGenre] = useState('Todos');
  const [year, setYear] = useState('Todos');
  const [audioType, setAudioType] = useState('Todos');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const selectMode = (next: 'animes' | 'perfis') => {
    setMode(next);
    onModeChange?.(next);
  };

  const years = useMemo(() => {
    const unique = Array.from(new Set(animes.map((a) => a.year)));
    return unique.sort((a, b) => b - a);
  }, [animes]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return animes.filter((a) => {
      if (q && !a.title.toLowerCase().includes(q) && !a.genre.toLowerCase().includes(q)) return false;
      if (genre !== 'Todos' && a.genre !== genre) return false;
      if (year !== 'Todos' && String(a.year) !== year) return false;
      if (audioType === 'LOCAL' && !a.hasLocalEpisodes) return false;
      if (audioType === 'Dublado' && a.type !== 'Dublado' && a.type !== 'Dub/Leg') return false;
      if (audioType === 'Legendado' && a.type !== 'Legendado' && a.type !== 'Dub/Leg') return false;
      if (audioType === 'Dub/Leg' && a.type !== 'Dub/Leg') return false;
      return true;
    });
  }, [animes, queryText, genre, year, audioType]);

  const hasFilters = queryText !== '' || genre !== 'Todos' || year !== 'Todos' || audioType !== 'Todos';

  const clearFilters = () => {
    setQueryText('');
    setGenre('Todos');
    setYear('Todos');
    setAudioType('Todos');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            {mode === 'animes' ? 'Explorar Catálogo' : 'Buscar Perfis'}
          </h1>
          <p className="text-sm text-slate-400">
            {mode === 'animes'
              ? 'Pesquise por título, gênero, ano de lançamento ou tipo de áudio.'
              : 'Encontre outros membros pelo nome ou ID público (ex: USR-XXXX-2026).'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-white/[0.08] w-fit shrink-0">
          <button
            type="button"
            aria-pressed={mode === 'animes'}
            onClick={() => selectMode('animes')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'animes' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Animes
          </button>
          <button
            type="button"
            aria-pressed={mode === 'perfis'}
            onClick={() => selectMode('perfis')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'perfis' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Perfis
          </button>
        </div>
      </div>

      {mode === 'perfis' ? (
        <UserSearchPanel
          currentUid={currentUid}
          friendships={friendships}
          onSignIn={onSignIn}
          onSendRequest={onSendRequest}
          onAcceptRequest={onAcceptRequest}
          onRemoveFriendship={onRemoveFriendship}
          onOpenChat={onOpenChat}
          onEditOwnProfile={onEditOwnProfile}
        />
      ) : (
        <>
          {/* Filters toolbar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Buscar anime..."
                aria-label="Buscar anime"
                className="w-full rounded-xl bg-surface border border-white/[0.08] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-accent"
              />
            </div>

            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label="Filtrar por gênero"
              className="rounded-xl bg-surface border border-white/[0.08] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-accent"
            >
              <option value="Todos">Todos os gêneros</option>
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              aria-label="Filtrar por ano"
              className="rounded-xl bg-surface border border-white/[0.08] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-accent"
            >
              <option value="Todos">Todos os anos</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={audioType}
              onChange={(e) => setAudioType(e.target.value)}
              aria-label="Filtrar por áudio"
              className="rounded-xl bg-surface border border-white/[0.08] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-accent"
            >
              <option value="Todos">Dublado e Legendado</option>
              <option value="Dublado">Dublado</option>
              <option value="Legendado">Legendado</option>
              <option value="Dub/Leg">Dub/Leg</option>
              <option value="LOCAL">Uploads locais</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>{filtered.length} resultado(s)</span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-surface/60 py-16 text-center space-y-3">
              <p className="text-base font-semibold text-white">Nenhum anime encontrado</p>
              <p className="text-xs text-slate-400">
                Ajuste os termos de busca ou remova os filtros ativos.
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold"
                >
                  Mostrar tudo
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6">
              {filtered.map((anime) => (
                <AnimeCard
                  key={anime.id}
                  anime={anime}
                  isFavorite={favorites.includes(anime.id)}
                  onOpen={onOpenAnime}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
