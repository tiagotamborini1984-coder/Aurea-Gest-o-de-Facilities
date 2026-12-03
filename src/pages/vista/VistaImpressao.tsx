import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { criarUrlAssinada, type VistaItem } from '@/services/vista-ambientes'
import { VistaItemLayer } from './VistaItemLayer'
import { VISTA_BETA_ROUTE } from './vista-beta'

/**
 * Layout de IMPRESSÃO do ambiente (beta Aurea Vista): a foto renderiza num
 * container fixo (proporção da imagem preservada) com a camada de itens em
 * percentual — o CSS em main.css (@media print, classe vista-printing) esconde
 * todo o app e mostra só o mapa. O PDF sai do diálogo "Salvar como PDF".
 */

interface VistaImpressaoProps {
  fotoPath: string
  nome: string
  plantaNome: string | null
  itens: VistaItem[]
  onFechar: () => void
}

export function VistaImpressao({
  fotoPath,
  nome,
  plantaNome,
  itens,
  onFechar,
}: VistaImpressaoProps) {
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [razaoAspecto, setRazaoAspecto] = useState<string>('4 / 3')
  const solicitouImpressao = useRef(false)

  useEffect(() => {
    let ativo = true
    criarUrlAssinada(fotoPath).then((url) => {
      if (ativo) setFotoUrl(url)
    })
    return () => {
      ativo = false
    }
  }, [fotoPath])

  // Bloqueia o scroll do app por baixo enquanto a pré-visualização está aberta.
  useEffect(() => {
    document.body.classList.add('vista-printing')
    return () => document.body.classList.remove('vista-printing')
  }, [])

  const quandoCarregar = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    if (img.naturalWidth && img.naturalHeight) {
      setRazaoAspecto(`${img.naturalWidth} / ${img.naturalHeight}`)
    }
  }, [])

  // Portal para document.body: o CSS de impressão (body.vista-printing) esconde
  // #root inteira; renderizando fora dela a pré-visualização permanece visível
  // tanto na tela quanto no papel.
  return createPortal(
    <div
      className="vista-print-root fixed inset-0 z-[100] overflow-auto bg-white dark:bg-slate-950"
      role="dialog"
      aria-modal="true"
      aria-label={`Pré-visualização de impressão do ambiente ${nome}`}
    >
      <div className="mx-auto max-w-3xl p-6">
        <div className="fixed inset-x-0 top-0 flex items-center justify-between gap-2 border-b bg-white p-3 print:hidden dark:bg-slate-950">
          <Button variant="ghost" size="sm" onClick={onFechar}>
            ← Voltar ao editor
          </Button>
          <Button
            size="sm"
            onClick={() => {
              if (solicitouImpressao.current) return
              solicitouImpressao.current = true
              window.print()
              setTimeout(() => {
                solicitouImpressao.current = false
              }, 800)
            }}
          >
            Imprimir / Salvar PDF
          </Button>
        </div>

        <div className="mt-16">
          <header className="mb-4">
            <h1 className="text-xl font-bold">Mapeamento Visual de Ambiente</h1>
            <p className="text-sm text-muted-foreground">
              {nome}
              {plantaNome ? ` · Planta: ${plantaNome}` : ''} · Emitido em{' '}
              {new Date().toLocaleDateString('pt-BR')}
            </p>
          </header>

          <div
            className="relative w-full overflow-hidden border border-slate-300"
            style={{ aspectRatio: razaoAspecto }}
          >
            {fotoUrl ? (
              <img
                src={fotoUrl}
                alt={`Foto do ambiente ${nome}`}
                onLoad={quandoCarregar}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
                Carregando foto…
              </div>
            )}
            {itens.map((item) => (
              <VistaItemLayer
                key={item.id}
                item={item}
                selecionado={false}
                fotoW={0}
                fotoH={0}
                onPointerDown={() => {}}
              />
            ))}
          </div>

          <p className="mt-2 text-[10px] text-slate-500">Aurea Vista (beta) · {VISTA_BETA_ROUTE}</p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
