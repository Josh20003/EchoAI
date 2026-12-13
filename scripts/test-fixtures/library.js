import { categories } from '../../src/workspace/library.js'
export const documentSections = [
  { title: 'Introduction', text: 'This proposal outlines a thoughtful, practical approach to building a personal knowledge workspace. The goal is to make information easy to find, understand, and use.' },
  { title: 'Objectives', text: 'Create a clear, accessible experience. Organize project information into useful collections. Make document discovery simple and keep the original files available.' },
  { title: 'Methodology', text: 'Begin with a responsive interface, validate the core workflows, and gather feedback. Deliver the work in small, reviewable phases with clear success criteria.' },
]

const entries = [
  ['proposal', 'Project Proposal.pdf', 'PDF', 2.4, 'projects', 0, true, 'A detailed proposal for the system development project, including objectives, scope, and timeline.', 'proposal.pdf'],
  ['financial-report', 'Financial Report.xlsx', 'XLSX', 1.8, 'financial', 0, true, 'Quarterly revenue, operating costs, and financial calculations.', 'financial-report.xlsx'],
  ['presentation', 'Presentation.pptx', 'PPTX', 5.2, 'academic', 1, false, 'A presentation of the project goals, approach, and expected outcomes.', 'presentation.pptx'],
  ['resume', 'Resume.docx', 'DOCX', .632, 'personal', 2, true, 'A sample resume with professional experience, skills, and education.', 'resume.docx'],
  ['database-notes', 'Database Notes.pdf', 'PDF', 3.1, 'programming', 1, true, 'Notes on relational databases, SQL queries, indexes, and transactions.', 'database-notes.pdf'],
  ['system-design', 'System Design.docx', 'DOCX', 1.4, 'programming', 3, true, 'System architecture, component responsibilities, and API design.', 'system-design.docx'],
  ['ui-mockups', 'UI Mockups.svg', 'SVG', 4.6, 'projects', 4, true, 'A visual exploration of the EchoAI workspace and its purple design language.', 'ui-mockups.svg'],
  ['meeting-notes', 'Meeting Notes.txt', 'TXT', .028, 'work', 5, false, 'Decisions, action items, and next steps from the team meeting.', 'meeting-notes.txt'],
  ['database-architecture', 'Database_Architecture.pdf', 'PDF', 2.4, 'programming', 90, false, 'Contains database architecture, system design, and schema documentation.', 'database-architecture.pdf'],
  ['database-design', 'Database_Design.pdf', 'PDF', 1.8, 'programming', 92, false, 'Contains database relationships, tables, and entity descriptions.', 'database-design.pdf'],
  ['research', 'Research Paper.pdf', 'PDF', 6.8, 'academic', 6, false, 'A sample research paper about information retrieval and knowledge systems.', 'research.pdf'],
  ['budget', 'Project Budget.csv', 'CSV', .048, 'financial', 8, false, 'A project budget with estimated costs for design, development, and testing.', 'budget.csv'],
  ['brand', 'Brand Guidelines.pdf', 'PDF', 4.2, 'business', 10, false, 'Brand colors, typography, voice, and visual identity guidelines.', 'brand.pdf'],
  ['readme', 'Project README.md', 'MD', .012, 'projects', 12, false, 'Project overview, setup instructions, and development milestones.', 'readme.md'],
  ['strategy', 'Business Strategy.pptx', 'PPTX', 7.3, 'business', 14, false, 'Business objectives, research insights, and a phased action plan.', 'business-strategy.pptx'],
  ['checklist', 'Personal Checklist.txt', 'TXT', .008, 'others', 16, false, 'A simple personal checklist for the week ahead.', 'checklist.txt'],
]

export function createDemoFiles(now = new Date()) {
  return entries.map(([id, name, type, mb, categoryId, days, favorite, description, asset], index) => {
    const date = new Date(now)
    date.setDate(date.getDate() - days)
    date.setHours(10 - (days % 3), 24, 59 - index, 0)
    return { id, name, type, size: Math.round(mb * 1024 * 1024), categoryId, favorite, description, uploadedAt: date.toISOString(), accessedAt: null, tags: [categories.find(c => c.id === categoryId).name, 'Sample'], sample: true, asset: `/demo/${asset}`, pages: type === 'PDF' ? 3 : 1, status: 'ready', text: `${name}\n\n${description}\n\n${documentSections.map((s, i) => `${i + 1}. ${s.title}\n${s.text}`).join('\n\n')}` }
  })
}

export function createConversations() {
  const time = Date.now() - 3_600_000
  return [
    { id: 'demo-project', mode: 'files', title: 'Find my project proposal', messages: [
      { id: 'p1', message: 'Can you find my project proposal?', isUser: true, timestamp: time },
      { id: 'p2', message: 'Here’s the project proposal in your sample library.', isUser: false, timestamp: time + 1000, fileIds: ['proposal'] },
    ] },
    { id: 'demo-database', mode: 'files', title: 'Database documentation', messages: [
      { id: 'd1', message: 'Find the PDF I uploaded about database architecture three months ago.', isUser: true, timestamp: time },
      { id: 'd2', message: 'I found 2 documents that match your search.', isUser: false, timestamp: time + 1000, fileIds: ['database-architecture', 'database-design'] },
    ] },
    { id: 'demo-summary', mode: 'files', title: 'Summarize last week’s PDF', messages: [
      { id: 's1', message: 'Summarize my research paper.', isUser: true, timestamp: time },
      { id: 's2', message: 'The sample research paper explores information retrieval and personal knowledge systems. Its main themes are clear organization, accessible interfaces, and iterative development.', isUser: false, timestamp: time + 1000, fileIds: ['research'] },
    ] },
    { id: 'demo-budget', mode: 'files', title: 'Prepare my project budget', messages: [
      { id: 'b1', message: 'Find my financial spreadsheet.', isUser: true, timestamp: time },
      { id: 'b2', message: 'Here’s the financial report in your sample library.', timestamp: time + 1000, fileIds: ['financial-report'] },
    ] },
    { id: 'demo-slides', mode: 'files', title: 'Project presentations', messages: [
      { id: 'sl1', message: 'Show me my project presentation.', isUser: true, timestamp: time },
      { id: 'sl2', message: 'I found this presentation in your sample files.', timestamp: time + 1000, fileIds: ['presentation'] },
    ] },
  ]
}
