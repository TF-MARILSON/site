import type { Genre, ShopItem } from '../types/anistream';

export const GENRES: Genre[] = ['Ação', 'Fantasia', 'Sci-Fi', 'Aventura', 'Drama', 'Comédia'];

export const AVATAR_COLORS = [
  '#7c5cff',
  '#14b8a6',
  '#e17055',
  '#ec4899',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
];

export const STREAK_REWARDS = [5, 10, 15, 20, 25, 35, 50];

export const AD_REWARD_POINTS = 25;
export const AD_DAILY_LIMIT = 5;
export const AD_DURATION_SECONDS = 15;

export const ADMIN_EMAIL = 'marilsonfelix200@gmail.com';

export const TOP100_REQUEST_COST = 200;

export const SHOP_ITEMS: ShopItem[] = [
  // Molduras (26 — Comum 60-85 | Raro 100-145 | Épico 180-240 | Lendário 300-340 | Mítico 420)
  { id: 'frame-amber', type: 'frame', name: 'Moldura Âmbar', price: 65, desc: 'Aro chanfrado bronze-âmbar com varredura quente.', css: 'frame-amber' },
  { id: 'frame-gold', type: 'frame', name: 'Moldura Dourada', price: 75, desc: 'Aro duplo metálico com reflexo dourado deslizante.', css: 'frame-gold' },
  { id: 'frame-lime', type: 'frame', name: 'Moldura Ácida', price: 75, desc: 'Borda tracejada rotativa em verde-limão elétrico.', css: 'frame-lime' },
  { id: 'frame-emerald', type: 'frame', name: 'Moldura Esmeralda', price: 85, desc: 'Contorno lapidado com facetas verdes reluzentes.', css: 'frame-emerald' },
  { id: 'frame-sakura', type: 'frame', name: 'Moldura Sakura', price: 105, desc: 'Guirlanda luminosa rosa-cerejeira respirando suavemente.', css: 'frame-sakura' },
  { id: 'frame-ocean', type: 'frame', name: 'Moldura Oceano', price: 110, desc: 'Maré bioluminescente azul oscilando em torno do avatar.', css: 'frame-ocean' },
  { id: 'frame-neon', type: 'frame', name: 'Moldura Cyber Neon', price: 120, desc: 'Cantoneiras futuristas HUD com pulso ciano e violeta.', css: 'frame-neon' },
  { id: 'frame-ice', type: 'frame', name: 'Moldura Glacial', price: 125, desc: 'Cristais de gelo angulares com brilho ártico.', css: 'frame-ice' },
  { id: 'frame-prism', type: 'frame', name: 'Moldura Prisma Cristal', price: 130, desc: 'Bisel facetado em ciano e violeta com reflexo cristalino.', css: 'frame-prism' },
  { id: 'frame-sunset', type: 'frame', name: 'Moldura Entardecer', price: 135, desc: 'Fita degradê coral, âmbar e violeta em rotação suave.', css: 'frame-sunset' },
  { id: 'frame-royal', type: 'frame', name: 'Moldura Real', price: 145, desc: 'Coroa dupla índigo e ouro com brilho nobre.', css: 'frame-royal' },
  { id: 'frame-crimson', type: 'frame', name: 'Moldura Eclipse', price: 180, desc: 'Anel orbital carmesim girando sobre núcleo sombrio.', css: 'frame-crimson' },
  { id: 'frame-fire', type: 'frame', name: 'Moldura Chamas', price: 190, desc: 'Aura ígnea giratória com brasas alaranjadas vivas.', css: 'frame-fire' },
  { id: 'frame-ghost', type: 'frame', name: 'Moldura Espectral', price: 195, desc: 'Névoa etérea prateada com halo pulsante fantasmagórico.', css: 'frame-ghost' },
  { id: 'frame-void', type: 'frame', name: 'Moldura Abismo', price: 205, desc: 'Ondas gravitacionais duplas expandindo do vazio.', css: 'frame-void' },
  { id: 'frame-cyberpunk', type: 'frame', name: 'Moldura Night City', price: 210, desc: 'Aro assimétrico amarelo-neon e magenta em pulso elétrico.', css: 'frame-cyberpunk' },
  { id: 'frame-toxic', type: 'frame', name: 'Moldura Radioativa', price: 215, desc: 'Selo hazard tracejado girando em verde nuclear.', css: 'frame-toxic' },
  { id: 'frame-plasma', type: 'frame', name: 'Moldura Plasma', price: 225, desc: 'Anéis magnéticos contrarrotativos em magenta.', css: 'frame-plasma' },
  { id: 'frame-dragon', type: 'frame', name: 'Moldura Dragão Celestial', price: 230, desc: 'Energia dourada e jade entrelaçada em rotação contínua.', css: 'frame-dragon' },
  { id: 'frame-blood', type: 'frame', name: 'Moldura Lua de Sangue', price: 240, desc: 'Eclipse sangrento giratório com batimento intenso.', css: 'frame-blood' },
  { id: 'frame-galaxy', type: 'frame', name: 'Moldura Galáxia', price: 260, desc: 'Vórtice cósmico giratório em roxo, rosa e azul estelar.', css: 'frame-galaxy' },
  { id: 'frame-thunder', type: 'frame', name: 'Moldura Relâmpago', price: 300, desc: 'Arco elétrico de alta voltagem com descargas rápidas.', css: 'frame-thunder' },
  { id: 'frame-sharingan', type: 'frame', name: 'Moldura Sharingan', price: 310, desc: 'Íris escarlate giratória com três tomoes em órbita.', css: 'frame-sharingan' },
  { id: 'frame-aurora', type: 'frame', name: 'Moldura Aurora', price: 330, desc: 'Prisma boreal arco-íris em rotação contínua 360°.', css: 'frame-aurora' },
  { id: 'frame-gojo', type: 'frame', name: 'Moldura Seis Olhos — Gojo', price: 420, desc: 'Anel do Ilimitado azul-celeste e branco com órbita infinita.', css: 'frame-gojo' },
  { id: 'frame-sukuna', type: 'frame', name: 'Moldura Marcas do Rei — Sukuna', price: 420, desc: 'Energia amaldiçoada carmesim com lâminas orbitando o avatar.', css: 'frame-sukuna' },

  // Banners (3 — Exclusivos Gojo & Sukuna)
  { id: 'banner-gojo', type: 'banner', name: 'Vazio Infinito — Gojo', price: 480, desc: 'Expansão de Domínio com arte panorâmica e energia cósmica.', css: 'banner-gojo-fx' },
  { id: 'banner-sukuna', type: 'banner', name: 'Santuário Malevolente — Sukuna', price: 500, desc: 'Expansão de Domínio com arte panorâmica do templo e reflexo.', css: 'banner-sukuna-fx' },
  { id: 'banner-gojo-hollow', type: 'banner', name: 'Vazio Roxo — Gojo', price: 540, desc: 'Técnica animada: Azul e Vermelho colidem formando o Vazio Roxo.', css: 'banner-gojo-hollow-fx' },

  // Títulos de Animes (35 — Comum 60-90 | Raro 110-150 | Épico 185-235 | Lendário 290-330 | Mítico 360-420)
  { id: 'title-spike', type: 'title', name: 'Space Cowboy', label: 'Space Cowboy', anime: 'Cowboy Bebop', price: 85, desc: 'Brilho jazz âmbar e azul-noite.', css: 't-spike' },
  { id: 'title-frieren', type: 'title', name: 'Maga do Milênio', label: 'Maga do Milênio', anime: 'Frieren', price: 110, desc: 'Brilho élfico gélido e sereno.', css: 't-frieren' },
  { id: 'title-hunter', type: 'title', name: 'Hunter Licenciado', label: 'Hunter Licenciado', anime: 'Hunter x Hunter', price: 115, desc: 'Verde-lima da Associação.', css: 't-hunter' },
  { id: 'title-demon', type: 'title', name: 'Respiração da Água', label: 'Respiração da Água', anime: 'Demon Slayer', price: 120, desc: 'Fluidez azul-esmeralda das lâminas.', css: 't-demon' },
  { id: 'title-fma', type: 'title', name: 'Alquimista de Aço', label: 'Alquimista de Aço', anime: 'Fullmetal Alchemist', price: 125, desc: 'Carmesim e ouro da transmutação.', css: 't-fma' },
  { id: 'title-deku', type: 'title', name: 'One For All', label: 'One For All', anime: 'My Hero Academia', price: 130, desc: 'Faíscas verde-turquesa do sucessor.', css: 't-deku' },
  { id: 'title-vinland', type: 'title', name: 'Guerreiro de Vinland', label: 'Guerreiro de Vinland', anime: 'Vinland Saga', price: 130, desc: 'Horizonte nórdico azul e gelo.', css: 't-vinland' },
  { id: 'title-aot', type: 'title', name: 'Asas da Liberdade', label: 'Asas da Liberdade', anime: 'Attack on Titan', price: 135, desc: 'Insígnia militar de Muralha e sangue.', css: 't-aot' },
  { id: 'title-saitama', type: 'title', name: 'Um Soco', label: 'Um Soco', anime: 'One Punch Man', price: 140, desc: 'Amarelo heróico com capa carmesim.', css: 't-saitama' },
  { id: 'title-chainsaw', type: 'title', name: 'Caçador Motosserra', label: 'Caçador Motosserra', anime: 'Chainsaw Man', price: 145, desc: 'Contraste laranja e carvão.', css: 't-chainsaw' },
  { id: 'title-deathnote', type: 'title', name: 'Portador do Caderno', label: 'Portador do Caderno', anime: 'Death Note', price: 145, desc: 'Tinta negra minimalista e fria.', css: 't-deathnote' },
  { id: 'title-bleach', type: 'title', name: 'Capitão Shinigami', label: 'Capitão Shinigami', anime: 'Bleach', price: 150, desc: 'Reiatsu branco-prateado da Soul Society.', css: 't-bleach' },
  { id: 'title-naruto', type: 'title', name: 'Hokage da Folha', label: 'Hokage da Folha', anime: 'Naruto', price: 185, desc: 'Chama laranja e ouro de Konoha.', css: 't-naruto' },
  { id: 'title-eva', type: 'title', name: 'Piloto Unidade-01', label: 'Unidade-01', anime: 'Neon Genesis Evangelion', price: 190, desc: 'Roxo sincronizado com verde NERV.', css: 't-eva' },
  { id: 'title-kaneki', type: 'title', name: 'Meio-Ghoul', label: 'Meio-Ghoul', anime: 'Tokyo Ghoul', price: 195, desc: 'Contraste dividido branco e carmesim.', css: 't-kaneki' },
  { id: 'title-codegeass', type: 'title', name: 'Imperador Geass', label: 'Imperador Geass', anime: 'Code Geass', price: 195, desc: 'Púrpura real com o selo carmesim.', css: 't-codegeass' },
  { id: 'title-mob', type: 'title', name: '100% Explosão', label: '100% Explosão', anime: 'Mob Psycho 100', price: 200, desc: 'Aura psíquica iridescente em pulso.', css: 't-mob' },
  { id: 'title-tokyoghoul', type: 'title', name: 'Rei de Um Olho', label: 'Rei de Um Olho', anime: 'Tokyo Ghoul', price: 205, desc: 'Kagune escarlate sobre o abismo.', css: 't-tokyoghoul' },
  { id: 'title-alucard', type: 'title', name: 'Rei dos Vampiros', label: 'Rei dos Vampiros', anime: 'Hellsing', price: 210, desc: 'Veludo negro e rubi sangrento.', css: 't-alucard' },
  { id: 'title-levi', type: 'title', name: 'Soldado Mais Forte', label: 'Soldado Mais Forte', anime: 'Attack on Titan', price: 210, desc: 'Aço temperado e capa verde da tropa.', css: 't-levi' },
  { id: 'title-cyberpunk', type: 'title', name: 'Lenda de Night City', label: 'Lenda de Night City', anime: 'Cyberpunk: Edgerunners', price: 215, desc: 'Neon amarelo e magenta do Afterlife.', css: 't-cyberpunk' },
  { id: 'title-tanjiro', type: 'title', name: 'Dança do Deus do Fogo', label: 'Dança do Deus do Fogo', anime: 'Demon Slayer', price: 220, desc: 'Lâmina solar laranja e carmesim.', css: 't-tanjiro' },
  { id: 'title-jjk', type: 'title', name: 'Feiticeiro Grau Especial', label: 'Grau Especial', anime: 'Jujutsu Kaisen', price: 225, desc: 'Energia amaldiçoada violeta profunda.', css: 't-jjk' },
  { id: 'title-killua', type: 'title', name: 'Velocidade da Luz', label: 'Velocidade da Luz', anime: 'Hunter x Hunter', price: 230, desc: 'Relâmpago ciano do modo Godspeed.', css: 't-killua' },
  { id: 'title-berserk', type: 'title', name: 'Espadachim Negro', label: 'Espadachim Negro', anime: 'Berserk', price: 235, desc: 'Ferro sombrio marcado pelo eclipse.', css: 't-berserk' },
  { id: 'title-onepiece', type: 'title', name: 'Rei dos Piratas', label: 'Rei dos Piratas', anime: 'One Piece', price: 290, desc: 'Estandarte carmesim e dourado dos mares.', css: 't-onepiece' },
  { id: 'title-aizen', type: 'title', name: 'Plano Perfeito', label: 'Plano Perfeito', anime: 'Bleach', price: 300, desc: 'Brilho índigo-branco do Hogyoku.', css: 't-aizen' },
  { id: 'title-dragonball', type: 'title', name: 'Instinto Superior', label: 'Instinto Superior', anime: 'Dragon Ball', price: 305, desc: 'Ki dourado e incandescente.', css: 't-dragonball' },
  { id: 'title-itachi', type: 'title', name: 'Olhos da Noite', label: 'Olhos da Noite', anime: 'Naruto', price: 310, desc: 'Sombra Uchiha com selo escarlate.', css: 't-itachi' },
  { id: 'title-solo', type: 'title', name: 'Monarca das Sombras', label: 'Monarca das Sombras', anime: 'Solo Leveling', price: 315, desc: 'Aura azul-sombria do Sistema.', css: 't-solo' },
  { id: 'title-sung', type: 'title', name: 'Erga-se', label: 'Erga-se', anime: 'Solo Leveling', price: 320, desc: 'Chama violeta-índigo do exército das sombras.', css: 't-sung' },
  { id: 'title-luffy', type: 'title', name: 'Gear 5', label: 'Gear 5', anime: 'One Piece', price: 360, desc: 'Nuvens brancas radiantes com pulso dourado.', css: 't-luffy' },
  { id: 'title-gojo', type: 'title', name: 'O Honrado', label: 'O Honrado', anime: 'Jujutsu Kaisen — Gojo', price: 390, desc: 'Combina com o banner Vazio Infinito.', css: 't-gojo' },
  { id: 'title-sukuna', type: 'title', name: 'Rei das Maldições', label: 'Rei das Maldições', anime: 'Jujutsu Kaisen — Sukuna', price: 390, desc: 'Combina com o banner Santuário Malevolente.', css: 't-sukuna' },
  { id: 'title-gojo-blue', type: 'title', name: 'Ilimitado', label: 'Ilimitado', anime: 'Jujutsu Kaisen — Gojo', price: 420, desc: 'Combina com o banner Vazio Roxo e Moldura Seis Olhos.', css: 't-gojo-blue' },
];

export function getShopItem(id: string | undefined | null): ShopItem | undefined {
  if (!id) return undefined;
  return SHOP_ITEMS.find((i) => i.id === id);
}
