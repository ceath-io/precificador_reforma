'use client'

// Modal leve, local ao módulo. Overlay, Esc fecha, trava o scroll do body.
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  /** Modal largo (picker de NF-e com tabela) — sem a prop, segue o max-w-lg dos diálogos comuns. */
  wide?: boolean
}

export function Modal({ open, onClose, title, children, wide }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handler)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="prec-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto py-12 px-4"
      style={{ background: 'rgba(5,5,5,0.62)' }}
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose()
      }}
    >
      <div className={`relative w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} my-auto overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--sombra-2)]`}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <h2 id="prec-modal-title" className="text-[0.9375rem] font-semibold text-[var(--fg)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-md p-1 text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
