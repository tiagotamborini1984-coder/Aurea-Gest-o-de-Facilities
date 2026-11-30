import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAppStore } from '@/store/AppContext'
import { useMasterData } from '@/hooks/use-master-data'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Eye, ClipboardList, Loader2, Printer } from 'lucide-react'
import { format } from 'date-fns'
import { OcsFormDialog } from './OcsFormDialog'
import type { OcsNaoConformidade } from './OcsFormDialog'
import { OcsDetailDialog } from './OcsDetailDialog'
import OcsDashboard from './OcsDashboard'
import { OcsPrintDialog } from './OcsPrint'
import type { ChecklistAnswer } from './ocs-checklist'
import type { OcsAcao } from './ocs-actions'

/** Registro completo de ocs_observacoes (forma carregada da listagem). */
export type OcsObservacao = {
  id: string
  number: number
  number_label: string | null
  client_id: string
  plant_id: string | null
  observador: string | null
  observado_name: string | null
  data_observacao: string
  turno: string | null
  local: string | null
  atividade: string | null
  respostas: ChecklistAnswer[]
  status: string
  evidencia_foto_path?: string | null
  nao_conformidade?: OcsNaoConformidade | null
  nc_task_id?: string | null
}

const STATUS_VARIANT: Record<string, string> = {
  'Em elaboração':
    'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300',
  'Em andamento':
    'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300',
  Concluída:
    'bg-green-100 text-green-800 border-green-200 dark:bg-green-500/15 dark:text-green-300',
}

export function statusOcsVariant(status: string) {
  return (
    STATUS_VARIANT[status] ||
    'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-500/15 dark:text-gray-300'
  )
}

export default function OcsObservacoes() {
  const { profile, selectedMasterClient } = useAppStore()
  const [aba, setAba] = useState<'listagem' | 'dashboard'>('listagem')
  const [filtroPlanta, setFiltroPlanta] = useState('')
  const [filtroInicio, setFiltroInicio] = useState('')
  const [filtroFim, setFiltroFim] = useState('')
  const { plants, employees, loading: masterLoading } = useMasterData()
  const { toast } = useToast()

  const [observacoes, setObservacoes] = useState<OcsObservacao[]>([])
  const [usuarios, setUsuarios] = useState<
    { id: string; name: string; authorized_plants?: string[] | null }[]
  >([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<OcsObservacao | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [acaoDialogFor, setAcaoDialogFor] = useState<OcsObservacao | null>(null)
  const [printObs, setPrintObs] = useState<OcsObservacao | null>(null)
  const [printAcoes, setPrintAcoes] = useState<OcsAcao[]>([])
  const [loadingPrintAcoes, setLoadingPrintAcoes] = useState(false)

  const [acaoDescricao, setAcaoDescricao] = useState('')
  const [acaoResponsavel, setAcaoResponsavel] = useState('')
  const [acaoPrazo, setAcaoPrazo] = useState('')
  const [acaoSaving, setAcaoSaving] = useState(false)
  const [ncTaskGerando, setNcTaskGerando] = useState(false)

  const scopedClientId =
    profile?.role === 'Master'
      ? selectedMasterClient && selectedMasterClient !== 'all'
        ? selectedMasterClient
        : null
      : profile?.client_id || null

  const carregar = useCallback(async () => {
    if (!profile) return
    if (profile.role !== 'Master' && !profile.client_id) {
      setLoading(false)
      return
    }
    setLoading(true)
    let q = supabase.from('ocs_observacoes').select('*')
    if (scopedClientId) q = q.eq('client_id', scopedClientId)
    const { data, error } = await q.order('number', { ascending: false })
    if (error) {
      toast({
        title: 'Erro ao carregar observações',
        description: error.message,
        variant: 'destructive',
      })
      setObservacoes([])
    } else {
      setObservacoes((data || []) as unknown as OcsObservacao[])
    }
    // Usuários do escopo (observador/responsável): perfis do client_id com suas
    // plantas autorizadas. authorized_plants vazio = todas as plantas do cliente
    // (mesma convenção de PainelChamados para authorized_plants de perfil).
    let uq = supabase.from('profiles').select('id, name, authorized_plants').order('name')
    if (scopedClientId) uq = uq.eq('client_id', scopedClientId)
    const { data: uData, error: uError } = await uq
    if (uError) {
      console.error(`Erro ao carregar usuários: ${uError.message}`)
      setUsuarios([])
    } else {
      setUsuarios((uData || []) as any)
    }
    setLoading(false)
  }, [profile, scopedClientId, toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const detailObs = useMemo(
    () => observacoes.find((o) => o.id === detailId) || null,
    [observacoes, detailId],
  )

  /** Carrega as ações da OCS quando o dialog de impressão abre. */
  useEffect(() => {
    if (!printObs) {
      setPrintAcoes([])
      return
    }
    let cancel = false
    setLoadingPrintAcoes(true)
    supabase
      .from('ocs_acoes')
      .select('id, ocs_id, descricao, responsavel_id, prazo, status, task_id')
      .eq('ocs_id', printObs.id)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (cancel) return
        if (error) {
          console.error(`Erro ao carregar ações para impressão: ${error.message}`)
          setPrintAcoes([])
        } else {
          setPrintAcoes((data || []) as unknown as OcsAcao[])
        }
        setLoadingPrintAcoes(false)
      })
    return () => {
      cancel = true
    }
  }, [printObs])

  /** Observações filtradas por planta e período — alimenta o dashboard.
   *  Planta vazia = todas as autorizadas; datas vazias = sem limite. */
  const observacoesFiltradas = useMemo(() => {
    let lista = observacoes
    if (filtroPlanta) lista = lista.filter((o) => o.plant_id === filtroPlanta)
    if (filtroInicio) lista = lista.filter((o) => o.data_observacao >= filtroInicio)
    if (filtroFim) lista = lista.filter((o) => o.data_observacao <= filtroFim)
    return lista
  }, [observacoes, filtroPlanta, filtroInicio, filtroFim])

  const plantName = (id: string | null) => plants.find((p: any) => p.id === id)?.name || '—'

  /** Somente os usuários cadastrados na planta informada
   *  (authorized_plants vazio = usuário vale para todas as plantas do cliente). */
  const usuariosDaPlanta = useCallback(
    (plantId: string | null | undefined) => {
      if (!plantId) return []
      return usuarios.filter(
        (u) => !u.authorized_plants?.length || u.authorized_plants.includes(plantId),
      )
    },
    [usuarios],
  )

  const userName = (id: string | null) => {
    if (!id) return '—'
    if (id === profile?.id) return profile?.name || 'Você'
    return (
      usuarios.find((u: any) => u.id === id)?.name ||
      employees.find((e: any) => e.id === id)?.name ||
      '—'
    )
  }

  async function salvarRespostas(respostas: ChecklistAnswer[], campos: any, targetId?: string) {
    const evidenciaAnterior = targetId
      ? observacoes.find((o) => o.id === targetId)?.evidencia_foto_path || null
      : null
    // Colunas novas (nao_conformidade) podem não constar nos tipos gerados —
    // payload tipado como Record<string, any> e cast `as any` no insert/update.
    const payload: Record<string, any> = {
      observador: campos.observador || profile?.id || null,
      data_observacao: campos.data_observacao,
      turno: campos.turno || null,
      local: campos.local || null,
      atividade: campos.atividade || null,
      observado_name: campos.observado_name || null,
      respostas,
      status: campos.status || 'Em elaboração',
      nao_conformidade: campos.nao_conformidade || null,
    }
    let novoId = targetId
    if (targetId) {
      const { error } = await supabase
        .from('ocs_observacoes')
        .update(payload as any)
        .eq('id', targetId)
      if (error) throw error
    } else {
      if (!scopedClientId) throw new Error('Selecione uma empresa no topo antes de criar a OCS.')
      const { data, error } = await supabase
        .from('ocs_observacoes')
        .insert({
          ...payload,
          client_id: scopedClientId,
          plant_id: campos.plant_id || null,
          // Placeholder obrigatório (coluna NOT NULL): o trigger set_ocs_number
          // substitui qualquer valor <= 0 pelo sequencial real do cliente.
          number: 0,
          // evidencia_foto_path é gravado após o upload, fora deste insert.
        } as any)
        .select('id')
        .single()
      if (error) throw error
      novoId = data.id
    }

    // Foto de evidência: upload APÓS a observação existir (pasta = ocs_id).
    // Ao remover no formulário, o objeto antigo sai do bucket.
    if (novoId) {
      if (campos.fotoFile) {
        const { uploadEvidencia } = await import('@/lib/ocs-attachment')
        const path = await uploadEvidencia(novoId, campos.fotoFile)
        const { error: fotoError } = await supabase
          .from('ocs_observacoes')
          // Coluna nova ainda não presente nos tipos gerados — cast seguro.
          .update({ evidencia_foto_path: path } as any)
          .eq('id', novoId)
        if (fotoError) throw fotoError
      } else if (evidenciaAnterior && !campos.fotoMantida) {
        const { removerEvidencia } = await import('@/lib/ocs-attachment')
        await removerEvidencia(evidenciaAnterior)
        const { error: fotoError } = await supabase
          .from('ocs_observacoes')
          .update({ evidencia_foto_path: null } as any)
          .eq('id', novoId)
        if (fotoError) throw fotoError
      }
    }
    await carregar()
  }

  /** Gera a Tarefa de Não Conformidade a partir da NC apontada na OCS. */
  async function gerarTarefaNc(o: OcsObservacao) {
    const nc = o.nao_conformidade
    if (!nc?.responsavel_id) {
      toast({
        title: 'Não conformidade sem responsável',
        description:
          'Edite a observação e aponte o responsável pela resolução antes de abrir a tarefa.',
        variant: 'destructive',
      })
      return
    }
    if (!o.client_id) {
      toast({
        title: 'Empresa não identificada',
        description: 'Não foi possível determinar a empresa da OCS para gerar a tarefa.',
        variant: 'destructive',
      })
      return
    }
    setNcTaskGerando(true)
    try {
      const { gerarTarefaNaoConformidade } = await import('./ocs-actions')
      await gerarTarefaNaoConformidade({
        ocs_id: o.id,
        client_id: o.client_id,
        plant_id: o.plant_id,
        number_label: o.number_label || `#${o.number}`,
        item: nc.item,
        categoria: nc.categoria,
        descricao: nc.observacao,
        responsavel_id: nc.responsavel_id,
        prazo: nc.prazo,
        requester_id: profile?.id || nc.responsavel_id,
      })
      toast({
        title: 'Tarefa de não conformidade gerada!',
        description:
          'A tarefa foi aberta no Gestão de Tarefas com o responsável e o SLA apontados. O solicitante pode Aprovar/Reprovar na tela da tarefa.',
        className: 'bg-green-50 text-green-900 border-green-200',
      })
      await carregar()
    } catch (err: any) {
      toast({
        title: 'Erro ao gerar a tarefa de não conformidade',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setNcTaskGerando(false)
    }
  }

  async function criarAcao() {
    if (!acaoDialogFor) return
    if (!acaoDescricao.trim() || !acaoResponsavel) {
      toast({
        title: 'Preencha os campos obrigatórios',
        description: 'Descrição e responsável são obrigatórios.',
        variant: 'destructive',
      })
      return
    }
    setAcaoSaving(true)
    try {
      const { criarAcaoComTarefa } = await import('./ocs-actions')
      await criarAcaoComTarefa({
        ocs_id: acaoDialogFor.id,
        client_id: acaoDialogFor.client_id,
        plant_id: acaoDialogFor.plant_id,
        number_label: acaoDialogFor.number_label || `#${acaoDialogFor.number}`,
        titulo: acaoDescricao.trim(),
        descricao: acaoDescricao.trim(),
        responsavel_id: acaoResponsavel,
        prazo: acaoPrazo || null,
        requester_id: profile?.id || acaoResponsavel,
      })
      toast({
        title: 'Ação criada!',
        description:
          'A tarefa do tipo "Observação de Segurança" foi gerada para o responsável executar.',
        className: 'bg-green-50 text-green-900 border-green-200',
      })
      setAcaoDialogFor(null)
      setAcaoDescricao('')
      setAcaoResponsavel('')
      setAcaoPrazo('')
    } catch (err: any) {
      toast({
        title: 'Erro ao criar ação',
        description: err.message,
        variant: 'destructive',
      })
    } finally {
      setAcaoSaving(false)
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-graphite">
            OCS - Observação Comportamental de Segurança
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Registre observações de campo com o checklist do Cartão de Observação (COC) e gere ações
            com responsável e prazo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tabs value={aba} onValueChange={(v) => setAba(v as 'listagem' | 'dashboard')}>
            <TabsList>
              <TabsTrigger value="listagem">Listagem</TabsTrigger>
              <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            </TabsList>
          </Tabs>
          {aba === 'listagem' && (
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="w-4 h-4 mr-2" />
              Nova Observação
            </Button>
          )}
        </div>
      </div>

      {aba === 'dashboard' ? (
        <OcsDashboard
          plants={plants}
          plantId={filtroPlanta}
          onPlantChange={setFiltroPlanta}
          dataInicio={filtroInicio}
          dataFim={filtroFim}
          onDataInicioChange={setFiltroInicio}
          onDataFimChange={setFiltroFim}
          observacoes={observacoesFiltradas}
          loading={loading || masterLoading}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="w-5 h-5 text-brand" />
              Observações registradas
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading || masterLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : observacoes.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                Nenhuma observação registrada ainda. Clique em "Nova Observação" para começar.
              </p>
            ) : (
              <div className="overflow-x-auto -mx-2">
                <table className="w-full text-sm min-w-[720px]">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 px-2 font-medium">Número</th>
                      <th className="py-2 px-2 font-medium">Data</th>
                      <th className="py-2 px-2 font-medium">Turno</th>
                      <th className="py-2 px-2 font-medium">Local</th>
                      <th className="py-2 px-2 font-medium">Observador</th>
                      <th className="py-2 px-2 font-medium">Status</th>
                      <th className="py-2 px-2 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {observacoes.map((o) => (
                      <tr key={o.id} className="border-b last:border-0 hover:bg-muted/40">
                        <td className="py-2.5 px-2 font-semibold whitespace-nowrap">
                          {o.number_label || `#${o.number}`}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {o.data_observacao
                            ? format(new Date(`${o.data_observacao}T12:00:00`), 'dd/MM/yyyy')
                            : '—'}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">{o.turno || '—'}</td>
                        <td className="py-2.5 px-2">{o.local || '—'}</td>
                        <td className="py-2.5 px-2">{userName(o.observador)}</td>
                        <td className="py-2.5 px-2">
                          <Badge
                            variant="outline"
                            className={cn('border', statusOcsVariant(o.status))}
                          >
                            {o.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-2 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDetailId(o.id)}
                            aria-label={`Ver detalhes da observação ${o.number_label || o.number}`}
                          >
                            <Eye className="w-4 h-4 mr-1" />
                            Detalhes
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setPrintObs(o)}
                            aria-label={`Imprimir a observação ${o.number_label || o.number}`}
                          >
                            <Printer className="w-4 h-4 mr-1" />
                            Imprimir
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <OcsFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        plants={plants}
        usuarios={usuarios}
        currentUserId={profile?.id || null}
        onSave={salvarRespostas}
      />

      <OcsDetailDialog
        observacao={detailObs}
        usuarios={usuarios}
        onClose={() => setDetailId(null)}
        onEdit={(o) => {
          setDetailId(null)
          setEditing(o)
          setFormOpen(true)
        }}
        onNovaAcao={(o) => setAcaoDialogFor(o)}
        onPrint={(o) => setPrintObs(o)}
        onGerarTarefaNC={gerarTarefaNc}
        ncTaskGerando={ncTaskGerando}
      />

      {/* Dialog de impressão do Cartão de Observação completo */}
      <OcsPrintDialog
        open={!!printObs}
        onOpenChange={(open) => !open && setPrintObs(null)}
        observacao={printObs}
        acoes={printAcoes}
        loading={loadingPrintAcoes}
        plantas={plants}
        usuarios={usuarios}
      />

      {/* Dialog de criação de ação */}
      <Dialog open={!!acaoDialogFor} onOpenChange={(open) => !open && setAcaoDialogFor(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nova Ação da OCS {acaoDialogFor?.number_label || ''}</DialogTitle>
            <DialogDescription>
              A ação gera automaticamente uma Tarefa do tipo "Observação de Segurança" para o
              responsável executar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="acao-descricao">Descrição da ação *</Label>
              <Textarea
                id="acao-descricao"
                value={acaoDescricao}
                onChange={(e) => setAcaoDescricao(e.target.value)}
                placeholder="Descreva o que deve ser feito para corrigir/atender a observação"
                rows={3}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="acao-responsavel">Responsável *</Label>
                <Select value={acaoResponsavel} onValueChange={setAcaoResponsavel}>
                  <SelectTrigger id="acao-responsavel">
                    <SelectValue
                      placeholder={
                        acaoDialogFor?.plant_id
                          ? 'Selecione o responsável'
                          : 'OCS sem unidade — cadastre a unidade na observação'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {usuariosDaPlanta(acaoDialogFor?.plant_id).map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Somente usuários cadastrados na unidade da observação.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acao-prazo">Prazo</Label>
                <Input
                  id="acao-prazo"
                  type="date"
                  value={acaoPrazo}
                  onChange={(e) => setAcaoPrazo(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setAcaoDialogFor(null)}
                disabled={acaoSaving}
              >
                Cancelar
              </Button>
              <Button onClick={criarAcao} disabled={acaoSaving}>
                {acaoSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Criar ação e gerar tarefa
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
