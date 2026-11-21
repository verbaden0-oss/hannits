import './_group.css'
import { useState } from 'react'
import { Segmented, Wizard } from './_primitives'
import { ru } from './_ru'

type SkillKind = 'skill' | 'hobby' | 'habit'

/** Initial skill-builder step; persistence and routing are intentionally local no-op stubs. */
export function SkillCurrent() {
  const [kind, setKind] = useState<SkillKind>('skill')
  const [title, setTitle] = useState('')

  return (
    <div className="stride-creators">
      <Wizard
        step={1}
        total={5}
        title={ru.skill.title}
        hint={ru.skill.hint}
        onBack={() => undefined}
        onNext={() => undefined}
        nextDisabled={kind === 'habit' || title.trim().length === 0}
      >
        <Segmented
          label={ru.skill.title}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'skill', label: ru.skill.kinds.skill },
            { value: 'hobby', label: ru.skill.kinds.hobby },
            { value: 'habit', label: ru.skill.kinds.habit },
          ]}
        />
        <input className="field text-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ru.skill.placeholder} autoFocus />
      </Wizard>
    </div>
  )
}
