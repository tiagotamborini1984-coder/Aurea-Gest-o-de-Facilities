// Catálogo de itens do Aurea Vista Pro: um ícone/forma SVG simples por item,
// desenhado em código (sem assets externos). Renderizado dentro do item no
// canvas e na paleta. Cada forma desenha num viewBox próprio (0 0 w h) e é
// escalada pelo container.
import type { ReactNode } from 'react'

type ShapeProps = { className?: string; width?: number; height?: number }

const S = ({ children, className, width, height }: { children: ReactNode } & ShapeProps) => (
  <svg
    viewBox="0 0 100 100"
    className={className}
    width={width}
    height={height}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 6 } as const

/** Mesa: retângulo com contorno reforçado. */
function Mesa({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="6" y="20" width="88" height="60" rx="6" {...stroke} />
      <line x1="6" y1="50" x2="94" y2="50" stroke="currentColor" strokeWidth="2" opacity="0.4" />
    </S>
  )
}

/** Cadeira: assento + encosto, vista de cima. */
function Cadeira({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="20" y="35" width="60" height="55" rx="8" {...stroke} />
      <path d="M28 35 v-18 h44 v18" {...stroke} strokeLinejoin="round" />
    </S>
  )
}

/** Estação de trabalho: mesa com duas cadeiras opostas. */
function Estacao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="6" y="30" width="88" height="40" rx="4" {...stroke} />
      <rect x="22" y="6" width="56" height="18" rx="5" {...stroke} />
      <rect x="22" y="76" width="56" height="18" rx="5" {...stroke} />
      <line x1="14" y1="50" x2="86" y2="50" stroke="currentColor" strokeWidth="2" opacity="0.4" />
    </S>
  )
}

/** Mesa de reunião: oval alongada com cadeiras nas laterais. */
function MesaReuniao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="12" y="30" width="76" height="40" rx="20" {...stroke} />
      <rect x="8" y="6" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="41" y="6" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="74" y="6" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="8" y="80" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="41" y="80" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="74" y="80" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
    </S>
  )
}

function CadeiraReuniao({ className }: ShapeProps) {
  return <Cadeira className={className} />
}

/** Mesa de reunião grande: retângulo longo com 8 cadeiras (3 + 3 + pontas). */
function MesaReuniaoGrande({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="18" y="36" width="64" height="28" rx="14" {...stroke} />
      <rect x="4" y="4" width="14" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="28" y="4" width="14" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="52" y="4" width="14" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="4" y="84" width="14" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="28" y="84" width="14" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="52" y="84" width="14" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="76" y="22" width="14" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="76" y="64" width="14" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="10" y="22" width="14" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="10" y="64" width="14" height="14" rx="4" {...stroke} strokeWidth={4} />
    </S>
  )
}

/** Vaso sanitário: vista de cima (bacia + caixa). */
function Vaso({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="30" y="8" width="40" height="20" rx="3" {...stroke} />
      <ellipse cx="50" cy="58" rx="26" ry="32" {...stroke} />
      <ellipse
        cx="50"
        cy="58"
        rx="14"
        ry="20"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        opacity="0.4"
      />
    </S>
  )
}

/** Pia: retângulo com cuba circular. */
function Pia({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="20" width="84" height="60" rx="6" {...stroke} />
      <circle cx="50" cy="50" r="18" {...stroke} strokeWidth={4} />
      <circle cx="50" cy="50" r="3" fill="currentColor" />
    </S>
  )
}

/** Mictório: trapézio com bacia. */
function Mictorio({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M20 12 h60 l-10 55 h-40 z" {...stroke} strokeLinejoin="round" />
      <ellipse cx="50" cy="74" rx="16" ry="10" {...stroke} strokeWidth={4} />
      <line x1="30" y1="80" x2="70" y2="80" stroke="currentColor" strokeWidth="4" />
    </S>
  )
}

/** Box de chuveiro: quadrado com dreno diagonal. */
function Box({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="10" y="10" width="80" height="80" rx="4" {...stroke} />
      <line x1="10" y1="10" x2="45" y2="45" stroke="currentColor" strokeWidth="2" opacity="0.5" />
      <circle cx="55" cy="55" r="5" stroke="currentColor" strokeWidth="3" fill="none" />
    </S>
  )
}

/** Balcão de recepção: L fechado. */
function Balcao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M12 12 h76 v34 h-42 v42 h-34 z" {...stroke} strokeLinejoin="round" />
      <line x1="12" y1="46" x2="46" y2="46" stroke="currentColor" strokeWidth="2" opacity="0.4" />
    </S>
  )
}

/** Armário: retângulo com portas. */
function Armario({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="20" width="84" height="60" rx="4" {...stroke} />
      <line x1="50" y1="20" x2="50" y2="80" stroke="currentColor" strokeWidth="3" />
      <line x1="34" y1="46" x2="42" y2="46" stroke="currentColor" strokeWidth="3" />
      <line x1="58" y1="46" x2="66" y2="46" stroke="currentColor" strokeWidth="3" />
    </S>
  )
}

/** Planta decorativa: círculo com folhas. */
function Planta({ className }: ShapeProps) {
  return (
    <S className={className}>
      <circle cx="50" cy="50" r="40" {...stroke} strokeWidth={4} />
      <path
        d="M50 50 C 40 30, 55 18, 62 30 C 70 40, 58 48, 50 50 M50 50 C 60 62, 50 78, 40 70 C 32 62, 42 54, 50 50"
        {...stroke}
        strokeWidth={4}
      />
    </S>
  )
}

/** Bebedouro: quadrado com jato. */
function Bebedouro({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="18" y="18" width="64" height="64" rx="8" {...stroke} />
      <path d="M50 32 v14 M42 46 h16 l-8 18 z" {...stroke} strokeWidth={4} strokeLinejoin="round" />
    </S>
  )
}

/** Divisória: barra fina com travessas. */
function Divisoria({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="40" width="84" height="20" rx="3" {...stroke} />
      <line x1="28" y1="40" x2="28" y2="60" stroke="currentColor" strokeWidth="3" />
      <line x1="50" y1="40" x2="50" y2="60" stroke="currentColor" strokeWidth="3" />
      <line x1="72" y1="40" x2="72" y2="60" stroke="currentColor" strokeWidth="3" />
    </S>
  )
}

/** Porta: folha com arco de abertura (vista de planta). */
function Porta({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M6 50 h88" stroke="currentColor" strokeWidth={7} />
      <path d="M50 50 v-40 a40 40 0 0 1 40 40" {...stroke} strokeWidth={4} strokeDasharray="6 5" />
      <rect x="48" y="46" width="4" height="42" fill="currentColor" />
    </S>
  )
}

/** Porta dupla: duas folhas com arcos opostos. */
function PortaDupla({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M6 50 h88" stroke="currentColor" strokeWidth={7} />
      <path d="M50 50 V10 a40 40 0 0 1 40 40" {...stroke} strokeWidth={4} strokeDasharray="6 5" />
      <path d="M50 50 V90 a40 40 0 0 0 -40 -40" {...stroke} strokeWidth={4} strokeDasharray="6 5" />
      <rect x="48" y="8" width="4" height="40" fill="currentColor" />
      <rect x="48" y="52" width="4" height="40" fill="currentColor" />
    </S>
  )
}

/** Janela: parede com vidro (duas linhas paralelas). */
function Janela({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="4" y="38" width="92" height="24" rx="3" {...stroke} strokeWidth={5} />
      <line x1="4" y1="50" x2="96" y2="50" stroke="currentColor" strokeWidth={2} opacity={0.5} />
    </S>
  )
}

/** Sofá: encosto + assento com braços, vista de cima. */
function Sofa({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="26" width="84" height="52" rx="10" {...stroke} />
      <line x1="8" y1="44" x2="92" y2="44" stroke="currentColor" strokeWidth={2.5} opacity={0.6} />
      <line x1="34" y1="44" x2="34" y2="78" stroke="currentColor" strokeWidth={2.5} opacity={0.6} />
      <line x1="66" y1="44" x2="66" y2="78" stroke="currentColor" strokeWidth={2.5} opacity={0.6} />
    </S>
  )
}

/** Poltrona: assento quadrado com braços. */
function Poltrona({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="14" y="20" width="72" height="62" rx="10" {...stroke} />
      <rect x="28" y="38" width="44" height="30" rx="6" {...stroke} strokeWidth={3.5} />
    </S>
  )
}

/** TV / painel: barra fina com suporte. */
function Televisao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="4" y="34" width="92" height="20" rx="4" {...stroke} strokeWidth={5} />
      <line x1="30" y1="54" x2="30" y2="70" stroke="currentColor" strokeWidth={3} />
      <line x1="70" y1="54" x2="70" y2="70" stroke="currentColor" strokeWidth={3} />
      <line x1="30" y1="70" x2="70" y2="70" stroke="currentColor" strokeWidth={3} />
    </S>
  )
}

/** Estação em L: dois retângulos em L com cadeira. */
function EstacaoL({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M10 10 h52 v34 h28 v46 h-80 z" {...stroke} strokeLinejoin="round" />
      <path d="M10 44 h28" stroke="currentColor" strokeWidth={2.5} opacity={0.5} />
      <rect x="36" y="58" width="26" height="26" rx="5" {...stroke} strokeWidth={4} />
    </S>
  )
}

/** Pia de copa: bancada com cuba e torneira. */
function PiaCopa({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="6" y="18" width="88" height="64" rx="6" {...stroke} />
      <rect x="22" y="36" width="56" height="34" rx="8" {...stroke} strokeWidth={4} />
      <circle cx="50" cy="28" r="4" fill="currentColor" />
      <path d="M42 28 h16" stroke="currentColor" strokeWidth={3} />
    </S>
  )
}

/** Geladeira: quadrado com porta e puxador. */
function Geladeira({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="16" y="10" width="68" height="80" rx="8" {...stroke} />
      <line x1="16" y1="42" x2="84" y2="42" stroke="currentColor" strokeWidth={3} />
      <line
        x1="70"
        y1="22"
        x2="70"
        y2="32"
        stroke="currentColor"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <line
        x1="70"
        y1="52"
        x2="70"
        y2="66"
        stroke="currentColor"
        strokeWidth={4}
        strokeLinecap="round"
      />
    </S>
  )
}

/** Micro-ondas: quadrado com "janela". */
function MicroOndas({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="10" y="20" width="80" height="60" rx="6" {...stroke} />
      <rect x="20" y="32" width="42" height="36" rx="3" {...stroke} strokeWidth={4} />
      <rect x="68" y="32" width="14" height="16" rx="3" fill="currentColor" opacity={0.35} />
    </S>
  )
}

/** Impressora: corpo com bandeja de papel. */
function Impressora({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="14" y="30" width="72" height="44" rx="6" {...stroke} />
      <path d="M30 30 V14 h40 v16" {...stroke} strokeWidth={4} strokeLinejoin="round" />
      <rect x="30" y="52" width="40" height="12" rx="2" fill="currentColor" opacity={0.3} />
    </S>
  )
}

/** Estante / prateleira: retângulo com divisões. */
function Estante({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="24" width="84" height="52" rx="4" {...stroke} />
      <line x1="36" y1="24" x2="36" y2="76" stroke="currentColor" strokeWidth={3} />
      <line x1="64" y1="24" x2="64" y2="76" stroke="currentColor" strokeWidth={3} />
    </S>
  )
}

/** Mesa redonda: círculo com cadeiras em volta. */
function MesaRedonda({ className }: ShapeProps) {
  return (
    <S className={className}>
      <circle cx="50" cy="50" r="34" {...stroke} />
      <circle
        cx="50"
        cy="50"
        r="12"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.4"
        fill="none"
      />
      <rect x="14" y="4" width="16" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="70" y="4" width="16" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="14" y="84" width="16" height="12" rx="4" {...stroke} strokeWidth={4} />
      <rect x="70" y="84" width="16" height="12" rx="4" {...stroke} strokeWidth={4} />
    </S>
  )
}

/** Mesa quadrada: quadrado com pés marcados. */
function MesaQuadrada({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="16" y="16" width="68" height="68" rx="4" {...stroke} />
      <rect
        x="28"
        y="28"
        width="44"
        height="44"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.4"
        fill="none"
      />
    </S>
  )
}

/** Mesa alta (bistrô): círculo pequeno com marca de coluna central. */
function MesaBistro({ className }: ShapeProps) {
  return (
    <S className={className}>
      <circle cx="50" cy="50" r="32" {...stroke} />
      <circle cx="50" cy="50" r="6" fill="currentColor" opacity="0.5" />
      <line x1="50" y1="18" x2="50" y2="30" stroke="currentColor" strokeWidth="2" opacity="0.5" />
    </S>
  )
}

/** Cadeira de escritório: assento com braços e base de rodízios. */
function CadeiraEscritorio({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="26" y="30" width="48" height="44" rx="8" {...stroke} />
      <path d="M30 30 v-14 h40 v14" {...stroke} strokeLinejoin="round" />
      <line x1="14" y1="38" x2="14" y2="62" {...stroke} strokeWidth={4} />
      <line x1="86" y1="38" x2="86" y2="62" {...stroke} strokeWidth={4} />
      <circle cx="26" cy="82" r="5" fill="currentColor" opacity="0.6" />
      <circle cx="74" cy="82" r="5" fill="currentColor" opacity="0.6" />
      <circle cx="50" cy="86" r="5" fill="currentColor" opacity="0.6" />
    </S>
  )
}

/** Banqueta alta: assento redondo com base de coluna. */
function Banqueta({ className }: ShapeProps) {
  return (
    <S className={className}>
      <circle cx="50" cy="38" r="22" {...stroke} />
      <line x1="50" y1="60" x2="50" y2="80" stroke="currentColor" strokeWidth="4" />
      <path d="M28 86 a22 8 0 0 0 44 0" {...stroke} strokeWidth={4} />
    </S>
  )
}

/** Cadeira estofada: assento largo com capitonê. */
function CadeiraEstofada({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="18" y="30" width="64" height="56" rx="12" {...stroke} />
      <path d="M26 30 v-12 h48 v12" {...stroke} strokeLinejoin="round" />
      <circle cx="38" cy="54" r="4" fill="currentColor" opacity="0.4" />
      <circle cx="62" cy="54" r="4" fill="currentColor" opacity="0.4" />
    </S>
  )
}

/** Placa de sinalização: losango com ponto. */
function Placa({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M50 8 L92 50 L50 92 L8 50 Z" {...stroke} strokeWidth={5} strokeLinejoin="round" />
      <circle cx="50" cy="50" r="10" fill="currentColor" opacity={0.4} />
    </S>
  )
}

/** Saída de emergência: retângulo com seta. */
function SaidaEmergencia({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="4" y="26" width="92" height="48" rx="8" {...stroke} strokeWidth={5} />
      <path
        d="M24 50 h40 m-12 -14 l14 14 l-14 14"
        {...stroke}
        strokeWidth={6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </S>
  )
}

export const VISTA_PRO_SHAPES: Record<string, (p: ShapeProps) => ReactNode> = {
  mesa: Mesa,
  cadeira: Cadeira,
  mesa_redonda: MesaRedonda,
  mesa_quadrada: MesaQuadrada,
  mesa_bistro: MesaBistro,
  cadeira_escritorio: CadeiraEscritorio,
  banqueta: Banqueta,
  cadeira_estofada: CadeiraEstofada,
  estacao: Estacao,
  estacao_l: EstacaoL,
  sofa: Sofa,
  poltrona: Poltrona,
  televisao: Televisao,
  mesa_reuniao: MesaReuniao,
  mesa_reuniao_grande: MesaReuniaoGrande,
  cadeira_reuniao: CadeiraReuniao,
  vaso: Vaso,
  pia: Pia,
  mictorio: Mictorio,
  box: Box,
  balcao: Balcao,
  armario: Armario,
  estante: Estante,
  planta: Planta,
  bebedouro: Bebedouro,
  divisoria: Divisoria,
  porta: Porta,
  porta_dupla: PortaDupla,
  janela: Janela,
  pia_copa: PiaCopa,
  geladeira: Geladeira,
  micro_ondas: MicroOndas,
  impressora: Impressora,
  placa: Placa,
  saida_emergencia: SaidaEmergencia,
}
