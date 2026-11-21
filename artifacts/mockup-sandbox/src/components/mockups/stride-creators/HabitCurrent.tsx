import './_group.css'
import { useState } from 'react'
import { CatalogPicker, Wizard } from './_primitives'
import { ru } from './_ru'

type HabitChoice = { id: string; title: string; mini: string; icon: string }

/** Initial custom-habit step, extracted from the Stride builder with local-only state. */
export function HabitCurrent() {
  const [title, setTitle] = useState('')
  const [selected, setSelected] = useState<HabitChoice | null>(null)
  const [custom, setCustom] = useState(true)

  const chooseHabit = (item: HabitChoice) => {
    setSelected(item)
    setCustom(false)
    setTitle(item.title)
  }
  const beginCustom = (value: string) => {
    setSelected(null)
    setCustom(true)
    setTitle(value)
  }

  return (
    <div className="stride-creators">
      <Wizard step={1} total={5} title={ru.habit.title} hint={ru.habit.hint} onBack={() => undefined} onNext={() => undefined} nextDisabled={!title.trim()}>
        {custom && (
          <label className="flex flex-col gap-0.5">
            <span className="px-1 text-caption text-label-secondary">{ru.habit.customLabel}</span>
            <input className="field" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ru.habit.whatPlaceholder} enterKeyHint="next" />
          </label>
        )}
        {selected && <p className="px-1 text-caption text-label-secondary">{ru.habit.selected}: <span className="font-semibold text-label">{selected.title}</span></p>}
        <CatalogPicker selectedId={selected?.id} onSelect={chooseHabit} onCustom={custom ? undefined : beginCustom} />
      </Wizard>
    </div>
  )
}
