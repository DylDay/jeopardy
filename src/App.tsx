import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react'
import squidIcon from './assets/squid-icon.png'
import phantomThievesLogo from './assets/phantom-thieves-logo.png'
import slideInSound from './assets/se_system_slide_in.wav'
import slideOutSound from './assets/se_system_slide_out.wav'
import splatoonBackSound from './assets/splatoon-back.wav'
import splatoonDecideSound from './assets/splatoon-decide.wav'
import personaSelectSound from './assets/persona-select.wav'

type Clue = { question: string; answer: string }
type Category = { name: string; clues: Clue[] }
type Player = { id: number; name: string; score: number; avatar: string }
type BoardSet = { id: string; name: string; categories: Category[]; values: number[]; finalClue: Clue }
type Theme = 'smash' | 'splatoon' | 'persona' | 'jeopardy'
type GameSnapshot = { players: Player[]; played: string[]; wagers: Record<number, number> }
type HistoryEntry = GameSnapshot & { id: number; label: string }
type SavedProgress = {
  version: 1
  categories: Category[]
  clueValues: number[]
  finalClue: Clue
  boardName: string
  activeBoardId: string | null
  players: Player[]
  played: string[]
  wagers: Record<number, number>
  timerEnabled: boolean
  timerDuration: number
  timerWarning: boolean
}

const defaultValues = [100, 200, 300, 400, 500]
const avatarColors = ['#ef3340', '#2878ff', '#ffc928', '#46c776', '#a75cff', '#ff7b29', '#20cde3', '#f05aa6']
const defaultPlayers: Player[] = [
  { id: 1, name: 'Player 1', score: 0, avatar: avatarColors[0] },
  { id: 2, name: 'Player 2', score: 0, avatar: avatarColors[1] },
]
const progressKey = 'jeopardy-game-progress-v1'

const starterCategories: Category[] = [
  'CATEGORY 1',
  'CATEGORY 2',
  'CATEGORY 3',
  'CATEGORY 4',
  'CATEGORY 5',
  'CATEGORY 6',
].map((name, categoryIndex) => ({
  name,
  clues: defaultValues.map((_, clueIndex) => ({
    question: `Placeholder question ${clueIndex + 1} for ${name.toLowerCase()}?`,
    answer: `Placeholder answer ${categoryIndex * 5 + clueIndex + 1}`,
  })),
}))

function copyCategories(categories: Category[]) {
  return categories.map((category) => ({ ...category, clues: category.clues.map((clue) => ({ ...clue })) }))
}

function loadProgress(): SavedProgress | null {
  try {
    const value = JSON.parse(localStorage.getItem(progressKey) || 'null')
    const validCategories = Array.isArray(value?.categories) && value.categories.length > 0
      && value.categories.every((category: Category) => typeof category?.name === 'string' && Array.isArray(category.clues))
    const validPlayers = Array.isArray(value?.players) && value.players.length >= 2
      && value.players.every((player: Player) => typeof player?.id === 'number' && typeof player?.score === 'number')
    const validTimer = value?.timerDuration === undefined || (Number.isSafeInteger(value.timerDuration) && value.timerDuration > 0)
    if (value?.version !== 1 || !validCategories || !validPlayers || !validTimer || !Array.isArray(value.played) || !Array.isArray(value.clueValues)) return null
    return value
  } catch {
    return null
  }
}

function Icon({
  name,
  size = 20,
}: {
  name: 'edit' | 'plus' | 'minus' | 'close' | 'check' | 'eye' | 'reset' | 'image'
  size?: number
}) {
  const paths = {
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    minus: <path d="M5 12h14" />,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
    reset: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

function Avatar({ player, large = false }: { player: Player; large?: boolean }) {
  if (player.avatar.startsWith('data:') || player.avatar.startsWith('blob:')) {
    return <img className={`avatar ${large ? 'avatar-large' : ''}`} src={player.avatar} alt="" />
  }
  return (
    <div className={`avatar avatar-mark ${large ? 'avatar-large' : ''}`} style={{ '--avatar': player.avatar } as React.CSSProperties}>
      <span>{player.name.slice(0, 1).toUpperCase() || 'P'}</span>
    </div>
  )
}

export default function App() {
  const restoredProgress = useMemo(loadProgress, [])
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem('jeopardy-theme')
    return savedTheme === 'splatoon' || savedTheme === 'persona' || savedTheme === 'jeopardy' ? savedTheme : 'smash'
  })
  const [categories, setCategories] = useState(() => restoredProgress?.categories || copyCategories(starterCategories))
  const [clueValues, setClueValues] = useState(() => restoredProgress?.clueValues || [...defaultValues])
  const [finalClue, setFinalClue] = useState(() => restoredProgress?.finalClue || { question: 'This is the placeholder Final Jeopardy question.', answer: 'The final placeholder answer' })
  const [boardName, setBoardName] = useState(() => restoredProgress?.boardName || 'Question Set 1')
  const [activeBoardId, setActiveBoardId] = useState<string | null>(() => restoredProgress?.activeBoardId || null)
  const [savedBoards, setSavedBoards] = useState<BoardSet[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('smash-jeopardy-boards') || '[]')
    } catch {
      return []
    }
  })
  const [players, setPlayers] = useState<Player[]>(() => restoredProgress?.players || defaultPlayers.map((player) => ({ ...player })))
  const [played, setPlayed] = useState<Set<string>>(() => new Set(restoredProgress?.played || []))
  const [activeClue, setActiveClue] = useState<{ category: number; clue: number } | null>(null)
  const [answerVisible, setAnswerVisible] = useState(false)
  const [clueClosing, setClueClosing] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editCategory, setEditCategory] = useState(0)
  const [finalOpen, setFinalOpen] = useState(false)
  const [finalAnswerVisible, setFinalAnswerVisible] = useState(false)
  const [wagers, setWagers] = useState<Record<number, number>>(() => restoredProgress?.wagers || {})
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [timerEnabled, setTimerEnabled] = useState(() => restoredProgress?.timerEnabled ?? false)
  const [timerDuration, setTimerDuration] = useState(() => restoredProgress?.timerDuration || 30)
  const [timerDurationInput, setTimerDurationInput] = useState(() => String(restoredProgress?.timerDuration || 30))
  const [timerError, setTimerError] = useState('')
  const [timerWarning, setTimerWarning] = useState(() => restoredProgress?.timerWarning ?? true)
  const [timeLeft, setTimeLeft] = useState(() => restoredProgress?.timerDuration || 30)
  const [timerRunning, setTimerRunning] = useState(false)
  const [presentationMode, setPresentationMode] = useState(false)
  const closeTimerRef = useRef<number | null>(null)
  const closingRef = useRef(false)

  const currentClue = activeClue ? categories[activeClue.category].clues[activeClue.clue] : null
  const currentValue = activeClue ? clueValues[activeClue.clue] : 0
  const allPlayed = played.size === categories.length * clueValues.length
  const leader = useMemo(() => Math.max(...players.map((player) => player.score)), [players])

  function recordAction(label: string) {
    setHistory((current) => [{
      id: Date.now(),
      label,
      players: players.map((player) => ({ ...player })),
      played: [...played],
      wagers: { ...wagers },
    }, ...current].slice(0, 12))
  }

  function undoLastAction() {
    const previous = history[0]
    if (!previous || clueClosing) return
    setPlayers(previous.players.map((player) => ({ ...player })))
    setPlayed(new Set(previous.played))
    setWagers({ ...previous.wagers })
    setHistory((current) => current.slice(1))
  }

  function playTimerWarning() {
    if (!timerWarning) return
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextClass) return
      const context = new AudioContextClass()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.frequency.value = 740
      gain.gain.setValueAtTime(.08, context.currentTime)
      gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + .18)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start()
      oscillator.stop(context.currentTime + .18)
      oscillator.addEventListener('ended', () => void context.close())
    } catch {
      // Audio warnings are optional and can be blocked by the browser.
    }
  }

  function commitTimerDuration() {
    const value = Number(timerDurationInput)
    if (!/^\d+$/.test(timerDurationInput.trim()) || !Number.isSafeInteger(value) || value <= 0) {
      setTimerError('Enter a positive whole number of seconds.')
      return null
    }
    setTimerError('')
    setTimerDuration(value)
    setTimeLeft(value)
    return value
  }

  function resetQuestionTimer() {
    const duration = commitTimerDuration()
    if (duration === null) return
    setTimerRunning(false)
    setTimeLeft(duration)
  }

  function selectClue(category: number, clue: number) {
    const key = `${category}-${clue}`
    if (played.has(key)) return
    const selectSound = theme === 'smash' ? slideInSound : theme === 'splatoon' ? splatoonDecideSound : theme === 'persona' ? personaSelectSound : null
    if (selectSound) void new Audio(selectSound).play().catch(() => undefined)
    setActiveClue({ category, clue })
    setAnswerVisible(false)
    setClueClosing(false)
    closingRef.current = false
    setTimerRunning(false)
    if (timerEnabled) {
      const duration = commitTimerDuration()
      if (duration === null) setTimerEnabled(false)
    } else {
      setTimeLeft(timerDuration)
    }
  }

  function closeClue(markPlayed = false, addHistory = true) {
    if (closingRef.current) return
    closingRef.current = true
    setClueClosing(true)
    setTimerRunning(false)
    if (activeClue && (theme === 'smash' || theme === 'splatoon')) {
      const backSound = theme === 'smash' ? slideOutSound : splatoonBackSound
      void new Audio(backSound).play().catch(() => undefined)
    }
    if (markPlayed && activeClue) {
      if (addHistory) recordAction(`${categories[activeClue.category].name} · $${currentValue} completed`)
      setPlayed((previous) => new Set(previous).add(`${activeClue.category}-${activeClue.clue}`))
    }
    closeTimerRef.current = window.setTimeout(() => {
      setActiveClue(null)
      setAnswerVisible(false)
      setClueClosing(false)
      closingRef.current = false
      closeTimerRef.current = null
    }, 300)
  }

  function scorePlayer(id: number, amount: number) {
    if (closingRef.current) return
    const player = players.find((item) => item.id === id)
    recordAction(`${player?.name || 'Player'} ${amount >= 0 ? '+' : '−'}$${Math.abs(amount).toLocaleString()}`)
    setPlayers((current) => current.map((player) => player.id === id ? { ...player, score: player.score + amount } : player))
    closeClue(true, false)
  }

  function addPlayer() {
    if (players.length >= 8) return
    const id = Math.max(0, ...players.map((player) => player.id)) + 1
    setPlayers((current) => [...current, { id, name: `Player ${id}`, score: 0, avatar: avatarColors[(id - 1) % avatarColors.length] }])
  }

  function removePlayer() {
    if (players.length <= 2) return
    setPlayers((current) => current.slice(0, -1))
  }

  function updatePlayer(id: number, changes: Partial<Player>) {
    setPlayers((current) => current.map((player) => player.id === id ? { ...player, ...changes } : player))
  }

  function uploadAvatar(id: number, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => updatePlayer(id, { avatar: String(reader.result) })
    reader.readAsDataURL(file)
  }

  function updateCategoryName(value: string) {
    setCategories((current) => current.map((category, index) => index === editCategory ? { ...category, name: value } : category))
  }

  function updateClue(index: number, field: keyof Clue, value: string) {
    setCategories((current) => current.map((category, categoryIndex) =>
      categoryIndex === editCategory
        ? { ...category, clues: category.clues.map((clue, clueIndex) => clueIndex === index ? { ...clue, [field]: value } : clue) }
        : category,
    ))
  }

  function addCategory() {
    const nextNumber = categories.length + 1
    const newCategory: Category = {
      name: `CATEGORY ${nextNumber}`,
      clues: clueValues.map((_, index) => ({
        question: `Placeholder question ${index + 1} for new category ${nextNumber}?`,
        answer: `Placeholder answer ${index + 1}`,
      })),
    }
    setCategories((current) => [...current, newCategory])
    setEditCategory(categories.length)
    setPlayed(new Set())
  }

  function deleteCategory() {
    if (categories.length <= 1 || editCategory >= categories.length) return
    setCategories((current) => current.filter((_, index) => index !== editCategory))
    setEditCategory(Math.max(0, editCategory - 1))
    setPlayed(new Set())
  }

  function persistBoards(boards: BoardSet[]) {
    setSavedBoards(boards)
    localStorage.setItem('smash-jeopardy-boards', JSON.stringify(boards))
  }

  function saveBoard() {
    const id = activeBoardId || `${Date.now()}`
    const snapshot: BoardSet = {
      id,
      name: boardName.trim() || 'Untitled board',
      categories,
      values: clueValues,
      finalClue,
    }
    persistBoards(savedBoards.some((board) => board.id === id)
      ? savedBoards.map((board) => board.id === id ? snapshot : board)
      : [...savedBoards, snapshot])
    setActiveBoardId(id)
    setBoardName(snapshot.name)
  }

  function loadBoard(id: string) {
    const board = savedBoards.find((item) => item.id === id)
    if (!board) return
    setActiveBoardId(board.id)
    setBoardName(board.name)
    setCategories(board.categories)
    setClueValues(board.values)
    setFinalClue(board.finalClue)
    setPlayed(new Set())
    setEditCategory(0)
  }

  function createBoard() {
    setActiveBoardId(null)
    setBoardName(`Question Set ${savedBoards.length + 1}`)
    setCategories(copyCategories(starterCategories))
    setClueValues([...defaultValues])
    setFinalClue({ question: 'This is the placeholder Final Jeopardy question.', answer: 'The final placeholder answer' })
    setPlayed(new Set())
    setEditCategory(0)
  }

  function resetGame() {
    recordAction('Game scores and clues reset')
    setPlayed(new Set())
    setPlayers((current) => current.map((player) => ({ ...player, score: 0 })))
    setFinalAnswerVisible(false)
    setWagers({})
  }

  function scoreFinal(player: Player, direction: 1 | -1) {
    const wager = Math.max(0, Math.min(Math.abs(player.score), wagers[player.id] || 0))
    recordAction(`${player.name} ${direction > 0 ? '+' : '−'}$${wager.toLocaleString()} · Final Jeopardy`)
    updatePlayer(player.id, { score: player.score + wager * direction })
  }

  function resetSavedProgress() {
    if (!window.confirm('Reset the current game progress? Saved board templates will be kept.')) return
    localStorage.removeItem(progressKey)
    setActiveBoardId(null)
    setBoardName('Question Set 1')
    setCategories(copyCategories(starterCategories))
    setClueValues([...defaultValues])
    setFinalClue({ question: 'This is the placeholder Final Jeopardy question.', answer: 'The final placeholder answer' })
    setPlayers(defaultPlayers.map((player) => ({ ...player })))
    setPlayed(new Set())
    setWagers({})
    setHistory([])
    setActiveClue(null)
    setAnswerVisible(false)
    setClueClosing(false)
    closingRef.current = false
    setFinalAnswerVisible(false)
    setTimerRunning(false)
    setTimeLeft(timerDuration)
  }

  function changeTheme(nextTheme: Theme) {
    setTheme(nextTheme)
    localStorage.setItem('jeopardy-theme', nextTheme)
  }

  useEffect(() => {
    const progress: SavedProgress = {
      version: 1,
      categories,
      clueValues,
      finalClue,
      boardName,
      activeBoardId,
      players,
      played: [...played],
      wagers,
      timerEnabled,
      timerDuration,
      timerWarning,
    }
    try {
      localStorage.setItem(progressKey, JSON.stringify(progress))
    } catch {
      // Keep gameplay usable if browser storage is unavailable or full.
    }
  }, [activeBoardId, boardName, categories, clueValues, finalClue, played, players, timerDuration, timerEnabled, timerWarning, wagers])

  useEffect(() => {
    if (!timerEnabled || !timerRunning || !activeClue || clueClosing) return
    const interval = window.setInterval(() => {
      setTimeLeft((current) => {
        const next = Math.max(0, current - 1)
        if (next === 5) playTimerWarning()
        if (next === 0) setTimerRunning(false)
        return next
      })
    }, 1000)
    return () => window.clearInterval(interval)
  }, [activeClue, clueClosing, timerEnabled, timerRunning, timerWarning])

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target?.matches('input, textarea, select, [contenteditable="true"]') || event.repeat) return
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === 'z') {
        event.preventDefault()
        undoLastAction()
        return
      }
      if (key === 'p') {
        event.preventDefault()
        setPresentationMode((current) => !current)
        return
      }
      if (!activeClue || clueClosing) return
      if (key === 'a' && !answerVisible) {
        event.preventDefault()
        setAnswerVisible(true)
      } else if (key === 'escape' || key === 'b') {
        event.preventDefault()
        closeClue()
      } else if (key === ' ' && timerEnabled) {
        event.preventDefault()
        if (timeLeft === 0) resetQuestionTimer()
        else setTimerRunning((current) => !current)
      } else if (key === 't' && timerEnabled) {
        event.preventDefault()
        resetQuestionTimer()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  return (
    <main className={`theme-${theme} ${presentationMode ? 'presentation-mode' : ''}`}>
      <div className="stage-background" aria-hidden="true">
        <i className="stage-shape shard-one" />
        <i className="stage-shape shard-two" />
        <i className="stage-shape shard-three" />
        <i className="stage-shape shard-four" />
        <i className="stage-shape slash-one" />
        <i className="stage-shape slash-two" />
        <i className="stage-ring ring-one" />
        <i className="stage-ring ring-two" />
        <i className="stage-cross cross-one" />
      </div>
      <header className="topbar">
        <div className="brand">
          <div className="brand-emblem">
            {theme === 'splatoon' && <img src={squidIcon} alt="" />}
            {theme === 'persona' && <img src={phantomThievesLogo} alt="" />}
          </div>
          <div>
            <div className="eyebrow">{theme === 'smash' ? 'THE ULTIMATE TRIVIA BATTLE' : theme === 'splatoon' ? 'INK, THINK, AND TAKE THE LEAD' : theme === 'persona' ? 'STEAL THE SHOW — CLAIM THE TRUTH' : 'AMERICA’S FAVORITE QUIZ SHOW'}</div>
            <h1>{theme === 'smash' ? 'SMASH' : theme === 'splatoon' ? 'SPLAT' : theme === 'persona' ? 'PHANTOM' : 'CLASSIC'}<span>!</span> JEOPARDY</h1>
          </div>
        </div>
        <div className="header-actions">
          <div className="theme-switch setup-control" aria-label="Choose visual theme">
            <button className={theme === 'smash' ? 'active' : ''} onClick={() => changeTheme('smash')} aria-pressed={theme === 'smash'}>SSBU</button>
            <button className={theme === 'splatoon' ? 'active' : ''} onClick={() => changeTheme('splatoon')} aria-pressed={theme === 'splatoon'}>Splatoon</button>
            <button className={theme === 'persona' ? 'active' : ''} onClick={() => changeTheme('persona')} aria-pressed={theme === 'persona'}>Persona 5</button>
            <button className={theme === 'jeopardy' ? 'active' : ''} onClick={() => changeTheme('jeopardy')} aria-pressed={theme === 'jeopardy'}>Jeopardy</button>
          </div>
          <button className="button ghost setup-control" onClick={resetGame}><Icon name="reset" /> Reset</button>
          <button className="button ghost presentation-toggle" onClick={() => setPresentationMode(true)}>Present</button>
          <button className="button primary setup-control" onClick={() => setEditorOpen(true)}><Icon name="edit" /> Edit game</button>
        </div>
      </header>

      {presentationMode && <button className="exit-presentation" onClick={() => setPresentationMode(false)}>Exit presentation <kbd>P</kbd></button>}

      <section className="gameplay-toolbar" aria-label="Game controls">
        <div className="undo-group">
          <button className="button ghost compact-button" onClick={undoLastAction} disabled={!history.length || clueClosing}>Undo last action</button>
          <div className="action-history" aria-live="polite">
            <strong>Recent</strong>
            {history.length ? history.slice(0, 3).map((entry) => <span key={entry.id}>{entry.label}</span>) : <span>No gameplay actions yet</span>}
          </div>
        </div>
        <div className="toolbar-setup setup-control">
          <label className="timer-option"><input type="checkbox" checked={timerEnabled} onChange={(event) => {
            if (!event.target.checked) {
              setTimerEnabled(false)
              setTimerRunning(false)
              return
            }
            if (commitTimerDuration() !== null) setTimerEnabled(true)
          }} /> Question timer</label>
          <label className="duration-option"><span>Seconds</span><input type="number" min="1" step="1" value={timerDurationInput} aria-invalid={Boolean(timerError)} onChange={(event) => {
            setTimerDurationInput(event.target.value)
            setTimerError('')
          }} onBlur={() => {
            setTimerRunning(false)
            if (commitTimerDuration() === null) setTimerEnabled(false)
          }} /></label>
          {timerError && <span className="timer-error" role="alert">{timerError}</span>}
          <label className="timer-option"><input type="checkbox" checked={timerWarning} onChange={(event) => setTimerWarning(event.target.checked)} /> Warning sound</label>
          <details className="shortcut-help">
            <summary>Shortcuts</summary>
            <div><kbd>A</kbd> Answer <kbd>B</kbd> Board <kbd>Space</kbd> Timer <kbd>T</kbd> Reset timer <kbd>⌘/Ctrl Z</kbd> Undo <kbd>P</kbd> Present</div>
          </details>
          <button className="reset-progress" onClick={resetSavedProgress}>Reset saved progress</button>
        </div>
      </section>

      <section className="players-section" aria-label="Players">
        <div className="section-label">
          <span>{theme === 'jeopardy' ? 'CONTESTANTS' : 'FIGHTERS'}</span>
          <div className="player-count">
            <button onClick={removePlayer} disabled={players.length <= 2 || presentationMode} aria-label="Remove player"><Icon name="minus" size={17} /></button>
            <strong>{players.length}</strong>
            <button onClick={addPlayer} disabled={players.length >= 8 || presentationMode} aria-label="Add player"><Icon name="plus" size={17} /></button>
          </div>
        </div>
        <div className={`players-list ${players.length >= 7 ? 'crowded' : ''}`}>
          {players.map((player, index) => (
            <article className={`player-card ${player.score === leader && player.score !== 0 ? 'leading' : ''}`} key={player.id} style={{ '--player': avatarColors[index % avatarColors.length] } as React.CSSProperties}>
              <label className="avatar-upload" title="Change profile picture">
                <Avatar player={player} />
                <input type="file" accept="image/*" disabled={presentationMode} onChange={(event) => uploadAvatar(player.id, event)} />
              </label>
              <div className="player-info">
                <input aria-label={`Player ${index + 1} name`} value={player.name} readOnly={presentationMode} onChange={(event) => updatePlayer(player.id, { name: event.target.value })} />
                <div className={`score ${player.score < 0 ? 'negative' : ''}`}>{player.score < 0 ? '−' : ''}${Math.abs(player.score).toLocaleString()}</div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="board-wrap">
        <div className="board-heading">
          <div>MAIN BOARD</div>
          <span>{played.size} / 30 CLUES PLAYED</span>
        </div>
        <div className="board" style={{ gridTemplateColumns: `repeat(${categories.length}, minmax(120px, 1fr))` }}>
          {categories.map((category, categoryIndex) => (
            <div className="category-column" key={categoryIndex}>
              <div className="category-title"><span>{category.name}</span></div>
              {category.clues.map((_, clueIndex) => {
                const isPlayed = played.has(`${categoryIndex}-${clueIndex}`)
                return (
                  <button className={`clue-tile ${isPlayed ? 'played' : ''}`} disabled={isPlayed} onClick={() => selectClue(categoryIndex, clueIndex)} key={clueIndex}>
                    {isPlayed ? <Icon name="check" size={24} /> : `$${clueValues[clueIndex]}`}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </section>

      <button className={`final-banner ${allPlayed ? 'ready' : ''}`} onClick={() => { setFinalOpen(true); setFinalAnswerVisible(false) }}>
        <div className="final-number">FINAL</div>
        <div>
          <span>{allPlayed ? 'ALL CLUES CLEARED — READY FOR' : 'THE DECISIVE ROUND'}</span>
          <strong>FINAL JEOPARDY</strong>
        </div>
        <div className="final-arrow">→</div>
      </button>

      {activeClue && currentClue && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && closeClue()}>
          <section className={`clue-modal modal-card ${answerVisible ? 'answer-visible' : ''} ${clueClosing ? 'clue-closing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="clue-heading">
            <button className="icon-button close-button" onClick={() => closeClue()} disabled={clueClosing} aria-label="Close"><Icon name="close" /></button>
            <div className="modal-stripe" />
            <div className="clue-meta"><span>{categories[activeClue.category].name}</span><strong>${currentValue}</strong></div>
            {timerEnabled && (
              <div className={`question-timer ${timeLeft <= 5 ? 'timer-warning' : ''}`}>
                <strong aria-live="polite">{timeLeft}s</strong>
                <div className="timer-track"><i style={{ width: `${Math.max(0, Math.min(100, (timeLeft / timerDuration) * 100))}%` }} /></div>
                <button onClick={() => timeLeft === 0 ? resetQuestionTimer() : setTimerRunning((current) => !current)}>{timeLeft === 0 ? 'Reset' : timerRunning ? 'Pause' : timeLeft === timerDuration ? 'Start' : 'Resume'}</button>
                <button onClick={resetQuestionTimer}>Reset</button>
              </div>
            )}
            <div className="clue-content">
              <span className="eyebrow">QUESTION</span>
              <h2 id="clue-heading">{currentClue.question}</h2>
              {answerVisible ? (
                <div className="answer-box"><span>ANSWER</span><p>{currentClue.answer}</p></div>
              ) : (
                <button className="button reveal" onClick={() => setAnswerVisible(true)}><Icon name="eye" /> Reveal answer</button>
              )}
            </div>
            {answerVisible && (
              <div className="score-panel">
                <span>WHO GOT IT RIGHT?</span>
                <div className="score-options">
                  {players.map((player) => (
                    <div className="score-player" key={player.id}>
                      <Avatar player={player} />
                      <span>{player.name || 'Player'}</span>
                      <div>
                        <button className="miss" disabled={clueClosing} onClick={() => scorePlayer(player.id, -currentValue)} aria-label={`Deduct from ${player.name}`}><Icon name="minus" size={16} /></button>
                        <button className="correct" disabled={clueClosing} onClick={() => scorePlayer(player.id, currentValue)} aria-label={`Award to ${player.name}`}><Icon name="check" size={16} /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <button className="skip-link" disabled={clueClosing} onClick={() => closeClue(true)}>No one — clear this clue</button>
              </div>
            )}
          </section>
        </div>
      )}

      {editorOpen && (
        <div className="modal-backdrop">
          <section className="editor modal-card" role="dialog" aria-modal="true" aria-labelledby="editor-heading">
            <div className="editor-header">
              <div><span className="eyebrow">GAME SETTINGS</span><h2 id="editor-heading">Edit the board</h2></div>
              <button className="icon-button" onClick={() => setEditorOpen(false)} aria-label="Close editor"><Icon name="close" /></button>
            </div>
            <div className="board-library">
              <label className="board-name-field"><span>Board name</span><input value={boardName} onChange={(event) => setBoardName(event.target.value)} /></label>
              <label className="saved-board-field">
                <span>Saved boards</span>
                <select value={activeBoardId || ''} onChange={(event) => loadBoard(event.target.value)}>
                  <option value="" disabled>{savedBoards.length ? 'Choose a board' : 'No saved boards yet'}</option>
                  {savedBoards.map((board) => <option value={board.id} key={board.id}>{board.name}</option>)}
                </select>
              </label>
              <button className="button ghost library-button" onClick={createBoard}><Icon name="plus" size={17} /> New board</button>
              <button className="button primary library-button" onClick={saveBoard}><Icon name="check" size={17} /> Save board</button>
            </div>
            <div className="editor-body">
              <nav className="editor-tabs" aria-label="Categories">
                {categories.map((category, index) => <button className={editCategory === index ? 'active' : ''} onClick={() => setEditCategory(index)} key={index}><b>{String(index + 1).padStart(2, '0')}</b><span>{category.name}</span></button>)}
                <button className="add-category-tab" onClick={addCategory}><b><Icon name="plus" size={15} /></b><span>Add category</span></button>
                <button className={editCategory === categories.length ? 'active final-tab' : 'final-tab'} onClick={() => setEditCategory(categories.length)}><b>F</b><span>Final Jeopardy</span></button>
              </nav>
              <div className="editor-fields">
                {editCategory < categories.length ? (
                  <>
                    <div className="category-edit-heading">
                      <label className="field category-field"><span>Category name</span><input value={categories[editCategory].name} onChange={(event) => updateCategoryName(event.target.value)} /></label>
                      <button className="delete-category-button" onClick={deleteCategory} disabled={categories.length <= 1}><Icon name="minus" size={16} /> Delete category</button>
                    </div>
                    {categories[editCategory].clues.map((clue, index) => (
                      <div className="edit-clue" key={index}>
                        <label className="value-badge"><span>Value</span><div>$<input type="number" min="0" step="50" value={clueValues[index]} onChange={(event) => setClueValues(clueValues.map((value, valueIndex) => valueIndex === index ? Math.max(0, Number(event.target.value)) : value))} /></div></label>
                        <label className="field"><span>Question</span><textarea value={clue.question} onChange={(event) => updateClue(index, 'question', event.target.value)} /></label>
                        <label className="field"><span>Answer</span><textarea value={clue.answer} onChange={(event) => updateClue(index, 'answer', event.target.value)} /></label>
                      </div>
                    ))}
                  </>
                ) : (
                  <div className="final-edit">
                    <div className="final-edit-mark">F</div>
                    <label className="field"><span>Final question</span><textarea value={finalClue.question} onChange={(event) => setFinalClue({ ...finalClue, question: event.target.value })} /></label>
                    <label className="field"><span>Final answer</span><textarea value={finalClue.answer} onChange={(event) => setFinalClue({ ...finalClue, answer: event.target.value })} /></label>
                  </div>
                )}
              </div>
            </div>
            <div className="editor-footer"><span>Changes are applied instantly.</span><button className="button primary" onClick={() => setEditorOpen(false)}><Icon name="check" /> Done editing</button></div>
          </section>
        </div>
      )}

      {finalOpen && (
        <div className="modal-backdrop">
          <section className="final-modal modal-card" role="dialog" aria-modal="true" aria-labelledby="final-heading">
            <button className="icon-button close-button" onClick={() => setFinalOpen(false)} aria-label="Close"><Icon name="close" /></button>
            <div className="final-kicker">THE FINAL BATTLE</div>
            <h2 id="final-heading">FINAL <i>JEOPARDY</i></h2>
            <div className="final-question">{finalClue.question}</div>
            {!finalAnswerVisible ? (
              <>
                <div className="wagers">
                  {players.map((player) => (
                    <label key={player.id}><Avatar player={player} /><span>{player.name}</span><div><b>$</b><input type="number" min="0" max={Math.abs(player.score)} value={wagers[player.id] ?? ''} placeholder="Wager" onChange={(event) => setWagers({ ...wagers, [player.id]: Number(event.target.value) })} /></div></label>
                  ))}
                </div>
                <button className="button reveal final-reveal" onClick={() => setFinalAnswerVisible(true)}><Icon name="eye" /> Lock wagers & reveal</button>
              </>
            ) : (
              <>
                <div className="answer-box final-answer"><span>ANSWER</span><p>{finalClue.answer}</p></div>
                <div className="final-scoring">
                  {players.map((player) => <div key={player.id}><span>{player.name} · ${wagers[player.id] || 0}</span><button className="miss" onClick={() => scoreFinal(player, -1)}><Icon name="minus" /></button><button className="correct" onClick={() => scoreFinal(player, 1)}><Icon name="check" /></button></div>)}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
