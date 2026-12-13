import React from 'react'
import { fileFamily, formatSize, sortFiles } from './library'
import { useWorkspace } from './store'
import { Link } from './router'
import { FileBadge, PageHeading } from './ui'
import Icon from './icons'

const chartColors = ['#ad61ff', '#cf99ff', '#7759da', '#7b92f7', '#e4ccff', '#524184', '#a3a4bc']
export default function StoragePage() {
  const { files, categories, used, capacity, storage } = useWorkspace()
  const cloudBytes = files.filter(file => file.storage === 'r2').reduce((sum, file) => sum + file.size, 0)
  const percentage = storage === 'r2' ? 100 * cloudBytes / (used || 1) : Math.min(100, used / (capacity || 1) * 100)
  const types = ['PDF', 'DOCX', 'XLSX', 'PPTX', 'Images', 'TXT', 'Other'].map((type, index) => ({ name: type, size: files.filter(file => fileFamily(file.type) === type).reduce((sum, file) => sum + file.size, 0), color: chartColors[index] })).filter(group => group.size > 0)
  let position = 0
  const gradient = types.map(type => { const start = position; position += type.size / (used || 1) * 100; return `${type.color} ${start}% ${position}%` }).join(', ')
  const byCategory = categories.map(category => ({ ...category, size: files.filter(file => file.categoryId === category.id).reduce((sum, file) => sum + file.size, 0) })).sort((a, b) => b.size - a.size)
  return <section className="page-content storage-page"><PageHeading title="Storage Overview" subtitle="Your storage usage and file statistics." /><div className="stats-grid"><div className="stat-card"><Icon name="file" /><strong>{files.length}</strong><span>Total Files</span></div><div className="stat-card"><Icon name="database" /><strong>{formatSize(used)}</strong><span>Storage Used</span></div><div className="stat-card"><Icon name="cloud" /><strong>{storage === 'r2' ? 'Cloudflare R2' : formatSize(Math.max(0, capacity - used))}</strong><span>{storage === 'r2' ? 'New uploads' : 'Available on disk'}</span></div><div className="stat-card stat-percentage"><Icon name="chart" /><strong>{percentage.toFixed(0)}<small>%</small></strong><span>{storage === 'r2' ? 'Share of saved bytes on R2' : 'Share of available space used'}</span><div className="progress-track"><span style={{ width: percentage + '%' }} /></div></div></div>
    <div className="storage-chart-grid"><section className="panel"><h2>Storage by File Type</h2><div className="donut-layout"><div className="storage-donut" role="img" aria-label={types.map(type => `${type.name}: ${formatSize(type.size)}`).join(', ')} style={{ background: gradient ? `conic-gradient(${gradient})` : '#242238' }}><div><strong>{formatSize(used)}</strong><span>Total used</span></div></div><div className="chart-legend">{types.map(type => <div key={type.name}><span style={{ background: type.color }} /><span>{type.name}</span><strong>{(type.size / (used || 1) * 100).toFixed(0)}%</strong></div>)}</div></div></section><section className="panel"><h2>Storage by Category</h2><div className="category-bars">{byCategory.map(category => <Link key={category.id} to={`/categories/${category.id}`}><div><span>{category.name}</span><span>{formatSize(category.size)}</span></div><div className="progress-track"><span style={{ width: `${Math.max(0, category.size / (used || 1) * 100)}%`, background: category.color }} /></div></Link>)}</div></section></div>
    <div className="storage-chart-grid storage-lists">{[['Largest Files', 'largest'], ['Recently Uploaded', 'newest']].map(([title, sort]) => <section className="panel" key={title}><div className="panel-heading"><h2>{title}</h2><Link to="/files">View all <Icon name="arrow" size={14} /></Link></div>{sortFiles(files, sort).slice(0, 4).map(file => <Link className="storage-file-row" to={`/files/${file.id}`} key={file.id}><FileBadge file={file} small /><span>{file.name}</span><small>{formatSize(file.size)}</small><Icon name="chevron" size={14} /></Link>)}</section>)}</div>
    <div className="storage-disclaimer"><Icon name="info" size={16} /><span>{storage === 'r2' ? 'New uploads go to the private R2 bucket. Earlier local files remain on the server.' : 'Storage totals cover My Files. Available space is shared with everything else on the server drive.'}</span></div>
  </section>
}
