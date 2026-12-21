import 'server-only'
import { managerScope } from '@/lib/auth'
import { OrderError } from '@/lib/orders'

/** For manager actions that change one outlet's data (menu, grocery): "all outlets" is not allowed there. */
export async function oneOutlet(): Promise<number> {
  const scope = await managerScope()
  if (!scope) throw new OrderError('Pick an outlet at the top left first.')
  return scope
}
