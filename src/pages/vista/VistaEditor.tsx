import { useEffect, useRef, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  criarUrlAssinada,
  listarItens,
  salvarItens,
  type VistaAmbiente,
  type VistaItem,
} from '@/services/vista-ambientes'
import { VistaItemLayer, aplicarDrag, type DragMode } from './VistaItemLayer'
import { VistaImpressao } from './VistaImpressao'
import type { VistaItemBiblioteca } from '@/services/vista-ambientes'

/**
 * Editor do ambiente (beta Aurea Vista): foto de fundo + camada de itens
 * arrastáveis. Salva o layout inteiro (percentuais) no supabase.
 */

interface VistaEditorProps {
  ambiente: VistaAmbiente
  biblioteca: VistaItemBiblioteca[]
  plantaNome?: string | null
  onVoltar: () => void
  onSalvo?: () => void
}

const CORES = [
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0d9488',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#78716c',
  '#334155',
]

const novoIdLocal = (): string => `local-${Math.random().toString(36).slice(2)}`

export function VistaEditor({
  ambiente,
  biblioteca,
  plantaNome = null,
  onVoltar,
  onSalvo,
}: VistaEditorProps) {
  const { toast } = useToast()
  const [itens, setItens] = useState<VistaItem[]>([])
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null)
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [sujo, setSujo] = useState(false)
  const fotoRef = useRef<HTMLDivElement>(null)
  const [fotoDim, setFotoDim] = useState({ w: 0, h: 0 })
  const [previaAberta, setPreviaAberta] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const dragRef = useRef<{
    mode: Exclude<DragMode, null>
    id: string
    startPointer: { x: number; y: number }
    startItem: VistaItem
  } | null>(null)

  useEffect(() => {
    let ativo = true
    criarUrlAssinada(ambiente.foto_path).then((url) => {
      if (ativo && url) setFotoUrl(url)
    })
    // Itens existentes: o layout salvo anteriormente volta ao reabrir o editor.
    listarItens(ambiente.id)
      .then((salvos) => {
        if (ativo) setItens(salvos)
      })
      .catch((e) => console.error('[vista] erro ao carregar itens do ambiente:', e))
    return () => {
      ativo = false
    }
  }, [ambiente.foto_path])

  // ------------------------- interação de arrastar -------------------------
  const comecarDrag = useCallback(
    (e: React.PointerEvent, id: string, mode: Exclude<DragMode, null>) => {
      const alvo = itens.find((i) => i.id === id)
      if (!alvo) return
      e.preventDefault()
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
      dragRef.current = {
        mode,
        id,
        startPointer: { x: e.clientX, y: e.clientY },
        startItem: { ...alvo },
      }
      setSelecionadoId(id)
      setArrastando(true)
    },
    [itens],
  )

  // O efeito é rearmado por `arrastando` (não por itens.length === 0, que não
  // muda ao iniciar o drag): enquanto arrastando=true, os listeners de janela
  // ficam ativos; ao soltar, são removidos.
  useEffect(() => {
    if (!arrastando) return
    const mover = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      const rect = fotoRef.current?.getBoundingClientRect() ?? null
      const w = rect?.width || fotoDim.w
      const h = rect?.height || fotoDim.h
      const patch = aplicarDrag(
        d.startItem,
        d.mode,
        d.startPointer,
        { x: e.clientX, y: e.clientY },
        d.startItem,
        w,
        h,
        rect,
      )
      setItens((prev) => prev.map((i) => (i.id === d.id ? { ...i, ...patch } : i)))
      setSujo(true)
    }
    const soltar = () => {
      dragRef.current = null
      setArrastando(false)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
    return () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
    }
  }, [arrastando, fotoDim.w, fotoDim.h])

  // ------------------------- itens: CRUD local -------------------------
  const adicionarDaBiblioteca = (b: VistaItemBiblioteca) => {
    const item: VistaItem = {
      id: novoIdLocal(),
      ambiente_id: ambiente.id,
      client_id: ambiente.client_id,
      tipo_item: b.tipo_item,
      rotulo: b.rotulo,
      cor: b.cor,
      forma: b.forma,
      x: 30 + Math.random() * 40,
      y: 30 + Math.random() * 40,
      largura: b.forma === 'circulo' ? 8 : 14,
      altura: b.forma === 'circulo' ? 8 : 9,
      rotacao: 0,
    }
    setItens((prev) => [...prev, item])
    setSelecionadoId(item.id)
    setSujo(true)
  }

  const atualizarSelecionado = (patch: Partial<VistaItem>) => {
    if (!selecionadoId) return
    setItens((prev) => prev.map((i) => (i.id === selecionadoId ? { ...i, ...patch } : i)))
    setSujo(true)
  }

  const removerSelecionado = () => {
    if (!selecionadoId) return
    setItens((prev) => prev.filter((i) => i.id !== selecionadoId))
    setSelecionadoId(null)
    setSujo(true)
  }

  // ------------------------- salvar -------------------------
  const salvar = useCallback(async () => {
    setSalvando(true)
    try {
      await salvarItens(
        { id: ambiente.id, client_id: ambiente.client_id },
        itens.map(({ id: _id, ambiente_id: _a, client_id: _c, ...resto }) => resto),
      )
      setSujo(false)
      // Recarrega para os ids do servidor substituírem os ids locais
      // (simples e sem divergência).
      const recarregados = await listarItens(ambiente.id)
      if (recarregados.length > 0) setItens(recarregados)
      toast({ title: 'Layout salvo', description: `Ambiente “${ambiente.nome}” atualizado.` })
      onSalvo?.()
    } catch (e) {
      console.error('[vista] erro ao salvar layout:', e)
      toast({
        title: 'Erro ao salvar',
        description: 'Não foi possível salvar o layout. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }, [ambiente.id, ambiente.nome, itens, toast, onSalvo])

  // ------------------------- teclado -------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selecionadoId) return
      const alvo = e.target as HTMLElement
      if (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA') return
      const passo = e.shiftKey ? 2 : 0.5
      const sel = itens.find((i) => i.id === selecionadoId)
      if (!sel) return
      if (e.key === 'ArrowLeft') atualizarSelecionado({ x: Math.max(0, sel.x - passo) })
      else if (e.key === 'ArrowRight') atualizarSelecionado({ x: Math.min(100, sel.x + passo) })
      else if (e.key === 'ArrowUp') atualizarSelecionado({ y: Math.max(0, sel.y - passo) })
      else if (e.key === 'ArrowDown') atualizarSelecionado({ y: Math.min(100, sel.y + passo) })
      else if (e.key === 'Delete' || e.key === 'Backspace') removerSelecionado()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // sem array de deps: lê estado atual a cada render, listeners baratos

  const selecionado = itens.find((i) => i.id === selecionadoId) || null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar}>
          ← Voltar
        </Button>
        <h2 className="text-lg font-semibold">{ambiente.nome}</h2>
        {sujo && (
          <span className="text-xs text-amber-600 dark:text-amber-400">alterações não salvas</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {/* Abre a PRÉ-VISUALIZAÇÃO (VistaImpressao): só ela monta o
              .vista-print-root que o CSS de impressão sabe renderizar sozinho. */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreviaAberta(true)}
            disabled={salvando}
          >
            Imprimir / PDF
          </Button>
          <Button size="sm" onClick={salvar} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar layout'}
          </Button>
        </div>
      </div>

      {previaAberta && (
        <VistaImpressao
          fotoPath={ambiente.foto_path}
          nome={ambiente.nome}
          plantaNome={plantaNome}
          itens={itens}
          onFechar={() => setPreviaAberta(false)}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        {/* Canvas: foto + itens */}
        <div
          ref={fotoRef}
          className="relative w-full overflow-hidden rounded-lg border bg-slate-100 dark:bg-slate-900"
          style={{ aspectRatio: fotoDim.w && fotoDim.h ? `${fotoDim.w} / ${fotoDim.h}` : '4 / 3' }}
          onPointerDown={() => setSelecionadoId(null)}
        >
          {fotoUrl ? (
            <img
              src={fotoUrl}
              alt={`Foto do ambiente ${ambiente.nome}`}
              className="absolute inset-0 h-full w-full object-cover"
              onLoad={(e) => {
                const img = e.currentTarget
                setFotoDim({ w: img.naturalWidth, h: img.naturalHeight })
              }}
              draggable={false}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
              Carregando foto…
            </div>
          )}
          {itens.map((item) => (
            <VistaItemLayer
              key={item.id}
              item={item}
              selecionado={item.id === selecionadoId}
              fotoW={fotoDim.w}
              fotoH={fotoDim.h}
              onPointerDown={comecarDrag}
            />
          ))}
        </div>

        {/* Sidebar: biblioteca + propriedades */}
        <div className="space-y-4">
          <div className="rounded-lg border p-3 space-y-2">
            <h3 className="text-sm font-semibold">Biblioteca de itens</h3>
            <div className="flex flex-wrap gap-1.5">
              {biblioteca.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => adicionarDaBiblioteca(b)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:bg-accent"
                >
                  <span
                    className="h-3 w-3 rounded-full inline-block"
                    style={{ backgroundColor: b.cor }}
                    aria-hidden="true"
                  />
                  {b.rotulo}
                </button>
              ))}
            </div>
          </div>

          {selecionado && (
            <div className="rounded-lg border p-3 space-y-3">
              <h3 className="text-sm font-semibold">Item selecionado</h3>
              <div className="space-y-1">
                <Label htmlFor="vista-rotulo">Rótulo</Label>
                <Input
                  id="vista-rotulo"
                  value={selecionado.rotulo}
                  onChange={(e) => atualizarSelecionado({ rotulo: e.target.value })}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label>Cor</Label>
                <div className="flex flex-wrap gap-1.5">
                  {CORES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Cor ${c}`}
                      aria-pressed={selecionado.cor === c}
                      onClick={() => atualizarSelecionado({ cor: c })}
                      className={`h-6 w-6 rounded-full border-2 ${
                        selecionado.cor === c ? 'border-foreground' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="vista-forma">Forma</Label>
                <Select
                  value={selecionado.forma}
                  onValueChange={(v) => atualizarSelecionado({ forma: v as VistaItem['forma'] })}
                >
                  <SelectTrigger id="vista-forma">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="retangulo">Retângulo</SelectItem>
                    <SelectItem value="circulo">Círculo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="vista-rotacao">Rotação ({Math.round(selecionado.rotacao)}°)</Label>
                <Slider
                  id="vista-rotacao"
                  value={[selecionado.rotacao]}
                  min={0}
                  max={359}
                  step={1}
                  onValueChange={([v]) => atualizarSelecionado({ rotacao: v })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div>
                  Tamanho: {Math.round(selecionado.largura)}% × {Math.round(selecionado.altura)}%
                </div>
                <div>
                  Posição: {Math.round(selecionado.x)}%, {Math.round(selecionado.y)}%
                </div>
              </div>
              <Button
                variant="destructive"
                size="sm"
                className="w-full"
                onClick={removerSelecionado}
              >
                Remover item
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
