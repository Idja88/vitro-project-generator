import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { mockApi, renderWithProviders } from '../../test/render'
import { emptyState, type MatrixState } from '../matrix/model'
import { AddMarkModal } from './AddMarkModal'
import { sectionsLabel } from './labels'

const MARKS = [
  { id: 'M1', code: 'АР', name: 'Архитектурные решения' },
  { id: 'M2', code: 'КЖ', name: 'Конструкции железобетонные' },
]

function setup(state: MatrixState = emptyState()) {
  mockApi({ 'GET marks': MARKS })
  const onAdd = vi.fn()
  renderWithProviders(<AddMarkModal opened onClose={vi.fn()} listUrl={null} state={state} onAdd={onAdd} />)
  return { onAdd, user: userEvent.setup() }
}

async function chooseSection(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(await screen.findByPlaceholderText('Выберите раздел'))
  await user.click(await screen.findByRole('option', { name: label }))
}

const numbersInput = () => screen.getByPlaceholderText('Например: 1-3, 5')
const withoutNumber = () => screen.getByRole('checkbox', { name: 'Основной раздел (без номера)' })

describe('AddMarkModal: пакетное добавление разделов', () => {
  it('раздел с номерами и диапазоном, затем ещё один без номера — добавляются разом', async () => {
    const { onAdd, user } = setup()

    await chooseSection(user, 'АР — Архитектурные решения')
    await user.type(numbersInput(), '1-2,4,')
    await user.click(withoutNumber())
    await user.click(screen.getByRole('button', { name: 'В список' }))

    await chooseSection(user, 'КЖ — Конструкции железобетонные')
    await user.click(withoutNumber())
    await user.click(screen.getByRole('button', { name: 'В список' }))

    await user.click(screen.getByRole('button', { name: 'Добавить 5 разделов' }))

    expect(onAdd).toHaveBeenCalledWith([
      { id: 'M1', name: 'АР', number: '' },
      { id: 'M1', name: 'АР', number: '1' },
      { id: 'M1', name: 'АР', number: '2' },
      { id: 'M1', name: 'АР', number: '4' },
      { id: 'M2', name: 'КЖ', number: '' },
    ])
  })

  it('неверные номера подсвечиваются и не дают добавить в список', async () => {
    const { user } = setup()

    await chooseSection(user, 'АР — Архитектурные решения')
    await user.type(numbersInput(), '0,')

    expect(screen.getByText('Неверные номера: 0')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'В список' })).toBeDisabled()
  })

  it('разделы, которые уже есть в таблице, пропускаются с пояснением', async () => {
    const { user } = setup({ ...emptyState(), columns: [{ id: 'M1', name: 'АР', number: '1' }] })

    await chooseSection(user, 'АР — Архитектурные решения')
    await user.type(numbersInput(), '1-2,')
    await user.click(screen.getByRole('button', { name: 'В список' }))

    expect(screen.getByText(/пропущено: АР1/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Добавить 1 раздел' })).toBeEnabled()
  })

  it('раздел из списка можно убрать', async () => {
    const { user } = setup()

    await chooseSection(user, 'АР — Архитектурные решения')
    await user.type(numbersInput(), '1-2,')
    await user.click(screen.getByRole('button', { name: 'В список' }))
    await user.click(screen.getByRole('button', { name: 'Убрать АР1' }))

    expect(screen.queryByText('АР1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Добавить 1 раздел' })).toBeEnabled()
  })
})

describe('sectionsLabel', () => {
  it.each([
    [1, '1 раздел'],
    [3, '3 раздела'],
    [5, '5 разделов'],
    [11, '11 разделов'],
    [21, '21 раздел'],
    [24, '24 раздела'],
  ])('%i → %s', (count, label) => {
    expect(sectionsLabel(count)).toBe(label)
  })
})
