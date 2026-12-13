import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './icons'
import './ConversationMenu.css'

export default function ConversationMenu({ target, conversation, onClose, onPin, onDelete, reduceMotion }) {
  const ref = useRef(null)
  const [position, setPosition] = useState({ x: target.x, y: target.y })
  useLayoutEffect(() => {
    const menu = ref.current
    if (!menu) return
    const bounds = menu.getBoundingClientRect()
    setPosition({ x: Math.max(8, Math.min(target.x, innerWidth - bounds.width - 8)), y: Math.max(8, Math.min(target.y, innerHeight - bounds.height - 8)) })
    menu.querySelector('button')?.focus()
  }, [target])
  useEffect(() => {
    const outside = event => { if (!ref.current?.contains(event.target)) onClose() }
    const dismiss = () => onClose()
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('blur', dismiss)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('blur', dismiss)
    }
  }, [onClose])
  const keyboard = event => {
    if (['Escape', 'Tab'].includes(event.key)) {
      event.preventDefault(); event.stopPropagation(); onClose(true); return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault(); event.stopPropagation()
    const buttons = [...ref.current.querySelectorAll('button')]
    const index = buttons.indexOf(document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    buttons[next]?.focus()
  }
  return createPortal(<div ref={ref} className="conversation-context-menu" id="conversation-actions-menu" role="menu" aria-label="Conversation options" data-reduced-motion={reduceMotion || undefined} style={{ left: position.x, top: position.y }} onKeyDown={keyboard} onContextMenu={event => event.preventDefault()}>
    <button type="button" role="menuitem" tabIndex={-1} onClick={onPin}><Icon name={conversation.pinned ? 'unpin' : 'pin'} size={16} />{conversation.pinned ? 'Unpin' : 'Pin'}</button>
    <button type="button" role="menuitem" tabIndex={-1} className="conversation-delete" onClick={onDelete}><Icon name="trash" size={16} />Delete</button>
  </div>, document.body)
}
