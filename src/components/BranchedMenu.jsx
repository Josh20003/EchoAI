'use client';

import React, { isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import './BranchedMenu.css';

const DEFAULT_ITEMS = [];
const PAD = 6;
const MARK = 16;

const renderIcon = icon => isValidElement(icon) ? icon : null;
const toSet = open => new Set(Array.isArray(open) ? open : open >= 0 ? [open] : []);

export default function BranchedMenu({
  items = DEFAULT_ITEMS,
  defaultOpen = 0,
  defaultActive = '',
  onSelect,
  onToggle,
  color = '#f5f5f5',
  accentColor = '#f5f5f5',
  lineColor = '#3f3f46',
  width = 240,
  rowHeight = 36,
  indent = 40,
  trunk = 14,
  radius = 10,
  lineWidth = 1.5,
  fontSize = 14,
  drawDuration = 400,
  foldDuration = 300,
  className = '',
  activeValue,
  compact = false,
  ariaLabel = 'Navigation'
}) {
  const [open, setOpen] = useState(() => toSet(defaultOpen));
  const [internalActive, setActive] = useState(() => {
    if (defaultActive) return defaultActive;
    const first = items.find((it, i) => it.children && toSet(defaultOpen).has(i));
    return first?.children?.[0]?.value ?? '';
  });
  const active = activeValue ?? internalActive;
  const id = useId();
  const navRef = useRef(null);
  const heads = useRef([]);
  const markerRef = useRef(null);
  const latest = useRef({});
  latest.current = { onSelect, onToggle };

  const activeSection = items.findIndex(it => it.children?.some(kid => kid.value === active));
  const isSectionOpen = index => compact ? index === 0 : open.has(index);
  const markerShown = activeSection >= 0 && isSectionOpen(activeSection);
  useEffect(() => {
    if (activeSection < 0 || compact) return;
    setOpen(previous => previous.has(activeSection) ? previous : new Set([...previous, activeSection]));
  }, [activeSection, active, compact]);
  useLayoutEffect(() => {
    const place = glide => {
      const m = markerRef.current;
      const el = heads.current[activeSection];
      if (!m) return;
      const on = markerShown && el;
      if (!glide) m.style.transition = 'none';
      if (on) m.style.top = `${el.offsetTop + (el.offsetHeight - MARK) / 2}px`;
      m.toggleAttribute('data-on', Boolean(on));
      if (!glide) {
        void m.offsetHeight;
        m.style.transition = '';
      }
    };
    place(true);
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      place(false);
    });
    if (navRef.current) ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [activeSection, markerShown, items, fontSize, rowHeight, compact]);

  const select = (value, item) => {
    setActive(value);
    latest.current.onSelect?.(value, item);
  };
  const control = (item, { key, ...props }, content) => item.href ? (
    <a key={key} {...props} href={item.href} onClick={event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      props.onClick?.(event);
    }}>{content}</a>
  ) : <button key={key} {...props} type="button">{content}</button>;
  const toggle = i => {
    setOpen(prev => {
      const next = new Set(prev);
      const isOpen = !next.has(i);
      if (isOpen) next.add(i);
      else next.delete(i);
      latest.current.onToggle?.(i, isOpen);
      return next;
    });
  };

  const r = Math.min(radius, rowHeight / 2 - 2);
  const endX = indent - 8;
  const rowY = k => PAD + k * rowHeight + rowHeight / 2;
  const branch = k => `M ${trunk} ${rowY(k) - r} A ${r} ${r} 0 0 0 ${trunk + r} ${rowY(k)} H ${endX}`;
  const reach = k => `M ${trunk} 0 V ${rowY(k) - r} A ${r} ${r} 0 0 0 ${trunk + r} ${rowY(k)} H ${endX}`;
  const length = k => rowY(k) - r + (Math.PI * r) / 2 + (endX - trunk - r);

  return (
    <nav
      ref={navRef}
      className={`branched-menu${className ? ` ${className}` : ''}`}
      aria-label={ariaLabel}
      data-compact={compact ? '' : undefined}
      style={{
        '--bm-w': `${width}px`,
        '--bm-ink': color,
        '--bm-accent': accentColor,
        '--bm-line': lineColor,
        '--bm-font': `${fontSize}px`,
        '--bm-row': `${rowHeight}px`,
        '--bm-indent': `${indent}px`,
        '--bm-line-w': lineWidth,
        '--bm-draw': `${drawDuration}ms`,
        '--bm-fold': `${foldDuration}ms`
      }}
    >
      <span ref={markerRef} className="branched-menu__marker" aria-hidden="true" />
      {items.map((item, i) => {
        const kids = item.children;
        const isOpen = kids ? isSectionOpen(i) : false;
        const leafValue = item.value ?? item.label;
        const leafActive = !kids && leafValue === active;
        const bodyH = kids ? PAD * 2 + Math.max(kids.length, 1) * rowHeight : 0;
        const bodyId = `${id}-section-${i}`;
        const headerContent = <>{item.icon && <span className="branched-menu__head-icon" aria-hidden="true">{renderIcon(item.icon)}</span>}<span className="branched-menu__heading-label">{item.label}</span>{kids && <span className="branched-menu__chevron" aria-hidden="true">⌄</span>}</>;
        const headerProps = {
          ref: el => { heads.current[i] = el; },
          className: 'branched-menu__head',
          'aria-expanded': kids ? isOpen : undefined,
          'aria-controls': kids ? bodyId : undefined,
          'aria-current': leafActive ? 'page' : undefined,
          'data-active': leafActive ? '' : undefined,
          onClick: () => kids ? toggle(i) : select(leafValue, item)
        };
        return (
          <div key={item.value ?? item.label} className="branched-menu__section" data-open={isOpen ? '' : undefined}>
            {control(item, headerProps, headerContent)}
            {kids ? (
              <div className="branched-menu__body" id={bodyId} aria-hidden={!isOpen || undefined} inert={!isOpen ? '' : undefined}>
                <div className="branched-menu__fold">
                  <div className="branched-menu__tree" style={{ height: bodyH }}>
                    {kids.length > 0 && <svg className="branched-menu__lines" width={indent} height={bodyH} aria-hidden="true">
                      <path className="branched-menu__base" d={`M ${trunk} 0 V ${rowY(kids.length - 1) - r}`} />
                      {kids.map((kid, k) => (
                        <path key={kid.value} className="branched-menu__base" d={branch(k)} />
                      ))}
                      {kids.map((kid, k) => (
                        <path
                          key={kid.value}
                          className="branched-menu__reach"
                          d={reach(k)}
                          style={{
                            strokeDasharray: length(k),
                            strokeDashoffset: kid.value === active ? 0 : length(k)
                          }}
                        />
                      ))}
                    </svg>}
                    {kids.length === 0 && <p className="branched-menu__empty">{item.emptyLabel || 'No items yet.'}</p>}
                    {kids.map(kid => {
                      const itemControl = control(kid, {
                      key: kid.value,
                      className: 'branched-menu__item',
                      'aria-label': kid.label,
                      title: kid.label,
                      'aria-current': kid.value === active ? 'page' : undefined,
                      'data-active': kid.value === active ? '' : undefined,
                      'data-pinned': kid.pinned ? '' : undefined,
                      'aria-haspopup': kid.onContextMenu ? 'menu' : undefined,
                      'aria-expanded': kid.onContextMenu ? Boolean(kid.menuOpen) : undefined,
                      'aria-controls': kid.menuOpen ? 'conversation-actions-menu' : undefined,
                      'aria-description': kid.onContextMenu ? `${kid.pinned ? 'Pinned conversation. ' : ''}Right-click or press Shift+F10 for options.` : undefined,
                      tabIndex: isOpen ? 0 : -1,
                      onContextMenu: kid.onContextMenu,
                      onKeyDown: event => {
                        if (kid.onContextMenu && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) kid.onContextMenu(event);
                      },
                      onClick: () => select(kid.value, kid)
                    }, <>
                        {kid.icon ? (
                          <span className="branched-menu__icon" aria-hidden="true">
                            {renderIcon(kid.icon)}
                          </span>
                        ) : null}
                        <span className="branched-menu__label">{kid.label}</span>
                        {kid.endIcon && <span className="branched-menu__end-icon" aria-hidden="true">{renderIcon(kid.endIcon)}</span>}
                        {kid.badge != null && <span className="branched-menu__badge" aria-hidden="true">{kid.badge}</span>}
                        {kid.live && <span className="live-dot" aria-hidden="true" />}
                      </>
                    );
                      return kid.actions ? <div className="branched-menu__item-row" key={kid.value} data-active={kid.value === active ? '' : undefined} data-pinned={kid.pinned ? '' : undefined}>{itemControl}<span className="branched-menu__actions">{kid.actions}</span></div> : itemControl;
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
