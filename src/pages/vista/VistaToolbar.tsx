import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  MousePointer2,
  Hand,
  Lasso,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize,
  Grid3X3,
  Magnet,
  Layers,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/**
 * Toolbar de design do editor Aurea Vista: modos (Selecionar, Pan, Lasso),
 * ações de edição (clonar, apagar, ordem z), undo/redo, zoom e grade.
 * Clonar e Apagar têm rótulo visível (não só ícone) para serem evidentes;
 * atalhos ficam nas dicas (tooltip).
 */

export type ModoFerramenta = 'selecionar' | 'pan' | 'lasso'

interface BotaoAcaoProps {
  icone: LucideIcon
  label: string
  atalho?: string
  onClick: () => void
  disabled?: boolean
  variante?: 'ghost' | 'outline' | 'destructive'
  /** Rótulo visível ao lado do ícone (além do tooltip). Padrão: só ícone. */
  textoVisivel?: string
}

function BotaoAcao({
  icone: Icone,
  label,
  atalho,
  onClick,
  disabled,
  variante = 'ghost',
  textoVisivel,
}: BotaoAcaoProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant={variante}
            size={textoVisivel ? 'sm' : 'icon'}
            className={textoVisivel ? 'h-8 gap-1.5 px-2' : 'h-8 w-8'}
            onClick={onClick}
            disabled={disabled}
            aria-label={textoVisivel ? undefined : label}
          >
            <Icone className="h-4 w-4" />
            {textoVisivel && <span>{textoVisivel}</span>}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <span className="font-medium">{label}</span>
          {atalho && <span className="ml-2 text-muted-foreground">({atalho})</span>}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

interface VistaToolbarProps {
  modo: ModoFerramenta
  onModo: (m: ModoFerramenta) => void
  qtdSelecionados: number
  onClonar: () => void
  onApagar: () => void
  onTrazerFrente: () => void
  onEnviarTras: () => void
  podeDesfazer: boolean
  podeRefazer: boolean
  onDesfazer: () => void
  onRefazer: () => void
  zoom: number
  onZoom: (z: number) => void
  onZoomAjustar: () => void
  grade: boolean
  onGrade: (g: boolean) => void
  snapGrade: boolean
  onSnapGrade: (s: boolean) => void
}

export function VistaToolbar({
  modo,
  onModo,
  qtdSelecionados,
  onClonar,
  onApagar,
  onTrazerFrente,
  onEnviarTras,
  podeDesfazer,
  podeRefazer,
  onDesfazer,
  onRefazer,
  zoom,
  onZoom,
  onZoomAjustar,
  grade,
  onGrade,
  snapGrade,
  onSnapGrade,
}: VistaToolbarProps) {
  const temSelecao = qtdSelecionados > 0

  const botaoModo = (m: ModoFerramenta, Icone: LucideIcon, label: string, atalho: string) => (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant={modo === m ? 'default' : 'ghost'}
            size="sm"
            className="h-8 gap-1.5"
            onClick={() => onModo(m)}
            aria-pressed={modo === m}
          >
            <Icone className="h-4 w-4" />
            <span className="hidden sm:inline">{label}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {label} <span className="ml-1 text-muted-foreground">({atalho})</span>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )

  return (
    <TooltipProvider delayDuration={300}>
      <div
        className="flex flex-wrap items-center gap-1 rounded-lg border bg-card p-1.5 shadow-sm"
        role="toolbar"
        aria-label="Ferramentas de design do ambiente"
      >
        {/* Modos */}
        {botaoModo('selecionar', MousePointer2, 'Selecionar', 'V')}
        {botaoModo('pan', Hand, 'Mover vista', 'H')}
        {botaoModo('lasso', Lasso, 'Lasso (seleção por região)', 'L')}

        <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />

        {/* Ações de edição */}
        <BotaoAcao
          icone={Copy}
          label="Clonar seleção (Ctrl+D ou Alt+arrastar o item)"
          atalho="Ctrl+D / Alt+arrastar"
          onClick={onClonar}
          disabled={!temSelecao}
          textoVisivel="Clonar"
        />
        <BotaoAcao
          icone={Trash2}
          label="Apagar seleção (tecla Delete)"
          atalho="Delete"
          onClick={onApagar}
          disabled={!temSelecao}
          variante={temSelecao ? 'destructive' : 'ghost'}
          textoVisivel="Apagar"
        />
        <BotaoAcao
          icone={ArrowUp}
          label="Trazer para frente"
          atalho="]"
          onClick={onTrazerFrente}
          disabled={!temSelecao}
        />
        <BotaoAcao
          icone={ArrowDown}
          label="Enviar para trás"
          atalho="["
          onClick={onEnviarTras}
          disabled={!temSelecao}
        />

        <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />

        {/* Undo/redo */}
        <BotaoAcao
          icone={Undo2}
          label="Desfazer"
          atalho="Ctrl+Z"
          onClick={onDesfazer}
          disabled={!podeDesfazer}
        />
        <BotaoAcao
          icone={Redo2}
          label="Refazer"
          atalho="Ctrl+Y"
          onClick={onRefazer}
          disabled={!podeRefazer}
        />

        <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />

        {/* Zoom */}
        <BotaoAcao
          icone={ZoomOut}
          label="Reduzir zoom"
          atalho="Ctrl+-"
          onClick={() => onZoom(zoom / 1.2)}
        />
        <span
          className="min-w-12 text-center text-xs tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {Math.round(zoom * 100)}%
        </span>
        <BotaoAcao
          icone={ZoomIn}
          label="Aumentar zoom"
          atalho="Ctrl++"
          onClick={() => onZoom(zoom * 1.1)}
        />
        <BotaoAcao
          icone={Maximize}
          label="Ajustar à tela"
          atalho="Ctrl+0"
          onClick={onZoomAjustar}
        />

        <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />

        {/* Grade + snap */}
        <BotaoAcao
          icone={Grid3X3}
          label={grade ? 'Ocultar grade' : 'Mostrar grade'}
          onClick={() => onGrade(!grade)}
          variante={grade ? 'outline' : 'ghost'}
        />
        <BotaoAcao
          icone={Magnet}
          label={snapGrade ? 'Snap à grade ligado' : 'Snap à grade desligado'}
          onClick={() => onSnapGrade(!snapGrade)}
          variante={snapGrade ? 'outline' : 'ghost'}
        />

        {temSelecao && (
          <span className="ml-2 flex items-center gap-1 text-xs text-muted-foreground">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {qtdSelecionados} selecionado{qtdSelecionados > 1 ? 's' : ''}
          </span>
        )}
      </div>
    </TooltipProvider>
  )
}
