import { Plus } from 'lucide-react'
import { ru } from '../../content/ru'
import { IconButton } from '../../design/components'
import { openAddSheet } from '../../design/navigation'

/** Кнопка «+» в шапке вкладки: открывает общую шторку создания. */
export function AddButton() {
  return <IconButton icon={Plus} iconSize={21} label={ru.add.button} onClick={() => openAddSheet()} />
}
