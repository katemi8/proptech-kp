import { Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Modal } from './ui'
import { deleteSettlement, fetchWhitelist } from '../lib/dataApi'
import { InlineDeleteConfirm } from './InlineDeleteConfirm'
import type { UkWorkspaceOption } from './UkWorkspaceSwitcher'

export type UkManageSettlementRow = UkWorkspaceOption & {
  uk_contacts: string
  residentCount: number | null
}

type UkManageSettlementsModalProps = {
  settlements: Array<UkWorkspaceOption & { uk_contacts: string }>
  selectedId: string | null
  onClose: () => void
  onChanged: (options?: { deletedId?: string }) => Promise<void>
  onNotice: (message: string) => void
  onEdit: (row: { settlement_id: string; settlement_name: string; uk_contacts: string }) => void
}

export function UkManageSettlementsModal({
  settlements,
  selectedId,
  onClose,
  onChanged,
  onNotice,
  onEdit,
}: UkManageSettlementsModalProps) {
  const [rows, setRows] = useState<UkManageSettlementRow[]>(
    settlements.map((row) => ({ ...row, residentCount: null })),
  )
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const soleCommunity = rows.length <= 1

  useEffect(() => {
    let cancelled = false
    setRows(settlements.map((row) => ({ ...row, residentCount: null })))
    void Promise.all(
      settlements.map(async (row) => {
        try {
          const list = await fetchWhitelist(row.settlement_id)
          return { ...row, residentCount: list.length }
        } catch {
          return { ...row, residentCount: null }
        }
      }),
    ).then((loaded) => {
      if (!cancelled) setRows(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [settlements])

  async function onDelete(id: string) {
    setBusyId(id)
    setError('')
    try {
      await deleteSettlement(id)
      const nextRows = rows.filter((row) => row.settlement_id !== id)
      setRows(nextRows)
      setConfirmDeleteId(null)
      onNotice('Сообщество удалено')
      await onChanged({ deletedId: id })
      if (nextRows.length === 0) onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить')
    } finally {
      setBusyId(null)
    }
  }

  function openEdit(row: UkManageSettlementRow) {
    onEdit({
      settlement_id: row.settlement_id,
      settlement_name: row.settlement_name,
      uk_contacts: row.uk_contacts,
    })
  }

  return (
    <Modal title="Управление сообществами" onClose={onClose}>
      <p className="mb-3 text-sm text-stone-600">
        Удаление сообщества удаляет все связанные данные: жителей, пропуска, новости и обращения.
      </p>
      {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <ul className="space-y-3">
        {rows.map((row) => {
          const isSelected = row.settlement_id === selectedId
          const confirmActive = confirmDeleteId === row.settlement_id
          return (
            <li
              key={row.settlement_id}
              className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              {confirmActive ? (
                <div className="space-y-3">
                  <p className="font-semibold text-pine-900">
                    {row.settlement_name}
                    {isSelected && <span className="ml-2 text-xs font-normal text-stone-500">(текущее)</span>}
                  </p>
                  <InlineDeleteConfirm
                    active
                    layout="stacked"
                    message="Удалить КП и все связанные данные?"
                    confirmLabel="Удалить"
                    onConfirm={() => void onDelete(row.settlement_id)}
                    onCancel={() => setConfirmDeleteId(null)}
                    busy={busyId === row.settlement_id}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-pine-900">
                      {row.settlement_name}
                      {isSelected && <span className="ml-2 text-xs font-normal text-stone-500">(текущее)</span>}
                    </p>
                    <p className="mt-1 text-sm text-stone-600">
                      {row.residentCount === null ? 'Жители: …' : `Жителей в списке: ${row.residentCount}`}
                    </p>
                  </div>
                  <div className="shrink-0 self-start sm:self-center">
                    {soleCommunity ? (
                      <div className="flex flex-col gap-2 sm:items-end">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            disabled={busyId !== null}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 text-pine-800 hover:bg-pine-50 disabled:opacity-60"
                            aria-label={`Редактировать ${row.settlement_name}`}
                          >
                            <Pencil className="h-5 w-5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled
                            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-300"
                            aria-label="Удалить сообщество"
                          >
                            <Trash2 className="h-5 w-5" aria-hidden />
                          </button>
                        </div>
                        <p className="text-xs text-stone-500">Нельзя удалить единственное сообщество</p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          disabled={busyId !== null}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 text-pine-800 hover:bg-pine-50 disabled:opacity-60"
                          aria-label={`Редактировать ${row.settlement_name}`}
                        >
                          <Pencil className="h-5 w-5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(row.settlement_id)}
                          disabled={busyId !== null}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 text-red-700 hover:bg-red-50 disabled:opacity-60"
                          aria-label={`Удалить ${row.settlement_name}`}
                        >
                          <Trash2 className="h-5 w-5" aria-hidden />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}