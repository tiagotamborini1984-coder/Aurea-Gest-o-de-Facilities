// Toolbar do editor do Vista Pro: voltar, salvar/descartar, upload de fundo,
// modo desenhar paredes, espessura, snap, zoom/pan, unidade de medida,
// edição da parede selecionada (comprimento + excluir) e ver em 3D.
import { useRef } from 'react'
import {
  ArrowLeft,
  Save,
  Undo2,
  ImagePlus,
  Trash,
  PencilRuler,
  Magnet,
  ZoomIn,
  ZoomOut,
  Maximize,
  Loader2,
  Box,
  Ruler,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { VistaProItem, VistaProWall } from './vista-pro-model'
import { VISTA_PRO_CORES_ITEM } from './vista-pro-model'
import { VistaProAcabamentos } from './VistaProAcabamentos'
import { materiaisParaKind, materialDoItem, type MaterialItem } from './vista-pro-materiais'
import type { MaterialPiso, MaterialParede } from './vista-pro-materiais'

interface Props {
  nome: string
  podeEditar: boolean
  sujo: boolean
  salvando: boolean
  enviandoFundo: boolean
  temFundo: boolean
  snap: boolean
  espessura: number
  desenhando: boolean
  zoom: number
  unidade: 'm' | 'cm'
  paredeSelecionada: VistaProWall | null
  comprimentoParede: number
  temItens: boolean
  onSnap: (v: boolean) => void
  onEspessura: (v: number) => void
  onDesenharParede: () => void
  onZoom: (z: number) => void
  onPanReset: () => void
  onSalvar: () => void
  onDescartar: () => void
  onVoltar: () => void
  onEnviarFundo: (f: File) => void
  onRemoverFundo: () => void
  onUnidade: (u: 'm' | 'cm') => void
  onComprimentoParede: (cm: number) => void
  onExcluirParede: () => void
  onVer3D: () => void
  itemSelecionado: VistaProItem | null
  onCorItem: (cor: string | null) => void
  onMaterialItem: (m: MaterialItem | null) => void
  piso: MaterialPiso
  parede: MaterialParede
  corParede?: string
  onAcabamentos: (p: {
    piso: MaterialPiso
    paredes: { material: MaterialParede; cor?: string }
  }) => void
  podeAcabamentos: boolean
}

const ZOOM_MIN = 0.2
const ZOOM_MAX = 4

export function VistaProToolbar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b bg-white px-3 py-2">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Voltar para a lista de plantas"
        onClick={p.onVoltar}
      >
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <span className="mr-2 max-w-[180px] truncate text-sm font-medium">{p.nome}</span>

      {p.podeEditar && (
        <>
          <Button size="sm" onClick={p.onSalvar} disabled={!p.sujo || p.salvando}>
            {p.salvando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Salvar
          </Button>
          <Button variant="outline" size="sm" onClick={p.onDescartar} disabled={!p.sujo}>
            <Undo2 className="mr-2 h-4 w-4" /> Descartar
          </Button>

          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            id="vista-pro-fundo-input"
            aria-label="Enviar imagem de fundo da planta"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) p.onEnviarFundo(f)
              e.target.value = ''
            }}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={p.enviandoFundo}
          >
            {p.enviandoFundo ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="mr-2 h-4 w-4" />
            )}
            {p.temFundo ? 'Trocar fundo' : 'Fundo (imagem)'}
          </Button>
          {p.temFundo && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remover imagem de fundo"
              onClick={p.onRemoverFundo}
            >
              <Trash className="h-4 w-4" />
            </Button>
          )}

          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

          <Button
            variant={p.desenhando ? 'default' : 'outline'}
            size="sm"
            onClick={p.onDesenharParede}
            aria-pressed={p.desenhando}
          >
            <PencilRuler className="mr-2 h-4 w-4" />
            {p.desenhando ? 'Paredes: ON' : 'Desenhar paredes'}
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            Espessura
            <Input
              type="number"
              min={5}
              max={60}
              value={p.espessura}
              onChange={(e) => p.onEspessura(Number(e.target.value) || 15)}
              className="h-8 w-16"
              aria-label="Espessura da parede (cm)"
            />
          </label>

          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

          <Button
            variant={p.snap ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => p.onSnap(!p.snap)}
            aria-pressed={p.snap}
            aria-label="Snap na grade"
          >
            <Magnet className="mr-2 h-4 w-4" /> Snap
          </Button>

          {/* unidade de medida: m é a escala real do canvas (1 unidade = 1 cm) */}
          <div
            className="flex items-center gap-1 rounded-md border p-0.5"
            role="group"
            aria-label="Unidade de medida"
          >
            <Ruler className="ml-1 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            {(['m', 'cm'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => p.onUnidade(u)}
                aria-pressed={p.unidade === u}
                className={`rounded px-2 py-0.5 text-xs ${
                  p.unidade === u ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          {/* painel da parede selecionada: comprimento editável + excluir */}
          {p.paredeSelecionada && (
            <>
              <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
              <label className="flex items-center gap-1.5 rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-900">
                Comprimento da parede
                <Input
                  type="number"
                  min={10}
                  step={p.unidade === 'm' ? 0.1 : 1}
                  value={
                    p.unidade === 'm'
                      ? +(p.comprimentoParede / 100).toFixed(2)
                      : Math.round(p.comprimentoParede)
                  }
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (!Number.isFinite(v) || v <= 0) return
                    p.onComprimentoParede(p.unidade === 'm' ? v * 100 : v)
                  }}
                  className="h-7 w-20"
                  aria-label="Comprimento da parede selecionada"
                />
              </label>
              <Button
                variant="destructive"
                size="sm"
                onClick={p.onExcluirParede}
                aria-label="Excluir parede selecionada"
              >
                <Trash className="mr-2 h-4 w-4" /> Excluir parede
              </Button>
            </>
          )}
        </>
      )}

      {/* painel do item selecionado: cor (paleta + livre) */}
      {p.itemSelecionado && (
        <>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <div
            className="flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1"
            role="group"
            aria-label="Cor do item selecionado"
          >
            <span className="text-xs text-muted-foreground">Cor</span>
            {VISTA_PRO_CORES_ITEM.map((c) => (
              <button
                key={c.valor}
                type="button"
                aria-label={`Cor ${c.nome}`}
                aria-pressed={p.itemSelecionado!.cor === c.valor}
                onClick={() => p.onCorItem(c.valor)}
                className={`h-5 w-5 rounded-full border-2 ${
                  p.itemSelecionado!.cor === c.valor ? 'border-foreground' : 'border-transparent'
                }`}
                style={{ backgroundColor: c.valor }}
              />
            ))}
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="sr-only">Cor livre do item</span>
              <input
                type="color"
                value={p.itemSelecionado.cor ?? '#64748b'}
                onChange={(e) => p.onCorItem(e.target.value)}
                className="h-5 w-7 cursor-pointer rounded border"
                aria-label="Cor personalizada do item"
              />
            </label>
            {p.itemSelecionado.cor && (
              <button
                type="button"
                onClick={() => p.onCorItem(null)}
                className="text-xs text-muted-foreground underline"
              >
                padrão
              </button>
            )}
          </div>

          {/* seletor de material do item selecionado (porta/janela etc.) */}
          <div
            className="flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1"
            role="group"
            aria-label="Material do item selecionado"
          >
            <span className="text-xs text-muted-foreground">Material</span>
            <select
              value={materialDoItem(p.itemSelecionado)}
              onChange={(e) =>
                p.onMaterialItem(e.target.value ? (e.target.value as MaterialItem) : null)
              }
              aria-label="Material do item"
              className="h-7 rounded border bg-white px-1.5 text-xs"
            >
              <option value="">padrão</option>
              {materiaisParaKind(p.itemSelecionado.kind).map((m) => (
                <option key={m.valor} value={m.valor}>
                  {m.nome}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* acabamentos (piso/paredes): sempre acessível, sem item selecionado */}
      {p.podeAcabamentos && (
        <VistaProAcabamentos
          piso={p.piso}
          paredes={{ material: p.parede, cor: p.corParede }}
          onChange={p.onAcabamentos}
          disabled={!p.podeEditar}
        />
      )}

      <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Reduzir zoom"
        onClick={() => p.onZoom(Math.max(ZOOM_MIN, p.zoom / 1.2))}
      >
        <ZoomOut className="h-4 w-4" />
      </Button>
      <span className="w-12 text-center text-xs tabular-nums">{Math.round(p.zoom * 100)}%</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Ampliar zoom"
        onClick={() => p.onZoom(Math.min(ZOOM_MAX, p.zoom * 1.2))}
      >
        <ZoomIn className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Recentralizar vista" onClick={p.onPanReset}>
        <Maximize className="h-4 w-4" />
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={p.onVer3D}
        disabled={!p.temItens}
        aria-label="Ver planta em 3D"
      >
        <Box className="mr-2 h-4 w-4" /> Ver em 3D
      </Button>
      {p.sujo && <span className="ml-2 text-xs font-medium text-amber-600">• não salvo</span>}
    </div>
  )
}
