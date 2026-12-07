import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  Paper,
  Stack,
  Text,
  Title,
  Tooltip,
} from '@mantine/core'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconCheck, IconFileSpreadsheet, IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useReducer, useState } from 'react'

import { api, ApiError } from '../../api/client'
import { useApplyStructure, useConfig, usePreview, useProject } from '../../api/queries'
import type { ApplyResult, SelectionMatrix } from '../../api/types'
import { MatrixTable } from '../matrix/MatrixTable'
import { buildSelectionMatrix, duplicateRows, emptyState, matrixReducer, stateFromMatrix } from '../matrix/model'
import { AddMarkModal } from './AddMarkModal'
import { AddObjectsModal } from './AddObjectsModal'
import { PreviewModal } from './PreviewModal'

function notifyError(title: string, error: unknown) {
  notifications.show({ color: 'red', title, message: error instanceof Error ? error.message : String(error) })
}

export function ProjectPage({ projectId }: { projectId: string }) {
  const project = useProject(projectId)
  const config = useConfig()
  const preview = usePreview(projectId)
  const apply = useApplyStructure(projectId)

  const [state, dispatch] = useReducer(matrixReducer, undefined, emptyState)
  const [modal, setModal] = useState<'objects' | 'mark' | 'preview' | null>(null)
  const [pending, setPending] = useState<SelectionMatrix | null>(null)
  // created: структура создавалась впервые — запоминаем до сохранения, потом проект перечитывается
  const [result, setResult] = useState<(ApplyResult & { created: boolean }) | null>(null)
  const [exporting, setExporting] = useState(false)

  // Состояние редактора пересобирается из сохранённой матрицы при загрузке и после сохранения
  useEffect(() => {
    if (project.data) dispatch({ type: 'reset', state: stateFromMatrix(project.data.matrix) })
  }, [project.data, project.dataUpdatedAt])

  if (project.isPending) {
    return (
      <Center h="60vh">
        <Loader />
      </Center>
    )
  }

  if (project.isError) {
    const unauthorized = project.error instanceof ApiError && project.error.status === 401
    return (
      <Alert color="red" title={unauthorized ? 'Нет авторизации' : 'Не удалось загрузить проект'} maw={640} mx="auto" mt="xl">
        {unauthorized
          ? 'Сессия Vitro-CAD не найдена или истекла. Откройте генератор заново из карточки проекта в Vitro-CAD.'
          : project.error.message}
      </Alert>
    )
  }

  const data = project.data
  const selectionCount = state.selectedRows.size + state.selectedColumns.size

  function startApply() {
    const matrix = buildSelectionMatrix(state, data.matrix, { id: data.id, name: data.name })
    if (matrix.objects.length === 0) {
      notifications.show({
        color: 'yellow',
        title: 'Нечего сохранять',
        message: 'Отметьте хотя бы один раздел у объекта.',
      })
      return
    }
    preview.mutate(matrix, {
      onSuccess: () => {
        setPending(matrix)
        setModal('preview')
      },
      onError: (error) => notifyError('Не удалось подготовить изменения', error),
    })
  }

  function confirmApply() {
    if (!pending) return
    // Папки не менялись (например, только перестановка строк и столбцов): окно «Готово» не нужно
    const summary = preview.data?.summary
    const onlyMatrix = summary !== undefined && summary.create + summary.remove + summary.restore === 0
    const created = !data.isGenerated
    apply.mutate(pending, {
      onSuccess: (res) => {
        setModal(null)
        setPending(null)
        if (onlyMatrix) {
          notifications.show({ color: 'teal', message: 'Матрица сохранена' })
        } else {
          setResult({ ...res, created })
        }
      },
      onError: (error) => notifyError('Не удалось создать структуру', error),
    })
  }

  function confirmDelete() {
    modals.openConfirmModal({
      title: 'Удалить выбранное?',
      children: (
        <Text size="sm">
          Из матрицы будут убраны выбранные строки и столбцы ({selectionCount}). Папки в Vitro-CAD удалятся только
          после сохранения структуры.
        </Text>
      ),
      labels: { confirm: 'Удалить', cancel: 'Отмена' },
      confirmProps: { color: 'red' },
      onConfirm: () => dispatch({ type: 'deleteSelected' }),
    })
  }

  async function exportF10() {
    setExporting(true)
    try {
      await api.downloadF10(data.id)
    } catch (error) {
      notifyError('Не удалось выгрузить Ф10', error)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Stack gap="md">
      <Paper withBorder radius="md" p="md">
        <Stack gap="md">
          <Group justify="space-between" align="flex-start" wrap="wrap">
            <Title order={3}>{data.name}</Title>
            <Badge variant="dot" size="sm" color={data.isGenerated ? 'teal' : 'gray'}>
              {data.isGenerated ? 'Структура создана' : 'Структура ещё не создана'}
            </Badge>
          </Group>
          <Group justify="space-between" align="flex-end" wrap="wrap">
            <Group gap="xs">
              {data.code && (
                <Badge variant="light" color="gray" fw={800}>
                  КОД: {data.code}
                </Badge>
              )}
              {data.chief && (
                <Badge variant="light" color="gray" fw={800}>
                  ГИП: {data.chief}
                </Badge>
              )}
            </Group>
            <Group gap="xs">
              <Button color="teal" leftSection={<IconCheck size={16} />} onClick={startApply} loading={preview.isPending}>
                {data.isGenerated ? 'Обновить структуру' : 'Создать структуру'}
              </Button>
              <Tooltip label={data.matrix ? 'Выгрузить форму 10' : 'Сначала создайте структуру'} withArrow>
                <ActionIcon
                  variant="light"
                  size="input-sm"
                  onClick={exportF10}
                  loading={exporting}
                  disabled={!data.matrix}
                  aria-label="Выгрузить форму 10"
                >
                  <IconFileSpreadsheet size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>
          </Group>
        </Stack>
      </Paper>

      <Group justify="space-between">
        <Group gap="xs">
          <Button variant="light" leftSection={<IconPlus size={16} />} onClick={() => setModal('objects')}>
            Объект
          </Button>
          <Button variant="light" leftSection={<IconPlus size={16} />} onClick={() => setModal('mark')}>
            Раздел
          </Button>
          <Button
            variant="light"
            color="red"
            leftSection={<IconTrash size={16} />}
            disabled={selectionCount === 0}
            onClick={confirmDelete}
          >
            Удалить выбранное{selectionCount ? ` (${selectionCount})` : ''}
          </Button>
          {selectionCount > 0 && (
            <Button variant="subtle" color="gray" onClick={() => dispatch({ type: 'clearSelection' })}>
              Снять выделение
            </Button>
          )}
        </Group>
        <Text size="sm" c="dimmed">
          Объектов: {state.rows.length} · Разделов: {state.columns.length}
        </Text>
      </Group>

      <MatrixTable state={state} dispatch={dispatch} />

      <AddObjectsModal
        opened={modal === 'objects'}
        onClose={() => setModal(null)}
        parentId={data.objectParentId}
        listUrl={config.data?.objectListUrl ?? null}
        state={state}
        onAdd={(rows) => {
          const duplicates = duplicateRows(state, rows)
          if (duplicates.length) {
            notifications.show({
              color: 'yellow',
              message: `Уже в таблице: ${duplicates.map((r) => r.name).join(', ')}`,
            })
          }
          dispatch({ type: 'addRows', rows })
        }}
      />
      <AddMarkModal
        opened={modal === 'mark'}
        onClose={() => setModal(null)}
        listUrl={config.data?.markListUrl ?? null}
        state={state}
        onAdd={(columns) => dispatch({ type: 'addColumns', columns })}
      />
      <PreviewModal
        opened={modal === 'preview'}
        preview={preview.data}
        submitting={apply.isPending}
        isUpdate={data.isGenerated}
        onClose={() => setModal(null)}
        onConfirm={confirmApply}
      />
      <Modal opened={result !== null} onClose={() => setResult(null)} title="Готово">
        <Stack>
          <Text>
            Структура проекта «{result?.matrix.name}» успешно {result?.created ? 'создана' : 'обновлена'}.
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setResult(null)}>
              Закрыть
            </Button>
            {result?.project_link && (
              <Button component="a" href={result.project_link} target="_blank" onClick={() => setResult(null)}>
                Открыть в Vitro-CAD
              </Button>
            )}
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
