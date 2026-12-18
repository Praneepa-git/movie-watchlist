import { useEffect, useId, useRef } from 'react'

function ConfirmationDialog({ title, children, confirmLabel, onConfirm, onCancel, pending, error }) {
  const dialogRef = useRef(null)
  const cancelRef = useRef(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const previousFocus = document.activeElement
    // Native modal behavior traps keyboard focus; default to Cancel for a destructive action.
    const dialog = dialogRef.current
    dialog.showModal()
    cancelRef.current?.focus()
    return () => {
      dialog.close()
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={pending}
      onCancel={(event) => { event.preventDefault(); if (!pending) onCancel() }}
      className="m-auto w-[calc(100%_-_2rem)] max-w-lg space-y-5 rounded-2xl border border-border bg-surface p-6 text-text backdrop:bg-background/80"
    >
      <h2 id={titleId} className="text-2xl">{title}</h2>
      <p id={descriptionId} className="text-text-secondary [overflow-wrap:anywhere]">{children}</p>
      {error && <p role="alert" className="text-rating [overflow-wrap:anywhere]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className="min-h-11 rounded-lg border border-border px-4 py-2 disabled:cursor-wait">Cancel</button>
        <button type="button" onClick={onConfirm} disabled={pending} className="button-primary disabled:cursor-wait">{pending ? 'Deleting...' : confirmLabel}</button>
      </div>
    </dialog>
  )
}

export default ConfirmationDialog
