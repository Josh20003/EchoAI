import React, { useEffect, useMemo, useState } from 'react'
import Icon from './icons'
import { useWorkspace } from './store'
import { Link, useRouter } from './router'
import { fileFamily, recentGroup, sortFiles } from './library'
import { Button, EmptyState, FileCollection, IconButton, PageHeading, SearchBox, SortSelect, ViewToggle } from './ui'
import GooeyNav from '../components/GooeyNav'
import useSystemReducedMotion from './useSystemReducedMotion'

const FILE_TYPES = ['All Files', 'PDF', 'DOCX', 'XLSX', 'PPTX', 'Images', 'TXT', 'Other']
const FILE_TYPE_ITEMS = FILE_TYPES.map(label => ({ label }))

export function LibraryPage({ favorites = false, categoryId }) {
  const { files, categories, preferences } = useWorkspace()
  const systemReducedMotion = useSystemReducedMotion()
  const { navigate } = useRouter()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('All Files')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState('grid')
  const [page, setPage] = useState(1)
  const category = categories.find(c => c.id === categoryId)
  const perPage = 8
  const filtered = useMemo(() => sortFiles(files.filter(file => (!favorites || file.favorite) && (!categoryId || file.categoryId === categoryId) && (type === 'All Files' || fileFamily(file.type) === type) && `${file.name} ${file.description} ${file.tags.join(' ')} ${file.text || ''}`.toLowerCase().includes(query.toLowerCase())), sort), [files, favorites, categoryId, type, query, sort])
  useEffect(() => setPage(1), [query, type, sort, categoryId, favorites])
  const pages = Math.max(1, Math.ceil(filtered.length / perPage))
  const currentPage = Math.min(page, pages)
  if (categoryId && !category) return <div className="page-content"><EmptyState title="Category not found" action={<Button onClick={() => navigate('/categories')}>View categories</Button>} /></div>
  return <section className="page-content library-page">
    {category && <div className="breadcrumbs"><Link to="/categories">Categories</Link><Icon name="chevron" size={12} /><span>{category.name}</span></div>}
    <PageHeading title={favorites ? 'Favorites' : category ? category.name : 'My Files'} subtitle={favorites ? 'Your important and frequently used files.' : category ? `Everything in your ${category.name.toLowerCase()} collection.` : 'All your uploaded files in one place.'}><Button icon="upload" onClick={() => navigate('/upload')}>Upload Files</Button></PageHeading>
    <div className="library-controls"><SearchBox value={query} onChange={setQuery} placeholder={favorites ? 'Search favorites...' : 'Search files...'} /></div>
    <div className="filter-toolbar">
      <div className="file-type-filter">
        <GooeyNav
          items={FILE_TYPE_ITEMS}
          activeIndex={FILE_TYPES.indexOf(type)}
          onChange={index => setType(FILE_TYPES[index])}
          selectionMode="radio"
          ariaLabel="Filter by file type"
          theme="dark"
          size="sm"
          frame
          color="rgba(245, 250, 255, 0.18)"
          activeTextColor="#ffffff"
          maskLabels={false}
          animationTime={240}
          timeVariance={60}
          particleCount={8}
          spread={20}
          wobble={0.25}
          reduceMotion={preferences.reduceMotion || systemReducedMotion}
          className="workspace-file-types"
        />
      </div>
      <div className="sort-view-controls"><SortSelect value={sort} onChange={setSort} /><ViewToggle view={view} onChange={setView} /></div>
    </div>
    {filtered.length ? <FileCollection files={filtered.slice((currentPage - 1) * perPage, currentPage * perPage)} view={view} /> : <EmptyState title={favorites && !query && type === 'All Files' ? 'A place for your favorites' : 'No matching files'} description={favorites ? 'Star a file in your library to keep it close at hand.' : 'Try a different search or add a file to this workspace.'} action={<Button variant="secondary" onClick={() => navigate(favorites ? '/files' : '/upload')}>{favorites ? 'Explore my files' : 'Add files'}</Button>} />}
    <footer className="pagination"><span>{filtered.length ? `${(currentPage - 1) * perPage + 1}–${Math.min(currentPage * perPage, filtered.length)} of ${filtered.length} files` : '0 files'}<span className="library-footer-note"> · {preferences.name}’s workspace</span></span><nav aria-label="File pages"><IconButton icon="back" label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} />{Array.from({ length: pages }, (_, i) => <button key={i} className={currentPage === i + 1 ? 'active' : ''} aria-label={`Page ${i + 1}`} aria-current={currentPage === i + 1 ? 'page' : undefined} onClick={() => setPage(i + 1)}>{i + 1}</button>)}<IconButton icon="arrow" label="Next page" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} /></nav></footer>
  </section>
}

export function RecentPage() {
  const { files } = useWorkspace()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const filtered = sortFiles(files.filter(file => file.name.toLowerCase().includes(query.toLowerCase())), sort, true)
  const groups = sort === 'oldest' ? ['Earlier', 'This Week', 'Yesterday', 'Today'] : ['Today', 'Yesterday', 'This Week', 'Earlier']
  return <section className="page-content recent-page"><PageHeading title="Recent Files" subtitle="Files you’ve recently uploaded or accessed." /><div className="recent-controls"><SearchBox value={query} onChange={setQuery} placeholder="Search recent files..." /><SortSelect value={sort} onChange={setSort} recent /></div>{filtered.length ? groups.map(group => { const entries = filtered.filter(file => recentGroup(file) === group); return entries.length ? <section className="recent-group" key={group}><h2>{group}<span>{entries.length}</span></h2><FileCollection files={entries} view="list" /></section> : null }) : <EmptyState />}</section>
}

export function CategoriesPage() {
  const { files, categories, setModal } = useWorkspace()
  return <section className="page-content categories-page"><PageHeading title="Categories" subtitle="Organize your files into collections."><Button icon="plus" onClick={() => setModal({ type: 'category' })}>Create Category</Button></PageHeading><div className="category-grid">{categories.map(category => <Link to={`/categories/${category.id}`} key={category.id} className="category-card" style={{ '--category-color': category.color }}><span className="category-icon"><Icon name={category.icon} size={29} /></span><h2>{category.name}</h2><div><span>{files.filter(file => file.categoryId === category.id).length} files</span><Icon name="arrow" size={18} /></div></Link>)}</div><div className="collection-tip"><Icon name="sparkles" /><div><h3>A little organization goes a long way.</h3><p>Keep related ideas together. Your collections are always one click away.</p></div></div></section>
}
