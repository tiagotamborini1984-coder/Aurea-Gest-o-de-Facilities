/**
 * Aurea Vista — BETA INTERNA (só Master, via URL direta /beta/vista).
 *
 * PARA LIBERAR O MÓDULO DEPOIS (checklist de go-live):
 *  1. Trocar VISTA_BETA_ENABLED para true (ou removê-lo e usar apenas o gate de rota);
 *  2. Adicionar o item no AppSidebar.tsx (seção desejada) apontando para /beta/vista;
 *  3. Adicionar 'Aurea Vista' em ALL_MODULES/ALL_MENUS (use-has-access.ts) e no
 *     toggle de menus atribuíveis de Usuarios.tsx;
 *  4. Mapear a rota no routeMenuMap do AccessGuard.tsx;
 *  5. Conceder 'Aurea Vista' em profiles.accessible_menus dos clientes-alvo.
 * Enquanto false, a rota responde 404-friendly (redireciona) para não-Master.
 */

/** Feature flag do beta: só o dono (Master) enxerga o módulo. */
export const VISTA_BETA_ENABLED = true

/** Rota direta do beta (não listada em nenhum menu). */
export const VISTA_BETA_ROUTE = '/beta/vista'
