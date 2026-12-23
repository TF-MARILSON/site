import { useEffect, useState } from 'react';
import { Download, MessageSquare, Plus, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { GENRES } from '../data/shopItems';
import {
  adminGrantPoints,
  adminToggleModerator,
  adminToggleUploader,
  deleteAnime,
  deleteComment,
  deleteFriendMessage,
  deleteReport,
  deleteTop100Request,
  fetchAllUsersAdmin,
  fetchEpisodes,
  fetchFriendshipAdmin,
  fetchModeratorsAdmin,
  fetchReportedMessagesAdmin,
  fetchReportsAdmin,
  fetchUploadersAdmin,
  saveAnimeWithEpisodes,
  updateReportStatus,
  updateTop100Status,
  type EpisodeDraft,
} from '../lib/firestoreService';
import { idbDeleteVideo, idbListVideos, idbSaveVideo } from '../lib/idb';
import { formatBytes, formatTimestampDate, isIdbUrl, isValidMediaUrl } from '../lib/validators';
import type {
  Anime,
  AnimeStatus,
  AnimeType,
  EpisodeAudio,
  FriendMessage,
  Friendship,
  Genre,
  LocalVideoRecord,
  ModerationReport,
  ModeratorRole,
  ReportStatus,
  Top100Request,
  Top100Status,
  UploaderRole,
  UserAccount,
} from '../types/anistream';
import { useToast } from './ToastProvider';

interface AdminPanelModalProps {
  account: UserAccount;
  isAdmin: boolean;
  isUploader?: boolean;
  isModerator?: boolean;
  animes: Anime[];
  top100: Top100Request[];
  onClose: () => void;
  onRefreshCatalog: () => Promise<void>;
  onRefreshTop100: () => Promise<void>;
  onAccountUpdated: (account: UserAccount) => void;
}

type AdminTab = 'catalog' | 'users' | 'top100' | 'reports' | 'storage';

export function AdminPanelModal({
  account,
  isAdmin,
  isUploader = false,
  isModerator = false,
  animes,
  top100,
  onClose,
  onRefreshCatalog,
  onRefreshTop100,
  onAccountUpdated,
}: AdminPanelModalProps) {
  const { notify } = useToast();
  const canManageCatalog = isAdmin || isUploader;
  const canModerate = isAdmin || isModerator;
  const [tab, setTab] = useState<AdminTab>(canManageCatalog ? 'catalog' : 'reports');

  // Catalog form state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<Genre>('Ação');
  const [type, setType] = useState<AnimeType>('Legendado');
  const [year, setYear] = useState(2026);
  const [status, setStatus] = useState<AnimeStatus>('Em Exibição');
  const [featured, setFeatured] = useState(false);
  const [coverUrl, setCoverUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [episodes, setEpisodes] = useState<EpisodeDraft[]>([
    { number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Legendado' },
  ]);
  const [dubEpisodes, setDubEpisodes] = useState<EpisodeDraft[]>([
    { number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Dublado' },
  ]);
  const [activeEpTrack, setActiveEpTrack] = useState<EpisodeAudio>('Legendado');
  const [savingAnime, setSavingAnime] = useState(false);

  // Admin data
  const [users, setUsers] = useState<UserAccount[]>([account]);
  const [uploaders, setUploaders] = useState<UploaderRole[]>([]);
  const [moderators, setModerators] = useState<ModeratorRole[]>([]);
  const [selectedUserId, setSelectedUserId] = useState(account.uid);
  const [grantAmount, setGrantAmount] = useState('500');
  const [adjustingPoints, setAdjustingPoints] = useState(false);
  const [usersLoadError, setUsersLoadError] = useState('');
  const [uploaderCodeInput, setUploaderCodeInput] = useState('');
  const [promoteRole, setPromoteRole] = useState<'uploader' | 'moderator'>('uploader');
  const [localVideos, setLocalVideos] = useState<LocalVideoRecord[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [openEvidenceReportId, setOpenEvidenceReportId] = useState<string | null>(null);
  const [evidenceMessages, setEvidenceMessages] = useState<FriendMessage[]>([]);
  const [evidenceFriendship, setEvidenceFriendship] = useState<Friendship | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState(false);
  const [evidenceError, setEvidenceError] = useState('');

  const loadReports = async () => {
    if (!canModerate) return;
    setLoadingReports(true);
    try {
      const list = await fetchReportsAdmin();
      setReports(list);
    } catch {
      notify('Não foi possível carregar as denúncias.', 'error');
    } finally {
      setLoadingReports(false);
    }
  };

  const loadAdminUsers = async () => {
    if (!isAdmin) return;
    setUsersLoadError('');
    try {
      const [uList, upList, modList] = await Promise.all([
        fetchAllUsersAdmin(),
        fetchUploadersAdmin(),
        fetchModeratorsAdmin(),
      ]);
      const merged = uList.some((u) => u.uid === account.uid) ? uList : [account, ...uList];
      setUsers(merged);
      setUploaders(upList);
      setModerators(modList);
      setSelectedUserId((prev) =>
        prev && merged.some((u) => u.uid === prev) ? prev : account.uid
      );
      const freshSelf = merged.find((u) => u.uid === account.uid);
      if (freshSelf && freshSelf.points !== account.points) {
        onAccountUpdated(freshSelf);
      }
    } catch {
      setUsers([account]);
      setSelectedUserId((prev) => prev || account.uid);
      setUsersLoadError('Não foi possível carregar a lista de usuários no momento.');
      notify('Não foi possível listar todos os usuários. Você ainda pode ajustar sua própria conta.', 'info');
    }
  };

  const loadLocalVideos = async () => {
    try {
      const list = await idbListVideos();
      setLocalVideos(list);
    } catch {
      setLocalVideos([]);
    }
  };

  useEffect(() => {
    if (tab === 'users' && isAdmin) void loadAdminUsers();
    if (tab === 'reports' && canModerate) {
      void loadReports();
      if (isAdmin && users.length <= 1) void loadAdminUsers();
    }
    if (tab === 'storage' && canManageCatalog) void loadLocalVideos();
  }, [tab, isAdmin, canModerate, canManageCatalog]);

  const resetForm = () => {
    setEditingId(undefined);
    setTitle('');
    setGenre('Ação');
    setType('Legendado');
    setYear(2026);
    setStatus('Em Exibição');
    setFeatured(false);
    setCoverUrl('');
    setBannerUrl('');
    setSynopsis('');
    setEpisodes([{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Legendado' }]);
    setDubEpisodes([{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Dublado' }]);
    setActiveEpTrack('Legendado');
  };

  const startEditAnime = async (anime: Anime) => {
    setEditingId(anime.id);
    setTitle(anime.title);
    setGenre(anime.genre);
    setType(anime.type);
    setYear(anime.year);
    setStatus(anime.status);
    setFeatured(anime.featured);
    setCoverUrl(anime.coverUrl);
    setBannerUrl(anime.bannerUrl);
    setSynopsis(anime.synopsis);
    setActiveEpTrack('Legendado');
    try {
      const eps = await fetchEpisodes(anime.id);
      if (anime.type === 'Dub/Leg') {
        const legEps = eps
          .filter((e) => e.audio !== 'Dublado')
          .map((e) => ({
            id: e.id,
            number: e.number,
            title: e.title,
            url: e.url,
            durationLabel: e.durationLabel,
            audio: 'Legendado' as EpisodeAudio,
          }));
        const dubEps = eps
          .filter((e) => e.audio === 'Dublado')
          .map((e) => ({
            id: e.id,
            number: e.number,
            title: e.title,
            url: e.url,
            durationLabel: e.durationLabel,
            audio: 'Dublado' as EpisodeAudio,
          }));
        setEpisodes(
          legEps.length > 0
            ? legEps
            : [{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Legendado' }]
        );
        setDubEpisodes(
          dubEps.length > 0
            ? dubEps
            : [{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Dublado' }]
        );
      } else {
        const singleTrack: EpisodeAudio = anime.type;
        setEpisodes(
          eps.length > 0
            ? eps.map((e) => ({
                id: e.id,
                number: e.number,
                title: e.title,
                url: e.url,
                durationLabel: e.durationLabel,
                audio: e.audio || singleTrack,
              }))
            : [{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: singleTrack }]
        );
        setDubEpisodes([{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Dublado' }]);
      }
    } catch {
      setEpisodes([{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Legendado' }]);
      setDubEpisodes([{ number: 1, title: 'Episódio 1', url: '', durationLabel: '24 min', audio: 'Dublado' }]);
    }
  };

  const handleUploadLocalFile = async (
    idx: number,
    file: File | undefined,
    track: EpisodeAudio
  ) => {
    if (!file) return;
    try {
      const idbUri = await idbSaveVideo(`vid_${Date.now()}`, file);
      const setter = type === 'Dub/Leg' && track === 'Dublado' ? setDubEpisodes : setEpisodes;
      setter((prev) =>
        prev.map((ep, i) => (i === idx ? { ...ep, url: idbUri } : ep))
      );
      notify(`Vídeo salvo localmente: ${file.name}`, 'success');
    } catch {
      notify('Erro ao salvar arquivo local no navegador.', 'error');
    }
  };

  const handleSaveAnime = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const preparedEpisodes: EpisodeDraft[] =
      type === 'Dub/Leg'
        ? [
            ...episodes
              .filter((ep) => isValidMediaUrl(ep.url.trim()))
              .map((ep, idx) => ({ ...ep, number: idx + 1, audio: 'Legendado' as EpisodeAudio })),
            ...dubEpisodes
              .filter((ep) => isValidMediaUrl(ep.url.trim()))
              .map((ep, idx) => ({ ...ep, number: idx + 1, audio: 'Dublado' as EpisodeAudio })),
          ]
        : episodes
            .filter((ep) => isValidMediaUrl(ep.url.trim()))
            .map((ep, idx) => ({ ...ep, number: idx + 1, audio: type }));

    if (preparedEpisodes.length === 0) {
      notify('Adicione pelo menos 1 episódio com URL válida ou vídeo local.', 'error');
      return;
    }

    setSavingAnime(true);
    try {
      await saveAnimeWithEpisodes(
        {
          id: editingId,
          title: cleanTitle,
          genre,
          type,
          year: Number(year) || 2026,
          coverUrl: coverUrl.trim(),
          bannerUrl: bannerUrl.trim(),
          synopsis: synopsis.trim(),
          status,
          featured,
          episodes: preparedEpisodes,
        },
        { uid: account.uid, displayName: account.displayName }
      );
      await onRefreshCatalog();
      resetForm();
      notify('Anime salvo no banco de dados.', 'success');
    } catch {
      notify('Não foi possível salvar o anime.', 'error');
    } finally {
      setSavingAnime(false);
    }
  };

  const handleDeleteAnime = async (anime: Anime) => {
    try {
      await deleteAnime(anime.id);
      await onRefreshCatalog();
      if (editingId === anime.id) resetForm();
      notify(`"${anime.title}" removido do catálogo.`, 'info');
    } catch {
      notify('Falha ao excluir anime.', 'error');
    }
  };

  const handleGrantPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = users.find((u) => u.uid === selectedUserId) || (selectedUserId === account.uid ? account : undefined);
    if (!target) {
      notify('Selecione um usuário válido para ajustar pontos.', 'error');
      return;
    }
    const delta = Math.floor(Number(grantAmount));
    if (!Number.isFinite(delta) || delta === 0) {
      notify('Informe uma quantidade válida de pontos (diferente de zero).', 'error');
      return;
    }
    setAdjustingPoints(true);
    try {
      const nextPoints = await adminGrantPoints(target, delta);
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, points: nextPoints } : u))
      );
      if (target.uid === account.uid) {
        onAccountUpdated({ ...account, points: nextPoints });
      }
      notify(
        `${delta > 0 ? '+' : ''}${delta} pts ajustados para ${target.displayName} (total: ${nextPoints} pts).`,
        'success'
      );
      await loadAdminUsers();
    } catch (err) {
      let detail = 'Erro ao ajustar pontos.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          detail = parsed.error || err.message;
        } catch {
          detail = err.message;
        }
      }
      notify(`Falha ao ajustar pontos: ${detail}`, 'error');
    } finally {
      setAdjustingPoints(false);
    }
  };

  const handleToggleUploader = async (target: UserAccount) => {
    const currentlyUploader = uploaders.some((u) => u.uid === target.uid);
    try {
      await adminToggleUploader(target, account.uid, !currentlyUploader);
      await loadAdminUsers();
      notify(
        `${target.displayName} ${!currentlyUploader ? 'agora é Uploader.' : 'removido de Uploaders.'}`,
        'success'
      );
    } catch {
      notify('Erro ao alterar permissão de Uploader.', 'error');
    }
  };

  const handleToggleModerator = async (target: UserAccount) => {
    const currentlyMod = moderators.some((m) => m.uid === target.uid);
    try {
      await adminToggleModerator(target, account.uid, !currentlyMod);
      await loadAdminUsers();
      notify(
        `${target.displayName} ${!currentlyMod ? 'agora é Ajudante de Moderação.' : 'removido da Moderação.'}`,
        'success'
      );
    } catch {
      notify('Erro ao alterar permissão de Moderação.', 'error');
    }
  };

  const handlePromoteByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = uploaderCodeInput.trim().toUpperCase();
    const target = users.find((u) => u.publicCode.toUpperCase() === code);
    if (!target) {
      notify(`Nenhuma conta encontrada com o ID ${code}.`, 'error');
      return;
    }
    try {
      if (promoteRole === 'moderator') {
        await adminToggleModerator(target, account.uid, true);
        notify(`${target.displayName} adicionado como Ajudante de Moderação.`, 'success');
      } else {
        await adminToggleUploader(target, account.uid, true);
        notify(`${target.displayName} adicionado como Uploader.`, 'success');
      }
      setUploaderCodeInput('');
      await loadAdminUsers();
    } catch {
      notify('Não foi possível promover este usuário.', 'error');
    }
  };

  const handleRemoveReportedContent = async (rep: ModerationReport) => {
    if (!rep.contextId) {
      notify('Contexto ausente para remover este conteúdo automaticamente.', 'error');
      return;
    }
    try {
      if (rep.targetType === 'message') {
        await deleteFriendMessage(rep.contextId, rep.targetId);
      } else if (rep.targetType === 'comment') {
        await deleteComment(rep.contextId, rep.targetId);
      } else {
        return;
      }
      await updateReportStatus(rep.id, 'resolved');
      setReports((prev) =>
        prev.map((r) => (r.id === rep.id ? { ...r, status: 'resolved' } : r))
      );
      if (openEvidenceReportId === rep.id && rep.targetType === 'message') {
        setEvidenceMessages((prev) => prev.filter((m) => m.id !== rep.targetId));
      }
      notify('Conteúdo removido e denúncia marcada como resolvida.', 'success');
    } catch {
      notify('O conteúdo já foi apagado ou não pôde ser removido.', 'error');
    }
  };

  const resolveUserLabel = (uid: string) => {
    const matched = users.find((u) => u.uid === uid);
    if (matched) return `${matched.displayName} (${matched.publicCode})`;
    return uid;
  };

  const handleToggleEvidence = async (rep: ModerationReport) => {
    if (!isAdmin || !rep.contextId) return;
    if (openEvidenceReportId === rep.id) {
      setOpenEvidenceReportId(null);
      setEvidenceMessages([]);
      setEvidenceFriendship(null);
      setEvidenceError('');
      return;
    }
    setOpenEvidenceReportId(rep.id);
    setEvidenceMessages([]);
    setEvidenceFriendship(null);
    setEvidenceError('');
    setLoadingEvidence(true);
    try {
      const [friendship, msgs] = await Promise.all([
        fetchFriendshipAdmin(rep.contextId),
        fetchReportedMessagesAdmin(rep.contextId, 50),
      ]);
      setEvidenceFriendship(friendship);
      setEvidenceMessages(msgs);
    } catch {
      setEvidenceError('Não foi possível carregar as mensagens desta conversa.');
      notify('Falha ao carregar o histórico da conversa denunciada.', 'error');
    } finally {
      setLoadingEvidence(false);
    }
  };

  const handleDeleteEvidenceMessage = async (rep: ModerationReport, messageId: string) => {
    if (!isAdmin || !rep.contextId) return;
    try {
      await deleteFriendMessage(rep.contextId, messageId);
      setEvidenceMessages((prev) => prev.filter((m) => m.id !== messageId));
      if (messageId === rep.targetId && rep.status === 'open') {
        await updateReportStatus(rep.id, 'resolved');
        setReports((prev) =>
          prev.map((r) => (r.id === rep.id ? { ...r, status: 'resolved' } : r))
        );
        notify('Mensagem denunciada apagada e denúncia resolvida.', 'success');
      } else {
        notify('Mensagem apagada da conversa.', 'success');
      }
    } catch {
      notify('Não foi possível apagar esta mensagem.', 'error');
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(animes, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'anistream-catalogo.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const realCloudAnimes = animes;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Painel de gerenciamento"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm overflow-y-auto p-3 sm:p-6"
    >
      <div className="max-w-6xl mx-auto bg-surface border border-white/[0.08] rounded-2xl overflow-hidden shadow-2xl my-auto animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              {isAdmin
                ? 'Painel Administrativo'
                : isModerator && !isUploader
                ? 'Painel de Moderação'
                : 'Gerenciamento de Uploader'}
            </h2>
            <p className="text-xs text-slate-400">
              {isAdmin
                ? 'Gerencie catálogo, episódios, membros, moderadores, denúncias, Top 100 e armazenamento.'
                : isModerator && !isUploader
                ? 'Analise denúncias de mensagens e comentários e remova conteúdos impróprios.'
                : 'Adicione e atualize animes e episódios no catálogo.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-canvas border border-white/[0.06]">
              {canManageCatalog && (
                <button
                  type="button"
                  onClick={() => setTab('catalog')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    tab === 'catalog' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Catálogo
                </button>
              )}
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('users')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      tab === 'users' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Usuários e Equipe
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('top100')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                      tab === 'top100' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Top 100
                  </button>
                </>
              )}
              {canModerate && (
                <button
                  type="button"
                  onClick={() => setTab('reports')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    tab === 'reports' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Moderação
                </button>
              )}
              {canManageCatalog && (
                <button
                  type="button"
                  onClick={() => setTab('storage')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    tab === 'storage' ? 'bg-accent text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Backup e Vídeos Locais
                </button>
              )}
            </div>
          </div>

          {/* Tab: Catalog */}
          {tab === 'catalog' && canManageCatalog && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={(e) => void handleSaveAnime(e)}
                className="rounded-xl bg-canvas border border-white/[0.08] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    {editingId ? 'Editar anime' : 'Novo anime'}
                  </h3>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Limpar
                  </button>
                </div>

                <input
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título do anime *"
                  className="w-full rounded-lg bg-surface border border-white/[0.08] px-3 py-2 text-sm text-white focus:outline-none focus:border-accent"
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as Genre)}
                    className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-2 text-xs text-white"
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <select
                    value={type}
                    onChange={(e) => {
                      const nextType = e.target.value as AnimeType;
                      setType(nextType);
                      if (nextType === 'Dub/Leg') {
                        setActiveEpTrack('Legendado');
                      }
                    }}
                    className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="Legendado">Legendado</option>
                    <option value="Dublado">Dublado</option>
                    <option value="Dub/Leg">Dub/Leg (Ambos)</option>
                  </select>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AnimeStatus)}
                    className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="Em Exibição">Em Exibição</option>
                    <option value="Completo">Completo</option>
                    <option value="Em Breve">Em Breve</option>
                  </select>
                  <input
                    type="number"
                    min={1960}
                    max={2035}
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-2 text-xs text-white font-mono"
                  />
                </div>

                <input
                  type="text"
                  maxLength={600}
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="URL da capa (https://... ou /src/assets/...)"
                  className="w-full rounded-lg bg-surface border border-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none focus:border-accent"
                />
                <input
                  type="text"
                  maxLength={600}
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="URL do banner widescreen (opcional)"
                  className="w-full rounded-lg bg-surface border border-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none focus:border-accent"
                />
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Sinopse..."
                  className="w-full rounded-lg bg-surface border border-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none focus:border-accent"
                />

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="rounded border-white/20 bg-surface text-accent focus:ring-0"
                  />
                  Exibir como destaque no banner principal
                </label>

                {(() => {
                  const isDual = type === 'Dub/Leg';
                  const currentTrack: EpisodeAudio = isDual ? activeEpTrack : type;
                  const currentList = isDual && activeEpTrack === 'Dublado' ? dubEpisodes : episodes;
                  const setCurrentList = isDual && activeEpTrack === 'Dublado' ? setDubEpisodes : setEpisodes;
                  const legValidCount = episodes.filter((ep) => isValidMediaUrl(ep.url.trim())).length;
                  const dubValidCount = dubEpisodes.filter((ep) => isValidMediaUrl(ep.url.trim())).length;

                  return (
                    <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          {isDual ? `Episódios — ${activeEpTrack}` : 'Episódios'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCurrentList((prev) => [
                              ...prev,
                              {
                                number: prev.length + 1,
                                title: `Episódio ${prev.length + 1}`,
                                url: '',
                                durationLabel: '24 min',
                                audio: currentTrack,
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-accent-soft hover:text-white"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Adicionar
                        </button>
                      </div>

                      {isDual && (
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-surface border border-white/[0.08]">
                          <button
                            type="button"
                            onClick={() => setActiveEpTrack('Legendado')}
                            className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors tabular-nums ${
                              activeEpTrack === 'Legendado'
                                ? 'bg-accent text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Legendado ({legValidCount})
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveEpTrack('Dublado')}
                            className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors tabular-nums ${
                              activeEpTrack === 'Dublado'
                                ? 'bg-[#14b8a6] text-[#090b10]'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Dublado ({dubValidCount})
                          </button>
                        </div>
                      )}

                      <div className="space-y-2 max-h-60 overflow-y-auto custom-scroll pr-1">
                        {currentList.map((ep, idx) => (
                          <div
                            key={ep.id || `${currentTrack}-${idx}`}
                            className="p-2.5 rounded-lg bg-surface border border-white/[0.06] space-y-2"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={ep.title}
                                onChange={(e) =>
                                  setCurrentList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, title: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder={`Ep. ${idx + 1}`}
                                className="flex-1 rounded bg-canvas border border-white/[0.08] px-2.5 py-1.5 text-xs text-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setCurrentList((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1.5 text-slate-500 hover:text-rose-400"
                                aria-label="Remover episódio"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={ep.url}
                                onChange={(e) =>
                                  setCurrentList((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, url: e.target.value } : row
                                    )
                                  )
                                }
                                placeholder={`URL ${currentTrack} MP4/.m3u8/embed (https://...)`}
                                className="flex-1 rounded bg-canvas border border-white/[0.08] px-2.5 py-1.5 text-xs text-white font-mono"
                              />
                              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-medium text-slate-200 cursor-pointer shrink-0">
                                <Upload className="w-3 h-3" />
                                PC
                                <input
                                  type="file"
                                  accept="video/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    void handleUploadLocalFile(idx, e.target.files?.[0], currentTrack)
                                  }
                                />
                              </label>
                            </div>
                            {isIdbUrl(ep.url) && (
                              <p className="text-[11px] text-[#14b8a6]">
                                Arquivo local selecionado (visível apenas neste navegador).
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <button
                  type="submit"
                  disabled={savingAnime}
                  className="w-full py-2.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                >
                  {savingAnime ? 'Salvando...' : editingId ? 'Atualizar anime' : 'Salvar anime'}
                </button>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white tabular-nums">
                  Catálogo no banco ({realCloudAnimes.length})
                </h3>
                <div className="space-y-2 max-h-[540px] overflow-y-auto custom-scroll pr-1">
                  {realCloudAnimes.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.08] bg-canvas p-6 text-center space-y-1">
                      <p className="text-xs text-slate-400">
                        O catálogo em nuvem ainda está vazio.
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Use o formulário ao lado para adicionar seu primeiro anime.
                      </p>
                    </div>
                  ) : (
                    realCloudAnimes.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-canvas border border-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {a.title} {a.featured ? '· Destaque' : ''}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {a.genre} · {a.type} · {a.year} · {a.episodesCount} ep.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void startEditAnime(a)}
                            className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAnime(a)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-medium text-rose-300"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab: Users & Uploaders (Admin) */}
          {tab === 'users' && isAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={(e) => void handleGrantPoints(e)}
                className="rounded-xl bg-canvas border border-white/[0.08] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Ajustar pontos de usuário</h3>
                  <button
                    type="button"
                    onClick={() => void loadAdminUsers()}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Atualizar lista
                  </button>
                </div>
                {usersLoadError && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                    Aviso ao listar usuários: {usersLoadError}
                  </p>
                )}
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full rounded-lg bg-surface border border-white/[0.08] px-3 py-2.5 text-xs text-white"
                >
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.uid === account.uid ? 'Você — ' : ''}
                      {u.displayName} ({u.publicCode}) — {u.points} pts
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-4 gap-1.5">
                  {['100', '500', '1000', '5000'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGrantAmount(preset)}
                      className={`py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                        grantAmount === preset
                          ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                          : 'bg-surface border-white/[0.08] text-slate-300 hover:text-white'
                      }`}
                    >
                      +{preset}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  required
                  value={grantAmount}
                  onChange={(e) => setGrantAmount(e.target.value)}
                  placeholder="Ex: 500 ou -100"
                  className="w-full rounded-lg bg-surface border border-white/[0.08] px-3 py-2.5 text-xs text-white font-mono"
                />
                <button
                  type="submit"
                  disabled={adjustingPoints}
                  className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#090b10] text-xs font-bold transition-colors"
                >
                  {adjustingPoints ? 'Aplicando...' : 'Aplicar ajuste'}
                </button>
              </form>

              <div className="rounded-xl bg-canvas border border-white/[0.08] p-5 space-y-4">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-white">Equipe: Uploaders e Moderadores</h3>
                  <p className="text-[11px] text-slate-400">
                    Moderadores analisam denúncias de mensagens e podem apagar comentários e avaliações de animes.
                  </p>
                </div>
                <form onSubmit={(e) => void handlePromoteByCode(e)} className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    type="text"
                    required
                    value={uploaderCodeInput}
                    onChange={(e) => setUploaderCodeInput(e.target.value)}
                    placeholder="ID público (USR-XXXX-2026)"
                    className="flex-1 min-w-[160px] rounded-lg bg-surface border border-white/[0.08] px-3 py-2 text-xs text-white font-mono uppercase"
                  />
                  <select
                    value={promoteRole}
                    onChange={(e) => setPromoteRole(e.target.value as 'uploader' | 'moderator')}
                    className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="uploader">Uploader</option>
                    <option value="moderator">Moderador</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#14b8a6] text-[#090b10] text-xs font-bold shrink-0"
                  >
                    Promover
                  </button>
                </form>

                <div className="space-y-2 max-h-60 overflow-y-auto custom-scroll">
                  {users.map((u) => {
                    const isUp = uploaders.some((r) => r.uid === u.uid);
                    const isMod = moderators.some((m) => m.uid === u.uid);
                    return (
                      <div
                        key={u.uid}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-surface border border-white/[0.06] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{u.displayName}</p>
                          <p className="text-[11px] font-mono text-slate-400 truncate">
                            {u.publicCode}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleUploader(u)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                              isUp
                                ? 'bg-[#14b8a6]/15 text-teal-300 border border-[#14b8a6]/35'
                                : 'bg-white/[0.08] text-slate-200'
                            }`}
                          >
                            {isUp ? 'Remover Up.' : 'Uploader'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleModerator(u)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                              isMod
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                                : 'bg-white/[0.08] text-slate-200'
                            }`}
                          >
                            {isMod ? 'Remover Mod.' : 'Moderador'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab: Top 100 (Admin) */}
          {tab === 'top100' && isAdmin && (
            <div className="space-y-2 max-h-[420px] overflow-y-auto custom-scroll">
              {top100.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-10">
                  Nenhum pedido no ranking Top 100.
                </p>
              ) : (
                top100.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-canvas border border-white/[0.06] text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{req.title}</p>
                      <p className="text-slate-400 tabular-nums">
                        {req.genre} · {req.points} pts · {req.requestedByName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={req.status}
                        onChange={async (e) => {
                          try {
                            await updateTop100Status(req.id, e.target.value as Top100Status);
                            await onRefreshTop100();
                            notify('Status atualizado.', 'success');
                          } catch {
                            notify('Falha ao atualizar status do pedido.', 'error');
                          }
                        }}
                        className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="pendente">Em votação</option>
                        <option value="em_breve">Em breve</option>
                        <option value="adicionado">Adicionado</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteTop100Request(req.id);
                            await onRefreshTop100();
                            notify('Pedido removido.', 'info');
                          } catch {
                            notify('Falha ao remover pedido.', 'error');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-medium"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab: Moderation Reports (Admin & Moderation Helpers) */}
          {tab === 'reports' && canModerate && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white tabular-nums">
                  Fila de denúncias ({reports.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void loadReports()}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Atualizar
                </button>
              </div>
              {loadingReports ? (
                <p className="text-xs text-slate-400 text-center py-8">Carregando denúncias...</p>
              ) : reports.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-10">
                  Nenhuma denúncia registrada no momento.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto custom-scroll pr-1">
                  {reports.map((rep) => {
                    const canDeleteTarget =
                      (rep.targetType === 'message' || rep.targetType === 'comment') &&
                      Boolean(rep.contextId);
                    const canViewEvidence =
                      isAdmin &&
                      Boolean(rep.contextId) &&
                      (rep.targetType === 'message' || rep.targetType === 'user');
                    const isEvidenceOpen = openEvidenceReportId === rep.id;
                    return (
                      <div
                        key={rep.id}
                        className="p-3.5 rounded-xl bg-canvas border border-white/[0.06] text-xs space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-white/[0.08] text-slate-200 font-semibold uppercase text-[10px]">
                                {rep.targetType === 'message'
                                  ? 'Mensagem'
                                  : rep.targetType === 'comment'
                                  ? 'Comentário'
                                  : 'Usuário'}
                              </span>
                              <span className="font-semibold text-white">{rep.reason}</span>
                              <span className="text-slate-500 tabular-nums">
                                {formatTimestampDate(rep.createdAt)}
                              </span>
                            </div>
                            {rep.excerpt && (
                              <div className="rounded-lg bg-surface border-l-2 border-amber-400/70 px-3 py-2 text-slate-200 italic break-words">
                                “{rep.excerpt}”
                              </div>
                            )}
                            {rep.details && <p className="text-slate-300 break-words">{rep.details}</p>}
                            <p className="text-[11px] text-slate-500 font-mono truncate">
                              Por: {rep.reporterName} · Alvo: {rep.targetId}
                              {rep.contextId ? ` (${rep.contextId})` : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {canViewEvidence && (
                              <button
                                type="button"
                                onClick={() => void handleToggleEvidence(rep)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold transition-colors ${
                                  isEvidenceOpen
                                    ? 'bg-accent/25 border-accent/60 text-white'
                                    : 'bg-accent/12 hover:bg-accent/20 border-accent/35 text-accent-light'
                                }`}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                {isEvidenceOpen ? 'Ocultar conversa' : 'Ver mensagens da conversa'}
                              </button>
                            )}
                            {canDeleteTarget && rep.status === 'open' && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveReportedContent(rep)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-semibold"
                              >
                                Remover {rep.targetType === 'message' ? 'mensagem' : 'comentário'}
                              </button>
                            )}
                            <select
                              value={rep.status}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as ReportStatus;
                                try {
                                  await updateReportStatus(rep.id, nextStatus);
                                  setReports((prev) =>
                                    prev.map((r) => (r.id === rep.id ? { ...r, status: nextStatus } : r))
                                  );
                                  notify('Status da denúncia atualizado.', 'success');
                                } catch {
                                  notify('Falha ao atualizar denúncia.', 'error');
                                }
                              }}
                              className="rounded-lg bg-surface border border-white/[0.08] px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="open">Aberta</option>
                              <option value="resolved">Resolvida</option>
                              <option value="dismissed">Dispensada</option>
                            </select>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await deleteReport(rep.id);
                                    if (openEvidenceReportId === rep.id) {
                                      setOpenEvidenceReportId(null);
                                      setEvidenceMessages([]);
                                      setEvidenceFriendship(null);
                                    }
                                    setReports((prev) => prev.filter((r) => r.id !== rep.id));
                                    notify('Denúncia removida.', 'info');
                                  } catch {
                                    notify('Falha ao remover denúncia.', 'error');
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-medium"
                              >
                                Excluir
                              </button>
                            )}
                          </div>
                        </div>

                        {canViewEvidence && isEvidenceOpen && (
                          <div className="rounded-xl bg-surface border border-white/[0.08] p-3.5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2.5">
                              <div className="space-y-0.5 min-w-0">
                                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-light">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  Acesso exclusivo do Administrador — Moderadores veem apenas o trecho anexado.
                                </p>
                                {evidenceFriendship && (
                                  <p className="text-[11px] text-slate-400 truncate">
                                    Participantes:{' '}
                                    {evidenceFriendship.users.map((u) => resolveUserLabel(u)).join(' ↔ ')}
                                  </p>
                                )}
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                                {evidenceMessages.length} msg(s)
                              </span>
                            </div>

                            {loadingEvidence ? (
                              <p className="text-xs text-slate-400 text-center py-4">
                                Carregando histórico da conversa...
                              </p>
                            ) : evidenceError ? (
                              <p className="text-xs text-rose-300 text-center py-4">{evidenceError}</p>
                            ) : evidenceMessages.length === 0 ? (
                              <p className="text-xs text-slate-400 text-center py-4">
                                Nenhuma mensagem encontrada nesta conversa (pode ter sido apagada).
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-64 overflow-y-auto custom-scroll pr-1">
                                {evidenceMessages.map((msg) => {
                                  const isReportedMsg = msg.id === rep.targetId;
                                  const isReportedSender = Boolean(rep.targetUid && msg.senderUid === rep.targetUid);
                                  const createdDate =
                                    msg.createdAt && typeof msg.createdAt.toDate === 'function'
                                      ? msg.createdAt.toDate().toLocaleString('pt-BR', {
                                          day: '2-digit',
                                          month: '2-digit',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : 'Recente';
                                  return (
                                    <div
                                      key={msg.id}
                                      className={`flex items-start justify-between gap-3 rounded-lg p-2.5 border ${
                                        isReportedMsg
                                          ? 'bg-amber-500/12 border-amber-400/50'
                                          : isReportedSender
                                          ? 'bg-white/[0.03] border-white/[0.08]'
                                          : 'bg-canvas border-white/[0.05]'
                                      }`}
                                    >
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                          <span className="font-semibold text-white">
                                            {resolveUserLabel(msg.senderUid)}
                                          </span>
                                          <span className="text-slate-500 tabular-nums">{createdDate}</span>
                                          {isReportedMsg && (
                                            <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 font-semibold text-[10px]">
                                              Mensagem denunciada
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-xs text-slate-200 whitespace-pre-wrap break-words">
                                          {msg.text}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteEvidenceMessage(rep, msg.id)}
                                        className="px-2 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] font-medium shrink-0"
                                      >
                                        Apagar
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab: Storage & Backup */}
          {tab === 'storage' && canManageCatalog && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl bg-canvas border border-white/[0.08] p-5 space-y-4">
                <h3 className="text-sm font-semibold text-white">Exportar catálogo</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Baixe uma cópia JSON completa dos metadados do catálogo atual para backup.
                </p>
                <button
                  type="button"
                  onClick={handleExportJSON}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Exportar JSON
                </button>
              </div>

              <div className="rounded-xl bg-canvas border border-white/[0.08] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Vídeos locais (IndexedDB)</h3>
                  <span className="font-mono text-xs text-[#14b8a6] tabular-nums">
                    {formatBytes(localVideos.reduce((acc, v) => acc + v.size, 0))}
                  </span>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto custom-scroll">
                  {localVideos.length === 0 ? (
                    <p className="text-xs text-slate-500">Nenhum arquivo local armazenado.</p>
                  ) : (
                    localVideos.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface border border-white/[0.06] text-xs"
                      >
                        <span className="truncate text-slate-200">
                          {v.name} ({formatBytes(v.size)})
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await idbDeleteVideo(v.id);
                            await loadLocalVideos();
                            notify('Vídeo local removido.', 'info');
                          }}
                          className="text-rose-400 hover:text-rose-300 font-medium shrink-0"
                        >
                          Apagar
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
