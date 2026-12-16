import { supabase } from '@/lib/supabase/client'

/**
 * Feature 'chamados_email_pedido_gerado':
 * dispara o e-mail de "Pedido Gerado" ao solicitante (edge function
 * pedido-gerado-email). Fire-and-forget: falha de e-mail NUNCA falha a
 * operação do usuário — erros são logados silenciosamente no console.
 */
export function triggerPedidoGeradoEmail(taskId: string): void {
  supabase.functions.invoke('pedido-gerado-email', { body: { task_id: taskId } }).catch((err) => {
    console.warn('[pedido-gerado-email] falha silenciosa no disparo:', err)
  })
}
