import { FileText, ShieldCheck, Scale, X } from 'lucide-react';
import { ADMIN_EMAIL } from '../data/shopItems';

export type LegalDocKey = 'termos' | 'privacidade' | 'dmca';

interface LegalModalProps {
  activeDoc: LegalDocKey;
  onChangeDoc: (doc: LegalDocKey) => void;
  onClose: () => void;
}

const TABS: { id: LegalDocKey; label: string; icon: typeof FileText }[] = [
  { id: 'termos', label: 'Termos de Uso', icon: FileText },
  { id: 'privacidade', label: 'Privacidade (LGPD)', icon: ShieldCheck },
  { id: 'dmca', label: 'Direitos Autorais / DMCA', icon: Scale },
];

export function LegalModal({ activeDoc, onChangeDoc, onClose }: LegalModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Informações legais do TFanimes"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-surface border border-white/[0.08] shadow-2xl overflow-hidden animate-fade-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Informações Legais
            </h2>
            <p className="text-xs text-slate-400">
              Atualizado em {new Date().toLocaleDateString('pt-BR')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 px-6 pt-4 pb-3 border-b border-white/[0.06] bg-canvas/50">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeDoc === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeDoc(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-accent text-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scroll px-6 py-5 space-y-5 text-sm text-slate-300 leading-relaxed">
          {activeDoc === 'termos' && (
            <>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">1. Aceitação dos Termos</h3>
                <p>
                  Ao acessar e utilizar o <strong>TFanimes</strong>, você concorda com estes Termos de Uso. Caso não concorde com qualquer cláusula, interrompa o uso da plataforma.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">2. Contas e Pontos</h3>
                <p>
                  O login é realizado via Google Authentication. Os pontos obtidos por check-in diário, tempo assistido e anúncios premiados são itens virtuais sem valor monetário, intransferíveis e destinados exclusivamente à personalização de perfil e votação no Top 100.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">3. Conduta da Comunidade</h3>
                <p>
                  Nos comentários, perfis públicos e chat de amigos, é proibido publicar spam, ofensas, assédio, discurso de ódio, dados pessoais de terceiros ou spoilers propositais sem marcação. Conteúdos denunciados podem ser removidos e contas reincidentes podem perder acesso.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">4. Disponibilidade</h3>
                <p>
                  O TFanimes pode atualizar recursos, catálogo, itens da loja ou regras de pontuação a qualquer momento para melhorar a experiência e manter a segurança da plataforma.
                </p>
              </section>
            </>
          )}

          {activeDoc === 'privacidade' && (
            <>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">1. Dados Coletados (LGPD — Lei nº 13.709/2018)</h3>
                <p>
                  Coletamos apenas o necessário para operar sua conta: identificador único (UID), nome de exibição, foto de avatar, e-mail (armazenado apenas no seu perfil privado, nunca exibido publicamente), bio, listas de favoritos, histórico de episódios, saldo de pontos, amizades e mensagens enviadas.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">2. Uso e Compartilhamento</h3>
                <p>
                  Seus dados são utilizados exclusivamente para sincronizar sua experiência em nuvem no <strong>Firebase (Google Cloud)</strong>. Não vendemos nem compartilhamos seus dados pessoais com terceiros para fins comerciais. Seu perfil público exibe apenas nome, código público, bio, avatar e cosméticos equipados.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">3. Armazenamento Local e Cache</h3>
                <p>
                  Usamos armazenamento local do navegador (localStorage/IndexedDB/Cache) apenas para preferências da interface (como mensagens já lidas), vídeos adicionados localmente por você e desempenho offline do aplicativo.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">4. Seus Direitos (Acesso e Exclusão)</h3>
                <p>
                  Conforme a LGPD, você pode editar seus dados ou <strong>excluir permanentemente sua conta</strong> diretamente na aba <strong>Perfil → Excluir conta</strong>. Para dúvidas adicionais, entre em contato pelo e-mail{' '}
                  <a href={`mailto:${ADMIN_EMAIL}`} className="text-accent-soft underline">
                    {ADMIN_EMAIL}
                  </a>
                  .
                </p>
              </section>
            </>
          )}

          {activeDoc === 'dmca' && (
            <>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">1. Respeito à Propriedade Intelectual</h3>
                <p>
                  O <strong>TFanimes</strong> respeita os direitos autorais e de propriedade intelectual de estúdios, distribuidoras e criadores. Apenas conteúdos autorizados, licenciados, promocionais ou incorporados de fontes externas permitidas devem ser publicados no catálogo.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">2. Procedimento de Remoção (DMCA / Notificação)</h3>
                <p>
                  Caso você seja titular de direitos autorais (ou representante autorizado) e identifique qualquer link ou conteúdo no TFanimes que infrinja seus direitos, envie uma notificação para{' '}
                  <a href={`mailto:${ADMIN_EMAIL}`} className="text-accent-soft underline">
                    {ADMIN_EMAIL}
                  </a>{' '}
                  contendo:
                </p>
                <ul className="list-disc list-inside space-y-1 text-slate-300">
                  <li>Identificação da obra protegida;</li>
                  <li>Link ou título exato onde o conteúdo aparece no TFanimes;</li>
                  <li>Seus dados de contato e comprovação de titularidade/representação;</li>
                  <li>Declaração de boa-fé de que o uso não está autorizado.</li>
                </ul>
              </section>
              <section className="space-y-2">
                <h3 className="font-display text-base font-bold text-white">3. Prazo de Resposta</h3>
                <p>
                  Solicitações válidas serão analisadas com prioridade e o conteúdo será removido ou desabilitado assim que confirmada a titularidade.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
