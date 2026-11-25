// Окно «Добавить разделы»: подбор раздела и номеров, список к добавлению, добавление всего разом.
// В коде и данных раздел по-прежнему называется mark.

import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Divider,
  Group,
  Loader,
  Modal,
  Pill,
  Select,
  Stack,
  TagsInput,
  Text,
} from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useMemo, useState } from 'react'

import { useMarks } from '../../api/queries'
import { columnKey, columnLabel, columnsToAdd, expandMarkNumbers, type Column, type MatrixState } from '../matrix/model'
import { sectionsLabel } from './labels'

interface Props {
  opened: boolean
  onClose: () => void
  listUrl: string | null
  state: MatrixState
  onAdd: (columns: Column[]) => void
}

export function AddMarkModal({ opened, onClose, listUrl, state, onAdd }: Props) {
  const [markId, setMarkId] = useState<string | null>(null)
  const [tokens, setTokens] = useState<string[]>([])
  const [withoutNumber, setWithoutNumber] = useState(false)
  const [pending, setPending] = useState<Column[]>([])
  const [skipped, setSkipped] = useState<Column[]>([])
  const marks = useMarks(opened)

  const data = useMemo(
    () =>
      [...(marks.data ?? [])]
        .sort((a, b) => a.code.localeCompare(b.code, 'ru', { numeric: true }))
        .map((m) => ({ value: m.id, label: m.name && m.name !== m.code ? `${m.code} — ${m.name}` : m.code })),
    [marks.data],
  )

  const mark = marks.data?.find((m) => m.id === markId)
  const { numbers, invalid } = expandMarkNumbers(tokens)
  const canPick = Boolean(mark) && invalid.length === 0 && (withoutNumber || numbers.length > 0)

  function resetPicker() {
    setMarkId(null)
    setTokens([])
    setWithoutNumber(false)
  }

  function close() {
    resetPicker()
    setPending([])
    setSkipped([])
    onClose()
  }

  function pick() {
    if (!mark || !canPick) return
    // основной раздел без номера идёт первым, затем номера в порядке ввода
    const wanted = [...(withoutNumber ? [''] : []), ...numbers]
    const result = columnsToAdd(state, pending, { id: mark.id, name: mark.code }, wanted)
    setPending([...pending, ...result.add])
    setSkipped(result.skipped)
    resetPicker()
  }

  function remove(column: Column) {
    const key = columnKey(column)
    setPending(pending.filter((c) => columnKey(c) !== key))
  }

  function submit() {
    if (pending.length === 0) return
    onAdd(pending)
    close()
  }

  return (
    <Modal opened={opened} onClose={close} title="Добавить разделы" size="lg">
      <Stack>
        {marks.isError && (
          <Alert color="red" title="Не удалось загрузить разделы">
            {marks.error.message}
          </Alert>
        )}
        <Select
          label="Раздел"
          placeholder={marks.isLoading ? 'Загрузка…' : 'Выберите раздел'}
          data={data}
          value={markId}
          onChange={setMarkId}
          searchable
          nothingFoundMessage="Ничего не найдено"
          rightSection={marks.isLoading ? <Loader size="xs" /> : undefined}
          disabled={marks.isLoading}
          maxDropdownHeight={320}
          data-autofocus
        />
        <TagsInput
          label="Номера раздела"
          description="Числа 1–99 и диапазоны: 1, 2, 5-7. Enter, пробел или запятая — следующий номер"
          placeholder="Например: 1-3, 5"
          value={tokens}
          onChange={setTokens}
          splitChars={[',', ' ', ';']}
          acceptValueOnBlur
          clearable
          error={invalid.length ? `Неверные номера: ${invalid.join(', ')}` : null}
        />
        <Group justify="space-between">
          <Checkbox
            label="Без номера (основной раздел)"
            checked={withoutNumber}
            onChange={(e) => setWithoutNumber(e.currentTarget.checked)}
          />
          <Button variant="light" leftSection={<IconPlus size={16} />} onClick={pick} disabled={!canPick}>
            В список
          </Button>
        </Group>
        {skipped.length > 0 && (
          <Text size="sm" c="yellow.8">
            Уже есть в таблице или в списке, пропущено: {skipped.map(columnLabel).join(', ')}
          </Text>
        )}

        <Divider label="К добавлению" labelPosition="left" />
        {pending.length === 0 ? (
          <Text size="sm" c="dimmed">
            Список пуст: выберите раздел и номера, затем нажмите «В список».
          </Text>
        ) : (
          <Pill.Group>
            {pending.map((column) => (
              <Pill
                key={columnKey(column)}
                size="md"
                withRemoveButton
                onRemove={() => remove(column)}
                // по умолчанию крестик скрыт от экранного диктора и клавиатуры
                removeButtonProps={{ 'aria-hidden': false, tabIndex: 0, 'aria-label': `Убрать ${columnLabel(column)}` }}
              >
                {columnLabel(column)}
              </Pill>
            ))}
          </Pill.Group>
        )}

        <Group justify="space-between">
          {listUrl ? (
            <Anchor href={listUrl} target="_blank" size="sm">
              Перейти к списку
            </Anchor>
          ) : (
            <span />
          )}
          <Group>
            <Button variant="default" onClick={close}>
              Отмена
            </Button>
            <Button onClick={submit} disabled={pending.length === 0}>
              {pending.length ? `Добавить ${sectionsLabel(pending.length)}` : 'Добавить'}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  )
}
