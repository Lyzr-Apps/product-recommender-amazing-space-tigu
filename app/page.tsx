'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument } from '@/lib/ragKnowledgeBase'
import { FiSend, FiPlus, FiMenu, FiMessageSquare, FiUpload, FiX, FiChevronLeft, FiClock, FiPackage, FiSearch } from 'react-icons/fi'

// ---- Constants ----
const AGENT_ID = '699935a6317f68b98913d92d'
const RAG_ID = '69993595e12ce168202fa09d'

// ---- Types ----
interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'error'
  content: string
  timestamp: number
}

interface Conversation {
  id: string
  title: string
  messages: ChatMessage[]
  timestamp: number
  userId: string
  sessionId: string
}

// ---- Utility: generate unique ID ----
function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 10)
}

// ---- Markdown renderer ----
function formatInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*|`[^`]+`)/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i} className="px-1.5 py-0.5 rounded text-xs bg-secondary text-secondary-foreground font-mono">{part.slice(1, -1)}</code>
    }
    return part
  })
}

function renderMarkdown(text: string): React.ReactNode {
  if (!text) return null
  return (
    <div className="space-y-1.5" style={{ letterSpacing: '0.01em', lineHeight: '1.65' }}>
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-serif font-semibold text-sm mt-3 mb-1">{formatInline(line.slice(4))}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-serif font-semibold text-base mt-3 mb-1">{formatInline(line.slice(3))}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-serif font-bold text-lg mt-4 mb-2">{formatInline(line.slice(2))}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (line.startsWith('|') && line.includes('|')) {
          const cells = line.split('|').filter(c => c.trim() !== '' && !c.match(/^[-:]+$/))
          if (cells.length > 0 && !line.match(/^[\s|:-]+$/)) {
            return (
              <div key={i} className="flex gap-4 text-sm py-0.5">
                {cells.map((cell, ci) => (
                  <span key={ci} className={ci === 0 ? 'font-medium min-w-[120px]' : 'text-muted-foreground'}>
                    {formatInline(cell.trim())}
                  </span>
                ))}
              </div>
            )
          }
          return null
        }
        if (line.match(/^[-:|\s]+$/) && line.includes('---')) return null
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ---- Typing indicator ----
function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 max-w-[720px] mx-auto px-4">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
        <FiPackage className="w-4 h-4 text-primary-foreground" />
      </div>
      <div className="bg-card border border-border/40 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

// ---- Suggestion Chips ----
function SuggestionChips({ suggestions, onSelect }: { suggestions: string[]; onSelect: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 max-w-[720px] mx-auto px-4 mt-2 ml-11">
      {suggestions.map((s, i) => (
        <button
          key={i}
          onClick={() => onSelect(s)}
          className="text-xs px-3 py-1.5 rounded-full border border-border/60 bg-card hover:bg-secondary text-foreground transition-all duration-200 hover:shadow-sm"
        >
          {s}
        </button>
      ))}
    </div>
  )
}

// ---- Knowledge Base Upload Modal ----
function KBUploadModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle')
  const [uploadMessage, setUploadMessage] = useState('')
  const [fileName, setFileName] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setUploadStatus('uploading')
    setUploadMessage('Uploading and training document...')

    try {
      const result = await uploadAndTrainDocument(RAG_ID, file)
      if (result.success) {
        setUploadStatus('success')
        setUploadMessage(result.message ?? 'Document uploaded and trained successfully.')
      } else {
        setUploadStatus('error')
        setUploadMessage(result.error ?? 'Failed to upload document.')
      }
    } catch {
      setUploadStatus('error')
      setUploadMessage('Network error during upload.')
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleReset = () => {
    setUploadStatus('idle')
    setUploadMessage('')
    setFileName('')
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-foreground/20 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-background border border-border/60 rounded-xl shadow-2xl w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-serif text-lg font-semibold text-foreground">Knowledge Base</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary transition-colors">
            <FiX className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <p className="text-sm text-muted-foreground mb-4" style={{ lineHeight: '1.65' }}>
          Upload documents to enhance product recommendations. Supported formats: PDF, DOCX, TXT.
        </p>

        {uploadStatus === 'idle' && (
          <label className="flex flex-col items-center gap-3 p-8 border-2 border-dashed border-border/60 rounded-xl cursor-pointer hover:bg-card transition-colors">
            <FiUpload className="w-8 h-8 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Click to select a file</span>
            <span className="text-xs text-muted-foreground/60">PDF, DOCX, or TXT</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              className="hidden"
              onChange={handleFileSelect}
            />
          </label>
        )}

        {uploadStatus === 'uploading' && (
          <div className="flex flex-col items-center gap-3 p-8 border border-border/40 rounded-xl bg-card">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-foreground font-medium">{fileName}</p>
            <p className="text-xs text-muted-foreground">{uploadMessage}</p>
          </div>
        )}

        {uploadStatus === 'success' && (
          <div className="flex flex-col items-center gap-3 p-8 border border-accent/40 rounded-xl bg-accent/5">
            <div className="w-10 h-10 rounded-full bg-accent/20 flex items-center justify-center">
              <FiUpload className="w-5 h-5 text-accent" />
            </div>
            <p className="text-sm text-foreground font-medium">{fileName}</p>
            <p className="text-xs text-muted-foreground text-center">{uploadMessage}</p>
            <button onClick={handleReset} className="mt-2 text-xs px-4 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity">
              Upload Another
            </button>
          </div>
        )}

        {uploadStatus === 'error' && (
          <div className="flex flex-col items-center gap-3 p-8 border border-destructive/40 rounded-xl bg-destructive/5">
            <p className="text-sm text-destructive font-medium">Upload Failed</p>
            <p className="text-xs text-muted-foreground text-center">{uploadMessage}</p>
            <button onClick={handleReset} className="mt-2 text-xs px-4 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity">
              Try Again
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ---- User Message Bubble ----
function UserBubble({ content }: { content: string }) {
  return (
    <div className="flex justify-end max-w-[720px] mx-auto px-4">
      <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[80%] shadow-sm">
        <p className="text-sm" style={{ lineHeight: '1.65' }}>{content}</p>
      </div>
    </div>
  )
}

// ---- Assistant Message Bubble ----
function AssistantBubble({ content }: { content: string }) {
  return (
    <div className="flex items-start gap-3 max-w-[720px] mx-auto px-4">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center mt-0.5">
        <FiPackage className="w-4 h-4 text-primary-foreground" />
      </div>
      <div className="bg-card border border-border/40 rounded-2xl rounded-tl-sm px-4 py-3 max-w-[85%] shadow-sm">
        {renderMarkdown(content)}
      </div>
    </div>
  )
}

// ---- Error Message Bubble ----
function ErrorBubble({ content, onRetry }: { content: string; onRetry: () => void }) {
  return (
    <div className="flex items-start gap-3 max-w-[720px] mx-auto px-4">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-destructive/20 flex items-center justify-center mt-0.5">
        <FiX className="w-4 h-4 text-destructive" />
      </div>
      <div className="bg-destructive/5 border border-destructive/20 rounded-2xl rounded-tl-sm px-4 py-3 max-w-[85%] shadow-sm">
        <p className="text-sm text-destructive">{content}</p>
        <button onClick={onRetry} className="mt-2 text-xs underline text-destructive/80 hover:text-destructive transition-colors">
          Retry
        </button>
      </div>
    </div>
  )
}

// ---- Sidebar Conversation Item ----
function ConversationItem({ conversation, isActive, onClick }: { conversation: Conversation; isActive: boolean; onClick: () => void }) {
  const timeStr = new Date(conversation.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-2.5 rounded-lg transition-all duration-200 group ${isActive ? 'bg-secondary text-foreground' : 'hover:bg-secondary/50 text-muted-foreground hover:text-foreground'}`}
    >
      <div className="flex items-center gap-2.5">
        <FiMessageSquare className="w-3.5 h-3.5 flex-shrink-0 opacity-60" />
        <span className="text-sm truncate flex-1">{conversation.title}</span>
      </div>
      <div className="flex items-center gap-1.5 ml-6 mt-0.5">
        <FiClock className="w-3 h-3 opacity-40" />
        <span className="text-xs opacity-50">{timeStr}</span>
      </div>
    </button>
  )
}

// ---- ErrorBoundary ----
class InlineErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-serif font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---- Sample Data ----
const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-1',
    title: 'Best noise-cancelling headphones',
    messages: [
      { id: 's1m1', role: 'user', content: 'I need noise-cancelling headphones for travel under $400', timestamp: Date.now() - 120000 },
      {
        id: 's1m2', role: 'assistant', timestamp: Date.now() - 115000,
        content: '## Top Noise-Cancelling Headphones for Travel\n\nBased on your requirements, here are my top recommendations:\n\n### 1. Sony WH-1000XM5\n- **Price:** $348\n- **Battery Life:** 30 hours\n- **Key Features:** Industry-leading ANC, multipoint connection, speak-to-chat\n- Lightweight design (250g) perfect for long flights\n\n### 2. Bose QuietComfort Ultra\n- **Price:** $379\n- **Battery Life:** 24 hours\n- **Key Features:** Immersive audio, CustomTune technology, Aware Mode\n- Best-in-class comfort with plush ear cushions\n\n### 3. Apple AirPods Max\n- **Price:** $399\n- **Battery Life:** 20 hours\n- **Key Features:** Spatial audio, Digital Crown control, premium build\n- Best for Apple ecosystem users\n\nAll three offer excellent ANC for travel. The **Sony WH-1000XM5** offers the best overall value with superior battery life.'
      },
    ],
    timestamp: Date.now() - 120000,
    userId: 'sample-user',
    sessionId: 'sample-session-1',
  },
  {
    id: 'sample-2',
    title: 'Ergonomic office chair recommendation',
    messages: [
      { id: 's2m1', role: 'user', content: 'What ergonomic office chair would you recommend for long work sessions?', timestamp: Date.now() - 300000 },
      {
        id: 's2m2', role: 'assistant', timestamp: Date.now() - 295000,
        content: '## Ergonomic Office Chairs for Extended Use\n\nFor long work sessions of 8+ hours, here are the best options:\n\n### Herman Miller Aeron\n- **Price:** $1,395\n- **Key Features:** PostureFit SL support, 8Z pellicle mesh, fully adjustable arms\n- The gold standard in ergonomic seating\n\n### Steelcase Leap V2\n- **Price:** $1,189\n- **Key Features:** LiveBack technology, natural glide system, 4-way adjustable arms\n- Best for people who shift positions frequently\n\nBoth chairs come with **12-year warranties** and are built for daily 8+ hour use.'
      },
    ],
    timestamp: Date.now() - 300000,
    userId: 'sample-user',
    sessionId: 'sample-session-2',
  },
  {
    id: 'sample-3',
    title: 'Laptop for creative work',
    messages: [
      { id: 's3m1', role: 'user', content: 'I need a laptop for video editing and 3D rendering', timestamp: Date.now() - 600000 },
      {
        id: 's3m2', role: 'assistant', timestamp: Date.now() - 595000,
        content: '## Best Laptops for Creative Professionals\n\n### Apple MacBook Pro 16" M3 Max\n- **Price:** Starting at $3,499\n- **Performance:** M3 Max chip, up to 128GB unified memory\n- **Display:** 16.2" Liquid Retina XDR, 3456x2234\n- Exceptional for Final Cut Pro and Blender workflows\n\n### ASUS ProArt Studiobook 16 OLED\n- **Price:** Starting at $2,499\n- **Performance:** Intel i9 + RTX 4070, up to 64GB RAM\n- **Display:** 16" 4K OLED, 100% DCI-P3\n- Best for Windows-based creative workflows\n\nFor **video editing**, the MacBook Pro offers the best efficiency. For **3D rendering** in apps like Blender or Maya, the ASUS offers better GPU performance per dollar.'
      },
    ],
    timestamp: Date.now() - 600000,
    userId: 'sample-user',
    sessionId: 'sample-session-3',
  },
]

const WELCOME_SUGGESTIONS = [
  'Best wireless earbuds for running',
  'Compare MacBook Air vs Dell XPS 13',
  'Recommend a standing desk under $500',
  'Top rated robot vacuums this year',
]

const FOLLOWUP_SUGGESTIONS = [
  'See alternatives',
  'Compare these options',
  'Tell me more details',
  'What about the warranty?',
]

// ---- Main Page ----
export default function Page() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showKBUpload, setShowKBUpload] = useState(false)
  const [sampleMode, setSampleMode] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Derived
  const displayConversations = sampleMode ? SAMPLE_CONVERSATIONS : conversations
  const activeConversation = displayConversations.find(c => c.id === activeConversationId) ?? null
  const messages = activeConversation?.messages ?? []

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, isLoading])

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 160) + 'px'
    }
  }, [inputValue])

  // Create new conversation
  const createNewConversation = useCallback(() => {
    if (sampleMode) return
    const newConvo: Conversation = {
      id: uid(),
      title: 'New Conversation',
      messages: [],
      timestamp: Date.now(),
      userId: 'user-' + uid(),
      sessionId: 'session-' + uid(),
    }
    setConversations(prev => [newConvo, ...prev])
    setActiveConversationId(newConvo.id)
    setSidebarOpen(false)
    setInputValue('')
  }, [sampleMode])

  // Send message
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading || sampleMode) return

    let currentConvoId = activeConversationId
    let currentUserId = ''
    let currentSessionId = ''

    // Create conversation if none active
    if (!currentConvoId) {
      const nid = uid()
      const nUserId = 'user-' + uid()
      const nSessionId = 'session-' + uid()
      const newConvo: Conversation = {
        id: nid,
        title: text.trim().substring(0, 50),
        messages: [],
        timestamp: Date.now(),
        userId: nUserId,
        sessionId: nSessionId,
      }
      setConversations(prev => [newConvo, ...prev])
      setActiveConversationId(nid)
      currentConvoId = nid
      currentUserId = nUserId
      currentSessionId = nSessionId
    } else {
      const existingConvo = conversations.find(c => c.id === currentConvoId)
      currentUserId = existingConvo?.userId ?? 'user-' + uid()
      currentSessionId = existingConvo?.sessionId ?? 'session-' + uid()
    }

    // Add user message
    const userMsg: ChatMessage = {
      id: uid(),
      role: 'user',
      content: text.trim(),
      timestamp: Date.now(),
    }

    const capturedConvoId = currentConvoId

    setConversations(prev => prev.map(c => {
      if (c.id !== capturedConvoId) return c
      const updated = {
        ...c,
        messages: [...c.messages, userMsg],
        timestamp: Date.now(),
      }
      if (c.messages.length === 0) {
        updated.title = text.trim().substring(0, 50)
      }
      return updated
    }))

    setInputValue('')
    setIsLoading(true)
    setActiveAgentId(AGENT_ID)
    setLastFailedMessage(null)

    try {
      const result = await callAIAgent(text.trim(), AGENT_ID, {
        user_id: currentUserId,
        session_id: currentSessionId,
      })

      if (result.success) {
        const responseText = result?.response?.result?.response
          ?? result?.response?.result?.text
          ?? result?.response?.message
          ?? 'I received your request but could not generate a recommendation at this time.'

        const assistantMsg: ChatMessage = {
          id: uid(),
          role: 'assistant',
          content: typeof responseText === 'string' ? responseText : JSON.stringify(responseText),
          timestamp: Date.now(),
        }

        setConversations(prev => prev.map(c =>
          c.id === capturedConvoId ? { ...c, messages: [...c.messages, assistantMsg] } : c
        ))
      } else {
        const errorMsg: ChatMessage = {
          id: uid(),
          role: 'error',
          content: result?.error ?? 'Something went wrong. Please try again.',
          timestamp: Date.now(),
        }
        setLastFailedMessage(text.trim())
        setConversations(prev => prev.map(c =>
          c.id === capturedConvoId ? { ...c, messages: [...c.messages, errorMsg] } : c
        ))
      }
    } catch {
      const errorMsg: ChatMessage = {
        id: uid(),
        role: 'error',
        content: 'Network error. Please check your connection and try again.',
        timestamp: Date.now(),
      }
      setLastFailedMessage(text.trim())
      setConversations(prev => prev.map(c =>
        c.id === capturedConvoId ? { ...c, messages: [...c.messages, errorMsg] } : c
      ))
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }, [activeConversationId, conversations, isLoading, sampleMode])

  const handleSend = () => {
    sendMessage(inputValue)
  }

  const handleRetry = () => {
    if (lastFailedMessage) {
      sendMessage(lastFailedMessage)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleSuggestionClick = (suggestion: string) => {
    if (sampleMode) return
    setInputValue(suggestion)
    sendMessage(suggestion)
  }

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null

  return (
    <InlineErrorBoundary>
      <div className="min-h-screen h-screen flex bg-background text-foreground overflow-hidden">

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div className="fixed inset-0 bg-foreground/10 backdrop-blur-sm z-30 md:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Sidebar */}
        <aside className={`fixed md:relative z-40 h-full flex flex-col bg-card border-r border-border/30 transition-all duration-300 ease-in-out ${sidebarOpen ? 'w-72 translate-x-0' : 'w-0 -translate-x-full md:w-0 md:-translate-x-full'}`}>
          <div className="flex items-center justify-between p-4 border-b border-border/20 min-w-[288px]">
            <h2 className="font-serif text-sm font-semibold text-foreground tracking-wide">Conversations</h2>
            <button onClick={() => setSidebarOpen(false)} className="p-1.5 rounded-lg hover:bg-secondary transition-colors">
              <FiChevronLeft className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>

          <div className="p-3 min-w-[288px]">
            <button
              onClick={createNewConversation}
              disabled={sampleMode}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FiPlus className="w-4 h-4" />
              New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 min-w-[288px]">
            {displayConversations.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-6">No conversations yet</p>
            )}
            {displayConversations.map(convo => (
              <ConversationItem
                key={convo.id}
                conversation={convo}
                isActive={convo.id === activeConversationId}
                onClick={() => {
                  setActiveConversationId(convo.id)
                  setSidebarOpen(false)
                }}
              />
            ))}
          </div>

          <div className="p-3 border-t border-border/20 min-w-[288px]">
            <button
              onClick={() => setShowKBUpload(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
            >
              <FiUpload className="w-3.5 h-3.5" />
              Upload to Knowledge Base
            </button>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 flex flex-col h-full min-w-0">

          {/* Header */}
          <header className="flex items-center justify-between px-4 py-3 border-b border-border/20 bg-card/50 backdrop-blur-sm flex-shrink-0">
            <div className="flex items-center gap-3">
              <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-secondary transition-colors">
                <FiMenu className="w-4 h-4 text-foreground" />
              </button>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                  <FiPackage className="w-4 h-4 text-primary-foreground" />
                </div>
                <div>
                  <h1 className="font-serif text-base font-semibold text-foreground leading-tight">Product Advisor</h1>
                  <p className="text-xs text-muted-foreground">Personalized recommendations</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground hidden sm:inline">Sample Data</span>
                <button
                  onClick={() => {
                    const next = !sampleMode
                    setSampleMode(next)
                    if (next) {
                      setActiveConversationId(SAMPLE_CONVERSATIONS[0]?.id ?? null)
                    } else {
                      setActiveConversationId(conversations.length > 0 ? conversations[0]?.id ?? null : null)
                    }
                  }}
                  className={`relative w-10 h-5 rounded-full transition-colors duration-300 ${sampleMode ? 'bg-accent' : 'bg-muted'}`}
                  aria-label="Toggle sample data"
                >
                  <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${sampleMode ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              <button
                onClick={createNewConversation}
                disabled={sampleMode}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FiPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            </div>
          </header>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full px-4">
                <div className="max-w-lg text-center">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
                    <FiSearch className="w-8 h-8 text-primary" />
                  </div>
                  <h2 className="font-serif text-2xl font-semibold text-foreground mb-2">What are you looking for?</h2>
                  <p className="text-sm text-muted-foreground mb-8" style={{ lineHeight: '1.65' }}>
                    Describe the product you need and I will provide personalized recommendations based on your requirements, budget, and preferences.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {WELCOME_SUGGESTIONS.map((suggestion, i) => (
                      <button
                        key={i}
                        onClick={() => handleSuggestionClick(suggestion)}
                        disabled={sampleMode}
                        className="text-sm px-4 py-2 rounded-full border border-border/60 bg-card hover:bg-secondary text-foreground transition-all duration-200 hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 space-y-4">
                {messages.map(msg => {
                  if (msg.role === 'user') {
                    return <UserBubble key={msg.id} content={msg.content} />
                  }
                  if (msg.role === 'error') {
                    return <ErrorBubble key={msg.id} content={msg.content} onRetry={handleRetry} />
                  }
                  return <AssistantBubble key={msg.id} content={msg.content} />
                })}

                {isLoading && <TypingIndicator />}

                {!isLoading && lastMessage?.role === 'assistant' && (
                  <SuggestionChips suggestions={FOLLOWUP_SUGGESTIONS} onSelect={handleSuggestionClick} />
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="flex-shrink-0 border-t border-border/20 bg-card/50 backdrop-blur-sm p-4">
            <div className="max-w-[720px] mx-auto">
              <div className="flex items-end gap-2 bg-background border border-border/40 rounded-xl px-3 py-2 shadow-sm focus-within:border-primary/50 focus-within:shadow-md transition-all duration-200">
                <button
                  onClick={() => setShowKBUpload(true)}
                  className="p-1.5 rounded-lg hover:bg-secondary transition-colors flex-shrink-0 mb-0.5"
                  title="Upload to Knowledge Base"
                >
                  <FiUpload className="w-4 h-4 text-muted-foreground" />
                </button>
                <textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Describe what you need..."
                  rows={1}
                  disabled={isLoading || sampleMode}
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground resize-none outline-none max-h-40 disabled:opacity-50"
                  style={{ lineHeight: '1.65' }}
                />
                <button
                  onClick={handleSend}
                  disabled={!inputValue.trim() || isLoading || sampleMode}
                  className="p-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0 mb-0.5"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <FiSend className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-center text-xs text-muted-foreground/60 mt-2">
                Recommendations are AI-generated. Verify details before purchasing.
              </p>
            </div>
          </div>
        </main>

        {/* Knowledge Base Upload Modal */}
        <KBUploadModal isOpen={showKBUpload} onClose={() => setShowKBUpload(false)} />

        {/* Agent Status */}
        <div className="fixed bottom-20 left-4 z-20">
          <div className="bg-card border border-border/30 rounded-lg px-3 py-2 shadow-md text-xs max-w-[200px]">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeAgentId ? 'bg-accent animate-pulse' : 'bg-muted-foreground/30'}`} />
              <div className="min-w-0">
                <p className="font-medium text-foreground truncate">Product Recommendation</p>
                <p className="text-muted-foreground truncate">{activeAgentId ? 'Processing...' : 'Ready'}</p>
              </div>
            </div>
          </div>
        </div>

      </div>
    </InlineErrorBoundary>
  )
}
