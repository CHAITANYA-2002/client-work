import { managerScope } from '@/lib/auth'
import { PickOutlet } from '../../../PickOutlet'
import { InventoryHeader } from '../../Tabs'
import { ItemForm } from '../ItemForm'

export const metadata = { title: 'New stock item' }

export default async function NewItemPage() {
  if (!(await managerScope())) return <PickOutlet what="grocery stock" />
  return (
    <div className="mx-auto max-w-3xl">
      <InventoryHeader active="none" title="New stock item" sub="Add anything the canteen buys: groceries, vegetables, gas, boxes." />
      <div className="mt-5">
        <ItemForm />
      </div>
    </div>
  )
}
