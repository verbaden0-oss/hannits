import { describe, expect, it } from 'vitest'
import { auditSource, lex } from './audit_stride'

const rules = (relPath: string, src: string) => auditSource(relPath, src).map((f) => `${f.rule}:${f.line}`)

describe('audit_stride: лексер', () => {
  it('отделяет строки, комментарии, регулярки и шаблоны', () => {
    const src = [
      "const a = 'строка' // комментарий с any",
      'const re = /a\'b"c/g',
      'const t = `x ${a + `вложенный ${1}`} y`',
      '/* блок */ const d = 4 / 2',
    ].join('\n')
    const kinds = lex(src).map((s) => s.kind)
    expect(kinds).toContain('string')
    expect(kinds).toContain('comment')
    expect(kinds).toContain('regex')
    expect(kinds.filter((k) => k === 'template').length).toBeGreaterThanOrEqual(3)
    // «4 / 2» — деление, а не регулярка
    expect(lex(src).filter((s) => s.kind === 'regex')).toHaveLength(1)
  })

  it('JSX: закрывающий тег и самозакрытие — не регулярки', () => {
    const src = '<div className="a"><Icon icon={X} /></div>'
    expect(lex(src).some((s) => s.kind === 'regex')).toBe(false)
  })
})

describe('audit_stride: правила', () => {
  it('no-any: код — да; комментарий и строка — нет', () => {
    expect(rules('src/state/x.ts', 'const x: any = 1')).toEqual(['no-any:1'])
    expect(rules('src/state/x.ts', "// any\nconst s = 'as any'")).toEqual([])
    expect(rules('src/state/x.ts', 'f(x as never)')).toEqual(['no-any:1'])
    expect(rules('src/state/x.ts', '// @ts-ignore\nf()')).toEqual(['no-any:1'])
  })

  it('engine-impure: только в движке, кроме dates.ts и комментариев', () => {
    expect(rules('src/engine/a.ts', 'export const t = () => Date.now()')).toEqual(['engine-impure:1'])
    expect(rules('src/engine/a.ts', '// Date.now() нельзя\nexport const r = (rng: () => number) => rng()')).toEqual([])
    expect(rules('src/engine/dates.ts', 'export const t = () => new Date()')).toEqual([])
    expect(rules('src/state/a.ts', 'const t = Date.now()')).toEqual([])
  })

  it('слои: экран не берёт значения из db; типы можно', () => {
    expect(rules('src/screens/a/index.tsx', "import { db } from '../../db/schema'")).toEqual(['layer-screens-db:1'])
    expect(rules('src/screens/a/index.tsx', "import type { Habit } from '../../db/types'")).toEqual([])
    expect(rules('src/screens/a/index.tsx', "import {\n  type Habit,\n  type Skill,\n} from '../../db/types'")).toEqual([])
    expect(rules('src/engine/a.ts', "import { useState } from 'react'")).toEqual(['layer-engine-import:1'])
    expect(rules('src/engine/a.ts', "import type { Weekday } from '../db/types'")).toEqual([])
    expect(rules('src/state/a.ts', "import { TodayScreen } from '../screens/today'")).toEqual(['layer-state-screens:1'])
  })

  it('тексты: словарь ru и тесты разрешены; кириллица в JSX и строках вне словаря — долг', () => {
    expect(rules('src/screens/a.tsx', 'export function A() {\n  return <p>Привет</p>\n}')).toEqual(['text-outside-ru:2'])
    expect(rules('src/engine/a.ts', "export const n = 'Знакомство'")).toEqual(['text-outside-ru:1'])
    expect(rules('src/content/ru.ts', "export const ru = { a: 'Привет' }")).toEqual([])
    expect(rules('src/content/ru/today.ts', "export const today = { title: 'Привет' }")).toEqual([])
    expect(rules('src/content/ru-extra.ts', "export const label = 'Привет'")).toEqual(['text-outside-ru:1'])
    expect(rules('src/screens/a.tsx', '/** Экран */\nexport function A() { return null }')).toEqual([])
  })

  it('токены: px и цвета в классах, размеры только внутри style', () => {
    expect(rules('src/screens/a.tsx', '<div className="size-[52px] top-[calc(var(--x)+2px)]" />')).toEqual(['px-arbitrary:1'])
    expect(rules('src/screens/a.tsx', '<span className="bg-white" />')).toEqual(['raw-color:1'])
    expect(rules('src/screens/a.tsx', '<path stroke="white" />')).toEqual(['raw-color:1'])
    expect(rules('src/screens/a.tsx', '<div style={{ width: 52 }} />')).toEqual(['inline-size:1'])
    expect(rules('src/screens/a.tsx', '<motion.div dragConstraints={{ top: 0, bottom: 0 }} />')).toEqual([])
    expect(rules('src/screens/a.tsx', '<b className="active:scale-95" />')).toEqual(['press-scale:1'])
  })

  it('пустой catch — ошибка; catch с комментарием — нет', () => {
    expect(rules('src/state/a.ts', 'try { f() } catch {}')).toEqual(['empty-catch:1'])
    expect(rules('src/state/a.ts', 'try { f() } catch {\n  /* приватный режим */\n}')).toEqual([])
  })

  it('audit-allow подавляет находку на своей и следующей строке', () => {
    expect(rules('src/screens/a.tsx', '// audit-allow: px-arbitrary — системный размер iOS\n<div className="h-[31px]" />')).toEqual([])
  })

  it('CSS: hex и px ≥ 3 вне tokens.css; определения --токенов и волосяные линии — нет', () => {
    expect(rules('src/index.css', 'a { color: #fff; padding: 12px; border: 1px solid; }')).toEqual(['css-raw-value:1'])
    expect(rules('src/index.css', '@theme {\n  --spacing: 8px;\n}')).toEqual([])
    expect(rules('src/design/tokens.css', ':root { --x: #fff; }')).toEqual([])
  })
})
