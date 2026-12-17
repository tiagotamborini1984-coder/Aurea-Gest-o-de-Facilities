import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Database,
  Building2,
  ChevronRight,
  Package,
  Briefcase,
  Users,
  Leaf,
  CheckSquare,
  ClipboardCheck,
  Globe,
  Home,
  DollarSign,
  Archive,
  Target,
  Network,
  AlertTriangle,
  Wrench,
  PieChart,
  ClipboardList,
  FileText,
  Hammer,
  HardHat,
  Plane,
  HeartHandshake,
  Bot,
  KeyRound,
  Clock,
  Images,
  Layers,
  Map as MapIcon,
} from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@/components/ui/sidebar'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store/AppContext'
import { supabase } from '@/lib/supabase/client'

export function AppSidebar() {
  const location = useLocation()
  const { profile, activeClient, selectedMasterClient } = useAppStore()
  const role: string = profile?.role || 'Operacional'
  const accessibleMenus = useMemo(() => {
    const raw = profile?.accessible_menus
    let list: string[] = []
    if (Array.isArray(raw)) list = raw
    else if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) list = parsed
      } catch {
        list = []
      }
    }
    return Array.from(new Set(list.filter(Boolean)))
  }, [profile?.accessible_menus])

  // Gate da feature aurea_vista_pro (catálogo de features/versões): o cliente
  // ativo — empresa selecionada pelo Master, ou a do perfil — tem a feature?
  // Resolve com a mesma função do gate da página (client_has_feature); sem a
  // feature o item não existe no menu. Falha de rede esconde o item (defesa
  // no sentido seguro).
  const clientIdForFeature =
    profile?.role === 'Master'
      ? selectedMasterClient !== 'all'
        ? selectedMasterClient
        : null
      : (profile?.client_id ?? null)
  const [vistaProFeatureOk, setVistaProFeatureOk] = useState(false)
  useEffect(() => {
    let ativo = true
    if (!clientIdForFeature) {
      setVistaProFeatureOk(false)
      return
    }
    ;(supabase as any)
      .rpc('client_has_feature', {
        p_feature_key: 'aurea_vista_pro',
        p_client_id: clientIdForFeature,
      })
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (ativo) setVistaProFeatureOk(!error && data === true)
      })
    return () => {
      ativo = false
    }
  }, [clientIdForFeature])

  const navItems = useMemo(
    () => [
      {
        title: 'Gestão de Clientes',
        icon: Globe,
        path: '/admin/clientes',
      },
      {
        // Versões e Features — item EXCLUSIVO do perfil Master, gate por papel
        // (precedente 'Aurea Vista'/'Chaves API'): não entra em
        // accessible_menus/ALL_MODULES nem tem toggle por perfil em /usuarios.
        title: 'Versões e Features',
        icon: Layers,
        path: '/admin/versoes',
      },
      {
        // Agente WhatsApp — item EXCLUSIVO do perfil Master, gate por papel
        // (precedente 'Versões e Features'): não entra em accessible_menus/
        // ALL_MODULES nem tem toggle por perfil em /usuarios.
        title: 'Agente WhatsApp',
        icon: Bot,
        path: '/admin/agente-whatsapp',
      },
      {
        title: 'Gestão de Terceiros',
        icon: Briefcase,
        subItems: [
          { title: 'Dashboard do Gestor', path: '/gestao-terceiros/dashboard-gestor' },
          { title: 'Horas Extras', path: '/gestao-terceiros/horas-extras' },
          { title: 'Configurações de HE', path: '/gestao-terceiros/horas-extras/configuracoes' },
          { title: 'Lançamentos', path: '/gestao-terceiros/lancamentos' },
          { title: 'Treinamentos', path: '/gestao-terceiros/treinamentos' },
          { title: 'Relatórios', path: '/gestao-terceiros/relatorios' },
          { title: 'BI Dashboard', path: '/gestao-terceiros/bi' },
          { title: 'Email Reports', path: '/gestao-terceiros/email-reports' },
        ],
      },
      {
        title: 'Limpeza e Jardinagem',
        icon: Leaf,
        subItems: [
          { title: 'Mapa Operacional', path: '/limpeza-jardinagem/mapa' },
          { title: 'Áreas', path: '/limpeza-jardinagem/areas' },
          { title: 'Cronograma', path: '/limpeza-jardinagem/cronograma' },
          { title: 'Dashboard', path: '/limpeza-jardinagem/dashboard' },
          { title: 'Relatórios', path: '/limpeza-jardinagem/relatorios' },
        ],
      },
      {
        title: 'Gestão de Tarefas',
        icon: CheckSquare,
        subItems: [
          { title: 'Painel de Chamados', path: '/gestao-tarefas' },
          { title: 'Relatórios', path: '/gestao-tarefas/relatorios' },
          { title: 'Tipos de Chamado', path: '/gestao-tarefas/tipos' },
          { title: 'Status', path: '/gestao-tarefas/status' },
        ],
      },
      {
        title: 'Organograma e Fluxos',
        icon: Network,
        subItems: [
          { title: 'Organograma', path: '/organograma/dashboard' },
          { title: 'Cadastros', path: '/organograma/cadastros' },
          { title: 'Fluxogramas', path: '/organograma/fluxogramas' },
        ],
      },
      {
        title: 'Auditoria e Checklist',
        icon: ClipboardCheck,
        subItems: [
          { title: 'Nova Auditoria', path: '/auditoria-checklist/configuracao' },
          { title: 'Auditorias Criadas', path: '/auditoria-checklist/criadas' },
          { title: 'Categorias', path: '/auditoria-checklist/categorias' },
          {
            title: 'Indicadores por Categoria',
            path: '/auditoria-checklist/indicadores-categorias',
          },
          { title: 'Auditorias Realizadas', path: '/auditoria-checklist/realizadas' },
          { title: 'Dashboard', path: '/auditoria-checklist/dashboard' },
        ],
      },
      {
        title: 'Gestão de Segurança',
        icon: AlertTriangle,
        subItems: [
          { title: 'Dashboard', path: '/gestao-acidentes/dashboard' },
          { title: 'Novo Registro', path: '/gestao-acidentes/registro' },
          { title: 'Histórico', path: '/gestao-acidentes/historico' },
          { title: 'OCS', path: '/gestao-seguranca/ocs' },
        ],
      },
      {
        title: 'Gestão da Manutenção',
        icon: Wrench,
        subItems: [
          { title: 'Dashboard', path: '/gestao-manutencao/dashboard' },
          { title: 'Painel de Chamados', path: '/gestao-manutencao/chamados' },
          { title: 'Planejamento (Agenda)', path: '/gestao-manutencao/planejamento' },
          { title: 'Manutenção Preventiva', path: '/gestao-manutencao/preventivas' },
          { title: 'Cadastros', path: '/gestao-manutencao/cadastros' },
        ],
      },
      {
        title: 'Gestão de Budget',
        icon: DollarSign,
        subItems: [
          { title: 'Dashboard', path: '/gestao-budget/dashboard' },
          {
            title: 'Lançamentos',
            label:
              role === 'Master' || role === 'Administrador'
                ? 'Lançamentos'
                : 'Painel de Lançamentos',
            path: '/gestao-budget/lancamentos',
          },
          { title: 'Centros de Custo', path: '/gestao-budget/centros-custo' },
          { title: 'Contas Contábeis', path: '/gestao-budget/contas' },
        ],
      },
      {
        title: 'Gestão de Lockers',
        icon: Archive,
        subItems: [
          { title: 'Dashboard', path: '/gestao-lockers/dashboard' },
          { title: 'Mapa de Ocupação', path: '/gestao-lockers/ocupacao' },
          { title: 'Lockers', path: '/gestao-lockers/lockers' },
          { title: 'Colaboradores', path: '/gestao-lockers/colaboradores' },
        ],
      },
      {
        title: 'Gestão de Ferramentas',
        icon: Hammer,
        path: '/gestao-ferramentas',
      },
      {
        title: 'Pesquisa de Satisfação',
        icon: HeartHandshake,
        subItems: [
          { title: 'Pesquisas', path: '/pesquisa-satisfacao' },
          { title: 'Relatório de Respostas', path: '/pesquisa-satisfacao/relatorio' },
          { title: 'Dashboard de Resultados', path: '/pesquisa-satisfacao/dashboard' },
        ],
      },
      {
        title: 'Gestão de Férias',
        icon: Plane,
        subItems: [
          { title: 'Calendário', path: '/ferias/calendario' },
          { title: 'Dashboard', path: '/ferias/dashboard' },
          { title: 'Meus Pedidos', path: '/ferias/meus-pedidos' },
        ],
      },
      {
        title: 'Gestão de EPIs',
        icon: HardHat,
        path: '/gestao-epis',
      },
      {
        title: 'Gestão de Documentos',
        icon: FileText,
        path: '/gestao-documentos',
      },
      {
        title: 'Facilita',
        icon: Bot,
        path: '/facilita',
      },
      {
        title: 'Gestão de Imóveis',
        icon: Home,
        subItems: [
          { title: 'Dashboard', path: '/gestao-imoveis/dashboard' },
          { title: 'Mapa de Ocupação', path: '/gestao-imoveis/ocupacao' },
          { title: 'Imóveis', path: '/gestao-imoveis/imoveis' },
          { title: 'Hóspedes', path: '/gestao-imoveis/hospedes' },
          { title: 'Centros de Custo', path: '/gestao-imoveis/centros-custo' },
          { title: 'Relatórios', path: '/gestao-imoveis/relatorios' },
        ],
      },
      {
        title: 'Gestão de Estoque',
        icon: Package,
        subItems: [
          { title: 'Catálogo', path: '/gestao-estoque/catalogo' },
          { title: 'Meus Pedidos', path: '/gestao-estoque/meus-pedidos' },
          { title: 'Gestão de Pedidos', path: '/gestao-estoque/gestao-pedidos' },
          { title: 'Produtos', path: '/gestao-estoque/produtos' },
          { title: 'Áreas', path: '/gestao-estoque/areas' },
          { title: 'Dashboard', path: '/gestao-estoque/dashboard' },
        ],
      },
      {
        title: 'Gestão de Encomendas',
        icon: Package,
        subItems: [
          { title: 'Painel', path: '/gestao-terceiros/encomendas' },
          { title: 'Tipos de Embalagem', path: '/gestao-terceiros/encomendas/tipos' },
          { title: 'Configurações', path: '/gestao-terceiros/encomendas/configuracoes' },
        ],
      },
      {
        title: 'Cadastros',
        icon: Database,
        subItems: [
          { title: 'Plantas', path: '/gestao-terceiros/cadastros/plantas' },
          { title: 'Locais', path: '/gestao-terceiros/cadastros/locais' },
          { title: 'Empresas', path: '/gestao-terceiros/cadastros/empresas' },
          { title: 'Funções', path: '/gestao-terceiros/cadastros/funcoes' },
          { title: 'Colaboradores', path: '/gestao-terceiros/cadastros/colaboradores' },
          { title: 'Equipamentos', path: '/gestao-terceiros/cadastros/equipamentos' },
          { title: 'Treinamentos', path: '/gestao-terceiros/cadastros/treinamentos' },
          { title: 'Quadro Contratado', path: '/gestao-terceiros/cadastros/quadro-contratado' },
          { title: 'Book de Metas', path: '/gestao-terceiros/cadastros/book-metas' },
        ],
      },
      {
        title: 'Dashboard Estratégico',
        icon: PieChart,
        path: '/dashboard-estrategico',
      },
      {
        title: 'Book de Metas',
        icon: Target,
        path: '/gestao-terceiros/metas',
      },
      {
        title: 'Usuários',
        icon: Users,
        path: '/usuarios',
      },
      {
        title: 'Log de Auditoria',
        icon: ClipboardList,
        path: '/admin/auditoria',
      },
      {
        title: 'Chaves de API (HE)',
        icon: KeyRound,
        path: '/admin/api-keys',
      },
      {
        // Aurea Vista — beta interna: item EXCLUSIVO do perfil Master, gate por
        // papel (não passa por accessible_menus nem pelo filtro de módulos da
        // empresa). Rota /beta/vista fica fora do Layout, com seletor próprio.
        title: 'Aurea Vista',
        icon: Images,
        path: '/beta/vista',
      },
      {
        // Aurea Vista Pro — feature do catálogo (aurea_vista_pro): o item só
        // existe com a feature contratada; a checagem de permissão (rpc
        // client_has_feature) vive no filtro de visibilidade abaixo. Sem
        // atribuição por perfil em /usuarios e fora de ALL_MODULES.
        title: 'Aurea Vista Pro',
        icon: MapIcon,
        path: '/vista-pro',
      },
    ],
    [],
  )

  const visibleItems = useMemo(
    () =>
      navItems
        .map((item) => {
          if (item.title === 'Versões e Features') {
            // Exclusivo do papel Master (como 'Aurea Vista'), sem atribuição
            // por perfil — visível só quando o Master está no modo "todas".
            if (role !== 'Master' || selectedMasterClient !== 'all') return null
            return item
          }

          if (item.title === 'Agente WhatsApp') {
            // Exclusivo do papel Master (como 'Versões e Features'), sem
            // atribuição por perfil — visível só quando o Master está no modo
            // "todas as empresas".
            if (role !== 'Master' || selectedMasterClient !== 'all') return null
            return item
          }

          if (item.title === 'Gestão de Clientes') {
            if (role !== 'Master' || selectedMasterClient !== 'all') return null
            return item
          }

          if (item.title === 'Dashboard Estratégico') {
            if (role !== 'Master' && role !== 'Administrador') return null
            return item
          }

          if (item.title === 'Log de Auditoria') {
            if (role !== 'Master' && role !== 'Administrador') return null
            return item
          }

          if (item.title === 'Aurea Vista') {
            // BETA INTERNA: exclusividade de papel — só o Master vê. Não entra
            // em accessible_menus/ALL_MODULES e não passa pelo filtro de
            // módulos habilitados da empresa (clients.modules).
            return role === 'Master' ? item : null
          }

          if (item.title === 'Aurea Vista Pro') {
            // Feature do catálogo: visível quando o cliente ativo (ou o
            // selecionado pelo Master) tem aurea_vista_pro contratada via
            // versão. Consulta o banco uma vez ao abrir o menu; sem a feature
            // o item não existe — nem por perfil, nem por módulo.
            return vistaProFeatureOk ? item : null
          }

          if (item.title === 'Chaves de API (HE)') {
            // Master/Administrador sempre veem; Gestor/Operacional só com o
            // menu 'Chaves API' atribuído na configuração de acessos.
            if (
              role !== 'Master' &&
              role !== 'Administrador' &&
              !accessibleMenus.includes('Chaves API')
            )
              return null
            return item
          }

          const isFilteredByModules =
            (role === 'Administrador' || (role === 'Master' && selectedMasterClient !== 'all')) &&
            activeClient
          if (
            isFilteredByModules &&
            item.title !== 'Usuários' &&
            item.title !== 'Cadastros' &&
            item.title !== 'Gestão de Clientes' &&
            item.title !== 'Gestão de Imóveis' &&
            item.title !== 'Gestão de Férias' &&
            item.title !== 'Facilita'
          ) {
            const MAINTENANCE_VARIATIONS = [
              'Gestão da Manutenção',
              'Gestão de Manutenção',
              'Gestão de Chamados',
            ]
            // "Gestão de Segurança" era "Gestão de Acidentes": empresas com o
            // nome antigo gravado em modules continuam com o menu visível
            const SECURITY_VARIATIONS = ['Gestão de Segurança', 'Gestão de Acidentes']
            const moduleVariations =
              MAINTENANCE_VARIATIONS.includes(item.title) && item.title === 'Gestão da Manutenção'
                ? MAINTENANCE_VARIATIONS
                : SECURITY_VARIATIONS.includes(item.title)
                  ? SECURITY_VARIATIONS
                  : [item.title]
            let hasModule = false
            if (moduleVariations.length > 1) {
              hasModule =
                activeClient?.modules?.some((m: string) => moduleVariations.includes(m)) || false
            } else {
              hasModule = activeClient?.modules?.includes(item.title) || false
            }
            if (!hasModule) return null
          }

          if (role === 'Administrador' || role === 'Master') return item

          let userMenus = accessibleMenus
          if (role === 'Operacional' && (!userMenus || userMenus.length === 0)) {
            userMenus = [
              'Lançamentos',
              'Gestão de Encomendas',
              'Cadastros:Colaboradores',
              'Cadastros:Equipamentos',
              'Cadastros:Quadro Contratado',
              'Limpeza e Jardinagem',
              'Gestão de Tarefas',
              'Organograma e Fluxos',
              'Auditoria e Checklist',
              'Gestão de Imóveis',
              'Gestão de Lockers',
              'Book de Metas',
              'Gestão de Acidentes',
              'Gestão da Manutenção',
              'Treinamentos',
              'Gestão de Documentos',
              'Gestão de Ferramentas',
              'Gestão de Férias',
              'Pesquisa de Satisfação',
              'Facilita',
            ]
          }

          if (item.subItems) {
            let filteredSubItems = item.subItems

            if (item.title === 'Gestão de Budget') {
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  userMenus.includes('Gestão de Budget') ||
                  userMenus.includes(`Gestão de Budget:${sub.title}`) ||
                  (sub.label && userMenus.includes(`Gestão de Budget:${sub.label}`)) ||
                  userMenus.includes(sub.title) ||
                  (sub.label && userMenus.includes(sub.label)),
              )
            } else if (item.title === 'Cadastros') {
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  userMenus.includes('Cadastros') || userMenus.includes(`Cadastros:${sub.title}`),
              )
            } else if (item.title === 'Gestão de Encomendas') {
              filteredSubItems =
                userMenus.includes('Gestão de Encomendas') || userMenus.includes('Encomendas')
                  ? item.subItems
                  : []
            } else if (item.title === 'Limpeza e Jardinagem') {
              filteredSubItems = userMenus.includes('Limpeza e Jardinagem') ? item.subItems : []
            } else if (item.title === 'Gestão de Tarefas') {
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  userMenus.includes('Gestão de Tarefas') ||
                  userMenus.includes(`Gestão de Tarefas:${sub.title}`) ||
                  (sub.title === 'Painel de Chamados' &&
                    userMenus.includes('Gestão de Tarefas:Painel')) ||
                  (sub.title === 'Tipos de Chamado' &&
                    userMenus.includes('Gestão de Tarefas:Tipos')),
              )
            } else if (item.title === 'Gestão de Imóveis') {
              filteredSubItems = userMenus.includes('Gestão de Imóveis') ? item.subItems : []
            } else if (item.title === 'Gestão de Estoque') {
              if (
                !userMenus.includes('Gestão de Estoque') &&
                !userMenus.some((m: string) => m.startsWith('Gestão de Estoque:'))
              ) {
                filteredSubItems = []
              } else {
                filteredSubItems = item.subItems.filter(
                  (sub: any) =>
                    userMenus.includes('Gestão de Estoque') ||
                    userMenus.includes(`Gestão de Estoque:${sub.title}`) ||
                    role === 'Administrador' ||
                    role === 'Master' ||
                    sub.title === 'Catálogo' ||
                    sub.title === 'Meus Pedidos',
                )
                if (
                  role !== 'Administrador' &&
                  role !== 'Master' &&
                  !userMenus.includes('Gestão de Estoque') &&
                  !userMenus.includes('Gestão de Estoque:Gestão de Pedidos')
                ) {
                  filteredSubItems = filteredSubItems.filter(
                    (s: any) =>
                      s.title !== 'Gestão de Pedidos' &&
                      s.title !== 'Produtos' &&
                      s.title !== 'Áreas' &&
                      s.title !== 'Dashboard',
                  )
                }
              }
            } else if (item.title === 'Gestão de Lockers') {
              filteredSubItems = userMenus.includes('Gestão de Lockers') ? item.subItems : []
            } else if (item.title === 'Pesquisa de Satisfação') {
              filteredSubItems =
                userMenus.includes('Pesquisa de Satisfação') ||
                userMenus.includes('Pesquisas') ||
                userMenus.includes('Pesquisa de Satisfação:Pesquisas') ||
                userMenus.includes('Pesquisa de Satisfação:Relatório de Respostas') ||
                userMenus.includes('Pesquisa de Satisfação:Dashboard de Resultados')
                  ? item.subItems
                  : []
            } else if (item.title === 'Gestão de Férias') {
              filteredSubItems = userMenus.includes('Gestão de Férias') ? item.subItems : []
            } else if (item.title === 'Gestão da Manutenção') {
              const MAINTENANCE_VARIATIONS = [
                'Gestão da Manutenção',
                'Gestão de Manutenção',
                'Gestão de Chamados',
              ]
              const hasMainMod = userMenus.some((m: string) => MAINTENANCE_VARIATIONS.includes(m))
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  hasMainMod ||
                  userMenus.includes('Gestão da Manutenção') ||
                  userMenus.includes(`Gestão da Manutenção:${sub.title}`) ||
                  userMenus.includes(`Gestão de Manutenção:${sub.title}`) ||
                  userMenus.includes(`Gestão de Chamados:${sub.title}`) ||
                  (sub.title === 'Painel de Chamados' && userMenus.includes('Painel de Chamados')),
              )
            } else if (item.title === 'Gestão de Segurança') {
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  userMenus.includes('Gestão de Acidentes') ||
                  userMenus.includes('Gestão de Segurança') ||
                  userMenus.includes('OCS') ||
                  sub.title !== 'OCS' ||
                  userMenus.includes(`Gestão de Acidentes:${sub.title}`) ||
                  userMenus.includes(`Gestão de Segurança:${sub.title}`),
              )
            } else if (item.title === 'Organograma e Fluxos') {
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  userMenus.includes('Organograma e Fluxos') ||
                  userMenus.includes(`Organograma e Fluxos:${sub.title}`),
              )
            } else if (item.title === 'Auditoria e Checklist') {
              filteredSubItems = item.subItems.filter(
                (sub) =>
                  userMenus.includes('Auditoria e Checklist') ||
                  userMenus.includes(`Auditoria e Checklist:${sub.title}`),
              )
            } else if (item.title === 'Gestão de Terceiros') {
              filteredSubItems = item.subItems.filter((sub) => {
                const hasLegacyDashboard =
                  sub.title === 'Dashboard do Gestor' &&
                  (userMenus.includes('Dashboard Gestor') ||
                    userMenus.includes('Gestão de Terceiros:Dashboard Gestor'))
                return (
                  userMenus.includes('Gestão de Terceiros') ||
                  userMenus.includes(`Gestão de Terceiros:${sub.title}`) ||
                  userMenus.includes(sub.title) ||
                  hasLegacyDashboard ||
                  sub.title === 'Treinamentos' ||
                  sub.title === 'Horas Extras' ||
                  sub.title === 'Configurações de HE'
                )
              })
            }

            return { ...item, subItems: filteredSubItems }
          } else {
            // Facilita é tira-dúvidas geral: visível para todos os perfis
            if (!userMenus.includes(item.title) && item.title !== 'Facilita') return null
          }

          return item
        })
        .filter((item) => {
          if (!item) return false
          if (role === 'Administrador' || role === 'Master') return true
          if (
            activeClient &&
            !item.subItems &&
            (item.title === 'Gestão de Ferramentas' || item.title === 'Gestão de EPIs') &&
            !activeClient.modules?.includes(item.title)
          ) {
            return false
          }
          if (
            activeClient &&
            item.subItems &&
            item.title === 'Gestão de Férias' &&
            !activeClient.modules?.includes('Gestão de Férias')
          ) {
            return false
          }
          return (item.subItems && item.subItems.length > 0) || item.path
        }),
    [navItems, role, accessibleMenus, activeClient, selectedMasterClient],
  )

  return (
    <Sidebar className="border-r border-sidebar-border bg-sidebar text-sidebar-foreground h-full shadow-[4px_0_24px_rgba(0,0,0,0.2)]">
      <SidebarHeader className="p-4 pt-6 pb-8 flex items-center justify-center border-b border-sidebar-border">
        <div className="flex items-center gap-3 w-full pl-2">
          <div className="bg-brand-deepBlue border border-brand-deepBlue/50 p-2.5 rounded-lg shadow-[0_0_10px_rgba(30,58,138,0.4)]">
            <Building2 className="h-6 w-6 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-lg tracking-tight text-sidebar-foreground leading-none">
              Gestão de Facilities
            </span>
            <span className="text-[0.65rem] text-blue-400 uppercase tracking-widest font-semibold mt-1.5 opacity-80">
              {activeClient ? activeClient.name : 'SaaS Mode'}
            </span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="px-3 pt-6">
        <SidebarMenu>
          {visibleItems.map((item: any, idx: number) => {
            const itemKey = `${item.title}-${item.path || 'group'}-${idx}`
            if (item.subItems) {
              const isSubActive = item.subItems.some((s: any) => {
                if (s.path === '/gestao-terceiros/dashboard-gestor')
                  return (
                    location.pathname === '/gestao-terceiros/dashboard-gestor' ||
                    location.pathname === '/gestao-terceiros'
                  )
                return location.pathname === s.path || location.pathname.startsWith(s.path + '/')
              })

              return (
                <Collapsible key={itemKey} defaultOpen={isSubActive} className="group/collapsible">
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton className="py-5 mb-1 text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-white transition-all duration-300 relative group overflow-hidden">
                        <item.icon className="h-5 w-5 group-hover:text-brand-vividBlue transition-colors" />
                        <span className="font-medium tracking-wide" translate="no">
                          {item.title}
                        </span>
                        <ChevronRight className="ml-auto h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub className="border-sidebar-border mr-0 pr-0 ml-4 pl-3">
                        {item.subItems.map((sub: any, subIdx: number) => {
                          const isActive = location.pathname === sub.path
                          const subKey = `${sub.path}-${sub.title}-${subIdx}`

                          return (
                            <SidebarMenuSubItem key={subKey}>
                              <SidebarMenuSubButton
                                asChild
                                isActive={isActive}
                                className={cn(
                                  'py-4 text-sidebar-foreground/80 hover:text-white hover:bg-sidebar-accent transition-colors my-0.5 rounded-md',
                                  isActive &&
                                    'bg-brand-vividBlue text-white font-medium shadow-[inset_0_0_8px_rgba(0,0,0,0.2)] border-l-2 border-white/20',
                                )}
                              >
                                <Link to={sub.path} translate="no">
                                  {sub.label || sub.title}
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          )
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>
              )
            }

            const isActive =
              location.pathname === item.path || location.pathname.startsWith(item.path + '/')
            return (
              <SidebarMenuItem key={itemKey}>
                <SidebarMenuButton
                  asChild
                  isActive={isActive}
                  className={cn(
                    'py-5 mb-1 text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-white transition-all duration-300 relative group overflow-hidden',
                    isActive &&
                      'bg-sidebar-accent text-white shadow-[inset_0_0_8px_rgba(0,0,0,0.2)] border-l-2 border-white/20',
                  )}
                >
                  <Link to={item.path}>
                    <item.icon className="h-5 w-5 group-hover:text-brand-vividBlue transition-colors" />
                    <span className="font-medium tracking-wide" translate="no">
                      {item.title}
                    </span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarContent>
    </Sidebar>
  )
}
