import { useDesk } from '../../desk/store'
import { href } from '../../route'
import { useBook } from '../../store'

/** Links a name to the customer, or to the pipeline if they are still a lead. */
export function Who({ name }: { name: string }) {
  const { customers } = useBook()
  const { desk } = useDesk()
  if (customers.some((c) => c.customer === name)) return <a href={href('customers', name)}>{name}</a>
  const lead = desk.leads.find((l) => l.company === name)
  return lead ? <a href={href('pipeline', lead.pipe)}>{name}</a> : <>{name}</>
}
