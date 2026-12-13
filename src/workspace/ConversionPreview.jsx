import React, { useCallback, useEffect, useRef, useState } from 'react'
import Icon from './icons'
import './ConversionPreview.css'

async function openDocument(blob, type, signal) {
  signal.throwIfAborted()
  if (!blob?.size) throw new Error('File unavailable')
  if (['JPG', 'JPEG', 'PNG'].includes(type)) {
    const image = blob.slice(0, blob.size, type === 'PNG' ? 'image/png' : 'image/jpeg')
    return { unit: 'Image', count: 1, page: () => ({ blocks: [image] }) }
  }
  if (type !== 'PDF') {
    const { conversionArchive } = await import('./conversionArchive')
    const bytes = await blob.arrayBuffer()
    signal.throwIfAborted()
    return conversionArchive(new Uint8Array(bytes), type)
  }

  const [pdf, worker, data] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'), blob.arrayBuffer(),
  ])
  signal.throwIfAborted()
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdf.getDocument({ data, isEvalSupported: false, maxImageSize: 16_000_000 })
  signal.addEventListener('abort', () => task.destroy().catch(() => {}), { once: true })
  const doc = await task.promise
  return { unit: 'Page', count: doc.numPages, page: async index => ({ pdf: await doc.getPage(index + 1) }) }
}

function PdfCanvas({ page, label, onError }) {
  const ref = useRef(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    let active = true
    let render
    async function draw() {
      const { width, height } = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: 1800 / Math.max(width, height) })
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      render = page.render({ canvas, viewport })
      await render.promise
      if (active) setReady(true)
    }
    draw().catch(() => { if (active) onError() })
    return () => {
      active = false
      render?.cancel()
      page.cleanup()
    }
  }, [page, onError])
  return <>
    {!ready && <div className="preview-status" role="status">Rendering page…</div>}
    <canvas ref={ref} hidden={!ready} role="img" aria-label={label} />
  </>
}

function PreviewImage({ blob, label, onError }) {
  const ref = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={ref} alt={label} onError={onError} />
}

function PreviewPage({ doc, index, label, simple, zoom }) {
  const [page, setPage] = useState(null)
  const [failed, setFailed] = useState(false)
  const fail = useCallback(() => setFailed(true), [])
  useEffect(() => {
    let active = true
    async function show() {
      try {
        const content = await doc.page(index)
        if (active) setPage(content)
      } catch { if (active) setFailed(true) }
    }
    show()
    return () => { active = false }
  }, [doc, index])

  if (failed) return <Unavailable />
  if (!page) return <Loading />
  return <div className="preview-window" role="region" aria-label={label} tabIndex={0}>
    <div className={simple ? 'preview-paper preview-office' : 'preview-paper'} style={{ width: zoom + '%', fontSize: 13 * zoom / 100 }}>
      {page.pdf && <PdfCanvas page={page.pdf} label={label} onError={fail} />}
      {page.blocks?.map((block, i) => typeof block === 'string'
        ? <p key={i}>{block}</p>
        : <PreviewImage key={i} blob={block} label={label} onError={fail} />)}
      {page.rows && <>
        {page.limited && <p>Preview limited to the first 200 rows and 30 columns.</p>}
        <table><tbody>{page.rows.map((row, i) => <tr key={i}>
          {row.map((cell, j) => <td key={j}>{cell}</td>)}
        </tr>)}</tbody></table>
      </>}
    </div>
  </div>
}

function Loading() {
  return <div className="preview-status" role="status">Opening preview…</div>
}
function Unavailable() {
  return <div className="preview-status" role="status">Preview unavailable. Try downloading the file to open it.</div>
}
function Control({ icon, label, ...props }) {
  return <button type="button" title={label} aria-label={label} {...props}><Icon name={icon} size={16} /></button>
}

export default function ConversionPreview({ source, file, id }) {
  const ref = useRef(null)
  const [doc, setDoc] = useState(null)
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(100)
  const [failed, setFailed] = useState(false)
  const simple = file.type === 'DOCX' || file.type === 'XLSX'

  useEffect(() => {
    ref.current.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    const controller = new AbortController()
    const { signal } = controller
    source.then(blob => openDocument(blob, file.type, signal))
      .then(result => { if (!signal.aborted) setDoc(result) })
      .catch(() => { if (!signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [source, file.type])

  const position = doc && doc.unit + ' ' + (index + 1) + ' of ' + doc.count
  return <section ref={ref} className="conversion-preview" id={id} aria-label={'Preview of ' + file.name}>
    {failed ? <Unavailable /> : !doc ? <Loading /> : <>
      <div className="preview-toolbar">
        <div>
          {doc.count > 1 && <Control icon="back" label="Previous page" disabled={!index} onClick={() => setIndex(index - 1)} />}
          <span aria-live="polite">{position}</span>
          {doc.count > 1 && <Control icon="arrow" label="Next page" disabled={index + 1 === doc.count} onClick={() => setIndex(index + 1)} />}
        </div>
        {simple && <span className="preview-format">Simplified preview</span>}
        <div>
          <Control icon="zoomOut" label="Zoom out" disabled={zoom <= 75} onClick={() => setZoom(zoom - 25)} />
          <button type="button" aria-label="Fit to width" title="Fit to width" onClick={() => setZoom(100)}>{zoom}%</button>
          <Control icon="zoomIn" label="Zoom in" disabled={zoom >= 250} onClick={() => setZoom(zoom + 25)} />
        </div>
      </div>
      <PreviewPage key={index} doc={doc} index={index} label={file.name + ', ' + position} zoom={zoom} simple={simple} />
    </>}
  </section>
}
