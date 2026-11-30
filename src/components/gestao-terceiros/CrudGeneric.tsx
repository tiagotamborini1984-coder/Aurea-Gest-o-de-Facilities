import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Loader2, Trash2, Edit2, Search, Plus } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/store/AppContext'
import { useWindowFocusGuard } from '@/hooks/use-window-focus-guard'
import { closeLooksLegit, useCrudModalSession } from './crud-modal-session'
import { cn } from '@/lib/utils'

export type FieldDef = {
  name: string
  label: string
  type:
    | 'text'
    | 'textarea'
    | 'number'
    | 'select'
    | 'toggle'
    | 'image'
    | 'file-multi'
    | 'date'
    | 'email'
  options?: { value: string; label: string }[] | ((form: any) => { value: string; label: string }[])
  required?: boolean
  hidden?: (form: any) => boolean
  disabled?: (form: any) => boolean
  onChangeReset?: string[]
}

export type ColumnDef = {
  header: string
  accessor: string
  render?: (item: any) => React.ReactNode
}

export function CrudGeneric({
  title,
  singularName,
  subtitle,
  tableName,
  icon: Icon,
  fields,
  columns,
  fetchQuery,
  onAdd,
  onUpdate,
  onRemove,
  plantField,
  searchFields,
  groupBy,
  plants,
  canAdd,
  extraActions,
  extraFilters,
  extraFormContent,
  crudId,
}: any) {
  const { activeClient } = useAppStore()
  const [data, setData] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<any>({})
  const [formErrors, setFormErrors] = useState<Record<string, boolean>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const { toast } = useToast()

  const [searchTerm, setSearchTerm] = useState('')
  const [functionSearchTerm, setFunctionSearchTerm] = useState('')
  const [selectedPlant, setSelectedPlant] = useState<string>('all')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<any>(null)
  const [itemToDelete, setItemToDelete] = useState<string | null>(null)

  // Guarda de foco da janela: quando o usuário abre o seletor de arquivos do
  // sistema operacional (ou dá Alt+Tab) com o modal aberto, o navegador dispara
  // blur/focus e o Radix interpreta o primeiro clique/pointerdown ao voltar
  // como interação FORA do modal, fechando-o — o usuário era expulso da edição
  // e voltava para a listagem. A tolerância é medida a partir do RETORNO do
  // foco (v0.0.1867 media a partir do blur e expirava em Alt+Tabs longos).
  const guardDismiss = useWindowFocusGuard(isModalOpen, {
    isBusy: isUploading || isSubmitting,
  })

  // ---- Sessão da janela de cadastro (crud-modal-session, mesmo espírito do
  // sheet-session do PainelChamados): rascunho do formulário em sessionStorage
  // + classificação legítimo/fantasma do fechamento + restaurador. O retorno
  // de Alt+Tab devolve o foco ao botão "Novo registro" (fora do modal) e o
  // Radix fecha a janela como "clique fora"; o fechamento fantasma é ignorado
  // e, se ainda assim fechar, o rascunho reabre a janela no mesmo estado no
  // retorno de foco/visibilidade (ou na remontagem da tela).
  const { openModal, closeLegit, closeGhost } = useCrudModalSession({
    crudId: crudId || tableName,
    isModalOpen,
    form,
    setForm,
    editingItem,
    setEditingItem,
    setFormErrors,
    setIsModalOpen,
    data,
  })

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetchQuery()
    let fetchedData = res || []

    if (tableName === 'profiles') {
      fetchedData = [...fetchedData].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    }

    setData(fetchedData)
    setLoading(false)
  }, [fetchQuery, tableName])

  useEffect(() => {
    load()
  }, [load])

  const openAdd = () => {
    const initialForm: any = {}
    if (plantField && selectedPlant !== 'all') {
      initialForm[plantField] = selectedPlant
    }
    setForm(initialForm)
    setEditingItem(null)
    openModal()
  }

  const openEdit = (item: any) => {
    const itemData = { ...item }
    // Se a tabela tiver array emails (ex: companies), serializa no campo email para edição amigável
    if (Array.isArray(itemData.emails) && itemData.emails.length > 0) {
      itemData.email = itemData.emails.join(', ')
    }
    setForm(itemData)
    setEditingItem(item)
    openModal()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session) {
      toast({
        title: 'Sessão expirada',
        description: 'Sua sessão expirou. Por favor, faça login novamente para salvar.',
        variant: 'destructive',
      })
      return
    }

    const errors: Record<string, boolean> = {}
    let hasError = false

    for (const field of fields) {
      if (field.hidden && field.hidden(form)) continue
      if (field.required !== false && field.type !== 'toggle') {
        const val = form[field.name]
        if (
          val === undefined ||
          val === null ||
          val === '' ||
          (typeof val === 'string' && val.trim() === '')
        ) {
          errors[field.name] = true
          hasError = true
        }
      }
    }

    // Validação simples de formato de e-mail para campos do tipo 'email'
    const emailFields = fields.filter((f: FieldDef) => f.type === 'email')
    for (const field of emailFields) {
      const val = (form[field.name] || '').toString().trim()
      if (val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        errors[field.name] = true
        hasError = true
      }
    }

    if (hasError) {
      if (emailFields.some((f: FieldDef) => errors[f.name])) {
        toast({
          title: 'E-mail inválido',
          description: `Verifique o formato do e-mail em: ${emailFields
            .filter((f: FieldDef) => errors[f.name])
            .map((f: FieldDef) => f.label)
            .join(', ')}.`,
          variant: 'destructive',
        })
        setFormErrors(errors)
        return
      }
      const missingFields = fields
        .filter((f: FieldDef) => errors[f.name])
        .map((f: FieldDef) => f.label)
        .join(', ')
      setFormErrors(errors)
      toast({
        title: 'Campos obrigatórios ausentes',
        description: `Por favor, preencha: ${missingFields}`,
        variant: 'destructive',
      })
      return
    }

    setFormErrors({})
    setIsSubmitting(true)

    try {
      const payload = { ...form }
      for (const field of fields) {
        if (field.hidden && field.hidden(form)) {
          payload[field.name] = null
        }
      }

      const result = editingItem ? await onUpdate(editingItem.id, payload) : await onAdd(payload)

      const success = typeof result === 'boolean' ? result : result?.success
      const errorObj = typeof result === 'boolean' ? null : result?.error

      const itemName = singularName || title
      const itemNameLower = singularName ? singularName.toLowerCase() : title.toLowerCase()

      if (success) {
        toast({
          title: `${itemName} ${editingItem ? 'atualizado' : 'salvo'} com sucesso!`,
          className: 'bg-green-50 text-green-900 border-green-200',
        })
        closeLegit()
        load()
      } else {
        toast({
          title: `Erro ao salvar o ${itemNameLower}.`,
          description: errorObj?.message || 'Por favor, verifique os dados e tente novamente.',
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      toast({
        title: 'Erro inesperado',
        description: err.message || 'Falha ao processar a requisição.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const confirmDelete = async () => {
    if (!itemToDelete) return

    let error = null

    if (onRemove) {
      const res = await onRemove(itemToDelete)
      error = res?.error
    } else {
      const res = await supabase.from(tableName).delete().eq('id', itemToDelete)
      error = res.error

      if (
        error &&
        (error.message?.includes('lançamentos') ||
          error.message?.includes('histórico') ||
          error.code === 'P0001' ||
          error.code === '23503')
      ) {
        if (tableName === 'employees' || tableName === 'equipment') {
          const updateRes = await supabase
            .from(tableName)
            .update({ status: 'Inativo' })
            .eq('id', itemToDelete)
          if (!updateRes.error) {
            toast({
              title:
                'Não é possível excluir este registro pois ele possui histórico de uso. O registro foi inativado automaticamente.',
              variant: 'destructive',
            })
            load()
            setItemToDelete(null)
            return
          }
        }
      }
    }

    if (!error) {
      toast({ title: 'Removido com sucesso' })
      load()
    } else {
      toast({
        title: error.message || 'Erro ao remover. Verifique as dependências.',
        variant: 'destructive',
      })
      load()
    }
    setItemToDelete(null)
  }

  const filteredData = data.filter((item) => {
    const matchesPlant =
      selectedPlant === 'all' || !plantField || item[plantField] === selectedPlant

    const matchesFunction =
      functionSearchTerm === '' ||
      (() => {
        const fTerm = functionSearchTerm.toLowerCase()
        if (item.functions?.name && String(item.functions.name).toLowerCase().includes(fTerm))
          return true
        if (
          item.org_functions?.name &&
          String(item.org_functions.name).toLowerCase().includes(fTerm)
        )
          return true
        return false
      })()

    const matchesSearch =
      searchTerm === '' ||
      (() => {
        const term = searchTerm.toLowerCase()

        // Always check these common related fields for function search
        if (item.functions?.name && String(item.functions.name).toLowerCase().includes(term))
          return true
        if (
          item.org_functions?.name &&
          String(item.org_functions.name).toLowerCase().includes(term)
        )
          return true
        if (item.name && String(item.name).toLowerCase().includes(term)) return true

        if (searchFields && searchFields.length > 0) {
          return searchFields.some((field: string) => {
            const parts = field.split('.')
            let val = item
            for (const part of parts) {
              if (val) val = val[part]
              else break
            }
            return String(val || '')
              .toLowerCase()
              .includes(term)
          })
        }

        // Default fallback
        return (
          String(item.description || '')
            .toLowerCase()
            .includes(term) ||
          String(item.company_name || '')
            .toLowerCase()
            .includes(term) ||
          String(item.title || '')
            .toLowerCase()
            .includes(term) ||
          String(item.type || '')
            .toLowerCase()
            .includes(term)
        )
      })()

    return matchesPlant && matchesSearch && matchesFunction
  })

  const getPlantName = (item: any) => {
    if (tableName === 'plants') return item.city || ''
    if (item.plant_id && plants) return plants.find((p: any) => p.id === item.plant_id)?.name || ''
    return ''
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho no padrão v0.0.1895 (Quadro Contratado): botões alinhados ao
      título, flex-wrap garante que nada suma em janela estreita. */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-brand-graphite">{title}</h2>
          {subtitle && <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extraActions}
          {canAdd !== false && (
            <Button onClick={openAdd} variant="tech" className="shadow-sm">
              <Plus className="w-4 h-4 mr-2" /> Novo Registro
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {/* Grade de filtros alinhada (padrão Quadro Contratado v0.0.1895):
        rótulo sobre cada seletor, itens alinhados pela base e quebra de
        linha organizada em janela estreita. */}
        {(plantField || extraFilters) && (
          <div className="flex flex-col lg:flex-row lg:items-end gap-2 lg:gap-4 bg-white p-3 rounded-xl shadow-sm border border-gray-100">
            {plantField && plants && plants.length > 0 && (
              <div className="w-full lg:w-72 min-w-0">
                <Label>Planta</Label>
                <Select value={selectedPlant} onValueChange={setSelectedPlant}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Selecione a planta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Plantas</SelectItem>
                    {plants.map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {extraFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 flex-1 min-w-0">
                {extraFilters}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center gap-4 bg-white p-2 rounded-xl shadow-sm border border-gray-100">
          <div className="flex-1 w-full flex items-center px-3 gap-2 sm:border-r border-gray-100">
            <Search className="w-5 h-5 text-muted-foreground" />
            <Input
              placeholder="Buscar..."
              className="border-0 shadow-none focus-visible:ring-0 px-0 h-10 text-base"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {(tableName === 'employees' ||
            tableName === 'contracted_headcount' ||
            tableName === 'org_collaborators') && (
            <div className="flex-1 w-full flex items-center px-3 gap-2">
              <Search className="w-5 h-5 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por função..."
                className="border-0 shadow-none focus-visible:ring-0 px-0 h-10 text-base"
                value={functionSearchTerm}
                onChange={(e) => setFunctionSearchTerm(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      <div className="animate-fade-in">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-brand-deepBlue" />
          </div>
        ) : filteredData.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground bg-white rounded-xl border border-gray-100 border-dashed">
            Nenhum resultado encontrado.
          </div>
        ) : columns ? (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50/80 border-b border-gray-100">
                <TableRow>
                  {columns.map((col: ColumnDef, idx: number) => (
                    <TableHead key={idx} className="font-semibold text-slate-600">
                      {col.header}
                    </TableHead>
                  ))}
                  <TableHead className="font-semibold text-slate-600 text-right pr-6">
                    Ações
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.map((item) => (
                  <TableRow key={item.id} className="hover:bg-slate-50/50">
                    {columns.map((col: ColumnDef, idx: number) => (
                      <TableCell key={idx} className="py-3 text-slate-700">
                        {col.render ? col.render(item) : item[col.accessor]}
                      </TableCell>
                    ))}
                    <TableCell className="text-right pr-6">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 text-slate-600 hover:text-brand-deepBlue bg-white hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(item.id)}
                          className="p-1.5 text-slate-600 hover:text-red-600 bg-white hover:bg-red-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex flex-col divide-y divide-gray-50">
            {filteredData.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/50"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full flex flex-shrink-0 items-center justify-center bg-gray-50">
                    {Icon && <Icon className="w-6 h-6 text-slate-600" />}
                  </div>
                  <div>
                    <h5 className="font-semibold text-gray-900 text-sm mb-0.5">
                      {item.name || item.type || title}
                    </h5>
                    <p className="text-xs text-muted-foreground font-medium">
                      {getPlantName(item)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
                  <Badge
                    className="text-white px-3 py-1 border-0"
                    style={{
                      backgroundColor:
                        item.is_active !== false && item.status !== 'Inativo'
                          ? activeClient?.primaryColor || '#1e3a8a'
                          : '#94a3b8',
                    }}
                  >
                    {item.is_active !== false && item.status !== 'Inativo' ? 'Ativo' : 'Inativo'}
                  </Badge>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-2 text-slate-600 hover:text-brand-deepBlue bg-white border border-gray-100 rounded-full shadow-sm"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setItemToDelete(item.id)}
                      className="p-2 text-slate-600 hover:text-red-600 bg-white border border-gray-100 rounded-full shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (open) {
            setIsModalOpen(true)
            return
          }
          if (closeLooksLegit()) {
            closeLegit()
          } else {
            closeGhost()
            setIsModalOpen(false)
          }
        }}
      >
        <DialogContent
          className="sm:max-w-xl"
          onPointerDownOutside={guardDismiss}
          onInteractOutside={guardDismiss}
          onFocusOutside={guardDismiss}
          onEscapeKeyDown={(e) => {
            // Upload/assinatura em andamento: fechar agora perderia o anexo
            if (isUploading || isSubmitting) e.preventDefault()
          }}
        >
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Editar' : 'Adicionar'} Registro</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.map((f: FieldDef) => {
                if (f.hidden && f.hidden(form)) return null
                return (
                  <div
                    key={f.name}
                    className={cn(
                      'space-y-2',
                      f.type === 'toggle'
                        ? 'col-span-1 sm:col-span-2 flex items-center justify-between border border-gray-200 p-3 rounded-lg'
                        : f.type === 'textarea' || f.type === 'image'
                          ? 'col-span-1 sm:col-span-2'
                          : '',
                    )}
                  >
                    {f.type !== 'toggle' && (
                      <label
                        className={cn('text-sm font-medium', formErrors[f.name] && 'text-red-500')}
                      >
                        {f.label} {f.required !== false && <span className="text-red-500">*</span>}
                      </label>
                    )}
                    {(f.type === 'text' ||
                      f.type === 'number' ||
                      f.type === 'date' ||
                      f.type === 'email') && (
                      <Input
                        type={f.type === 'email' ? 'email' : f.type}
                        value={form[f.name] ?? ''}
                        onChange={(e) => {
                          setForm({
                            ...form,
                            [f.name]: f.type === 'number' ? Number(e.target.value) : e.target.value,
                          })
                          if (formErrors[f.name]) setFormErrors({ ...formErrors, [f.name]: false })
                        }}
                        className={cn(
                          formErrors[f.name] && 'border-red-500 focus-visible:ring-red-500',
                        )}
                        disabled={f.disabled ? f.disabled(form) : false}
                      />
                    )}
                    {f.type === 'textarea' && (
                      <Textarea
                        value={form[f.name] ?? ''}
                        onChange={(e) => {
                          setForm({ ...form, [f.name]: e.target.value })
                          if (formErrors[f.name]) setFormErrors({ ...formErrors, [f.name]: false })
                        }}
                        className={cn(
                          'resize-none',
                          formErrors[f.name] && 'border-red-500 focus-visible:ring-red-500',
                        )}
                        rows={3}
                        disabled={f.disabled ? f.disabled(form) : false}
                      />
                    )}
                    {f.type === 'select' && (
                      <Select
                        value={form[f.name] === null ? 'none' : form[f.name]?.toString() || 'none'}
                        onValueChange={(v) => {
                          const newValue = v === 'none' ? null : v
                          const newForm = { ...form, [f.name]: newValue }
                          if (f.onChangeReset) {
                            f.onChangeReset.forEach((field) => {
                              newForm[field] = null
                            })
                          }
                          setForm(newForm)
                          if (formErrors[f.name]) setFormErrors({ ...formErrors, [f.name]: false })
                        }}
                        disabled={f.disabled ? f.disabled(form) : false}
                      >
                        <SelectTrigger
                          className={cn(
                            'w-full bg-white h-10',
                            formErrors[f.name] && 'border-red-500 focus:ring-red-500',
                          )}
                        >
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none" className="text-muted-foreground">
                            Nenhum / Não aplicável
                          </SelectItem>
                          {(typeof f.options === 'function' ? f.options(form) : f.options)?.map(
                            (o: any) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ),
                          )}
                        </SelectContent>
                      </Select>
                    )}
                    {f.type === 'toggle' && (
                      <>
                        <label className="text-sm font-medium">{f.label}</label>
                        <Switch
                          checked={form[f.name] || false}
                          onCheckedChange={(v) => setForm({ ...form, [f.name]: v })}
                          disabled={f.disabled ? f.disabled(form) : false}
                        />
                      </>
                    )}
                    {f.type === 'image' && (
                      <div className="space-y-2 mt-1">
                        {form[f.name] && (
                          <div className="relative w-full sm:w-1/2 h-40 bg-slate-50 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
                            <img
                              src={form[f.name]}
                              alt="Preview"
                              className="max-w-full max-h-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, [f.name]: null })}
                              className="absolute top-2 right-2 bg-white text-red-500 hover:text-red-600 p-1.5 rounded-full shadow-md border border-gray-100 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                        {!form[f.name] && (
                          <Input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0]
                              if (!file) return
                              try {
                                setIsUploading(true)
                                const fileExt = file.name.split('.').pop()
                                const fileName = `${Math.random().toString(36).substring(2)}.${fileExt}`
                                const { data, error } = await supabase.storage
                                  .from('images')
                                  .upload(`plants/${fileName}`, file, {
                                    cacheControl: '3600',
                                    upsert: false,
                                  })
                                if (error) throw error
                                if (data) {
                                  const { data: urlData } = supabase.storage
                                    .from('images')
                                    .getPublicUrl(`plants/${fileName}`)
                                  setForm({ ...form, [f.name]: urlData.publicUrl })
                                  if (formErrors[f.name])
                                    setFormErrors({ ...formErrors, [f.name]: false })
                                }
                              } catch (err: any) {
                                toast({
                                  title: 'Erro no upload',
                                  description: err.message,
                                  variant: 'destructive',
                                })
                              } finally {
                                setIsUploading(false)
                              }
                            }}
                            disabled={f.disabled ? f.disabled(form) : false}
                            className={cn(
                              'cursor-pointer file:cursor-pointer',
                              formErrors[f.name] && 'border-red-500',
                            )}
                          />
                        )}
                      </div>
                    )}
                    {f.type === 'file-multi' && (
                      <div className="space-y-3 mt-1">
                        <Input
                          type="file"
                          multiple
                          onChange={async (e) => {
                            const files = Array.from(e.target.files || [])
                            if (files.length === 0) return
                            try {
                              setIsUploading(true)
                              const uploads = await Promise.all(
                                files.map(async (file) => {
                                  const fileExt = file.name.split('.').pop()
                                  const fileName = `${Math.random().toString(36).substring(2)}_${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`
                                  const { data, error } = await supabase.storage
                                    .from('images')
                                    .upload(`documents/${fileName}`, file, {
                                      cacheControl: '3600',
                                      upsert: false,
                                    })
                                  if (error) throw error
                                  const { data: urlData } = supabase.storage
                                    .from('images')
                                    .getPublicUrl(`documents/${fileName}`)
                                  return urlData.publicUrl
                                }),
                              )
                              const existingUrls = Array.isArray(form[f.name]) ? form[f.name] : []
                              setForm({ ...form, [f.name]: [...existingUrls, ...uploads] })
                              if (formErrors[f.name])
                                setFormErrors({ ...formErrors, [f.name]: false })
                              e.target.value = '' // Reset input
                            } catch (err: any) {
                              toast({
                                title: 'Erro no upload múltiplo',
                                description: err.message,
                                variant: 'destructive',
                              })
                            } finally {
                              setIsUploading(false)
                            }
                          }}
                          disabled={f.disabled ? f.disabled(form) : false}
                          className={cn(
                            'cursor-pointer file:cursor-pointer',
                            formErrors[f.name] && 'border-red-500',
                          )}
                        />
                        {Array.isArray(form[f.name]) && form[f.name].length > 0 && (
                          <div className="flex flex-col gap-2">
                            {form[f.name].map((url: string, index: number) => {
                              const filename =
                                url.split('/').pop()?.split('_').slice(1).join('_') ||
                                `Arquivo ${index + 1}`
                              return (
                                <div
                                  key={index}
                                  className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-md text-sm"
                                >
                                  <a
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-brand-deepBlue hover:underline truncate max-w-[80%]"
                                  >
                                    {decodeURIComponent(filename)}
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const newUrls = [...form[f.name]]
                                      newUrls.splice(index, 1)
                                      setForm({ ...form, [f.name]: newUrls })
                                    }}
                                    className="text-red-500 hover:text-red-700 p-1"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            {extraFormContent && extraFormContent(form, setForm)}
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={closeLegit}>
                Cancelar
              </Button>
              <Button type="submit" variant="tech" disabled={isSubmitting || isUploading}>
                {isSubmitting || isUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : null}
                {isUploading ? 'Enviando...' : 'Salvar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!itemToDelete} onOpenChange={(open) => !open && setItemToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
            <AlertDialogDescription>Ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-red-500 text-white hover:bg-red-600"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
