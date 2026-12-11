import { useState, useEffect } from 'react'

const INITIAL_SQUADS = [
  {
    id: 1,
    mode: 'Auto-Pool',
    origin: 'Railway Station Gate 2',
    corridor: 'North PG Lane',
    leavingIn: 5,
    totalFare: 100,
    maxSeats: 4,
    members: ['Akanksha (Host)', 'Rohan'],
  },
  {
    id: 2,
    mode: 'Safe-Walk',
    origin: 'Main Bus Stand',
    corridor: 'Hostel Blocks A–D',
    leavingIn: 8,
    totalFare: 0,
    maxSeats: 6,
    members: ['Priya (Host)', 'Kabir', 'Neha'],
  },
  {
    id: 3,
    mode: 'Auto-Pool',
    origin: 'NH Highway Junction',
    corridor: 'Engineering Chowk',
    leavingIn: 10,
    totalFare: 120,
    maxSeats: 4,
    members: ['Aditya (Host)'],
  },
]

function App() {
  const currentUser = 'Vaibhav'

  // Squads & filter state
  const [squads, setSquads] = useState(INITIAL_SQUADS)
  const [selectedCorridor, setSelectedCorridor] = useState('All')

  // Quick-post form state
  const [origin, setOrigin] = useState('Railway Station Gate 2')
  const [corridor, setCorridor] = useState('North PG Lane')
  const [leavingIn, setLeavingIn] = useState(5)
  const [mode, setMode] = useState('Auto-Pool')

  // Squad chat state
  const [activeChatId, setActiveChatId] = useState(1)
  const [chatInput, setChatInput] = useState('')
  const [messagesBySquad, setMessagesBySquad] = useState({
    1: [
      { sender: 'Akanksha', text: 'Waiting near Gate 2 tea stall!' },
      { sender: 'Rohan', text: '2 mins away, splitting ₹100 auto.' },
    ],
  })

  // Safe-Walk check-in timer state
  const [walkMinutes, setWalkMinutes] = useState(15)
  const [secondsLeft, setSecondsLeft] = useState(15 * 60)
  const [timerRunning, setTimerRunning] = useState(false)
  const [reachedSafely, setReachedSafely] = useState(false)
  const [sliderValue, setSliderValue] = useState(0)

  // Countdown tick for Safe-Walk timer
  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return

    const interval = setInterval(() => {
      setSecondsLeft((prev) => prev - 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [timerRunning, secondsLeft])

  // Create a new squad
  function handleCreateSquad(e) {
    e.preventDefault()
    const newSquad = {
      id: Date.now(),
      mode,
      origin,
      corridor,
      leavingIn: Number(leavingIn),
      totalFare: mode === 'Auto-Pool' ? 100 : 0,
      maxSeats: mode === 'Auto-Pool' ? 4 : 6,
      members: [`${currentUser} (Host)`],
    }
    setSquads([newSquad, ...squads])
    setActiveChatId(newSquad.id)
  }

  // Join or leave an existing squad
  function handleToggleJoin(squadId) {
    setSquads(
      squads.map((squad) => {
        if (squad.id !== squadId) return squad

        const isMember = squad.members.some((m) => m.startsWith(currentUser))
        if (isMember) {
          return {
            ...squad,
            members: squad.members.filter((m) => !m.startsWith(currentUser)),
          }
        }
        if (squad.members.length >= squad.maxSeats) return squad

        return {
          ...squad,
          members: [...squad.members, currentUser],
        }
      })
    )
  }

  // Send a chat message or quick status pill
  function sendChatMessage(text) {
    if (!text.trim() || !activeChatId) return
    const currentMessages = messagesBySquad[activeChatId] || []
    setMessagesBySquad({
      ...messagesBySquad,
      [activeChatId]: [...currentMessages, { sender: currentUser, text }],
    })
    setChatInput('')
  }

  // Safe-Walk controls
  function handleStartTimer() {
    setReachedSafely(false)
    setSliderValue(0)
    setSecondsLeft(walkMinutes * 60)
    setTimerRunning(true)
  }

  function handleSliderChange(e) {
    const val = Number(e.target.value)
    setSliderValue(val)
    if (val >= 95) {
      setSliderValue(100)
      setTimerRunning(false)
      setReachedSafely(true)
    }
  }

  const filteredSquads =
    selectedCorridor === 'All'
      ? squads
      : squads.filter((s) => s.corridor === selectedCorridor)

  const activeSquad = squads.find((s) => s.id === activeChatId)
  const formattedMins = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const formattedSecs = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="app-container">
      {/* Top Bar */}
      <header className="navbar">
        <div>
          <h1>SquadRide</h1>
          <p>Last-Mile Auto-Pool &amp; Safe-Walk Relay</p>
        </div>
        <div>
          <span>{currentUser} • Verified College ID ✓</span>
        </div>
      </header>

      <main className="main-layout">
        {/* Left Column: Create & Join Squads */}
        <section className="commute-hub">
          <form onSubmit={handleCreateSquad} className="quick-post-form">
            <h2>Start an Instant Squad</h2>

            <label>
              Pickup Point
              <select value={origin} onChange={(e) => setOrigin(e.target.value)}>
                <option>Railway Station Gate 2</option>
                <option>Main Bus Stand</option>
                <option>NH Highway Junction</option>
              </select>
            </label>

            <label>
              Destination Corridor
              <select value={corridor} onChange={(e) => setCorridor(e.target.value)}>
                <option>North PG Lane</option>
                <option>Hostel Blocks A–D</option>
                <option>Engineering Chowk</option>
              </select>
            </label>

            <label>
              Leaving In
              <select value={leavingIn} onChange={(e) => setLeavingIn(e.target.value)}>
                <option value={5}>5 mins</option>
                <option value={8}>8 mins</option>
                <option value={10}>10 mins</option>
              </select>
            </label>

            <label>
              Mode
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option>Auto-Pool</option>
                <option>Safe-Walk</option>
              </select>
            </label>

            <button type="submit">Leaving Soon — Create Squad</button>
          </form>

          {/* Corridor Filters */}
          <nav className="corridor-filter">
            {['All', 'North PG Lane', 'Hostel Blocks A–D', 'Engineering Chowk'].map(
              (item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSelectedCorridor(item)}
                >
                  {item}
                </button>
              )
            )}
          </nav>

          {/* Active Squad Cards */}
          <section className="squads-feed">
            {filteredSquads.map((squad) => {
              const isJoined = squad.members.some((m) => m.startsWith(currentUser))
              const splitFare =
                squad.mode === 'Auto-Pool' && squad.members.length > 0
                  ? Math.round(squad.totalFare / squad.members.length)
                  : 0

              return (
                <article key={squad.id} className="squad-card">
                  <div>
                    <strong>{squad.mode}</strong> • Leaving in {squad.leavingIn} mins
                  </div>

                  <h3>
                    {squad.origin} → {squad.corridor}
                  </h3>

                  <p>
                    Seats: {squad.members.length} / {squad.maxSeats}
                    {squad.mode === 'Auto-Pool' &&
                      ` • Est. ₹${splitFare} / student (Total ₹${squad.totalFare})`}
                  </p>

                  <p>Members: {squad.members.join(', ')}</p>

                  <div>
                    <button type="button" onClick={() => handleToggleJoin(squad.id)}>
                      {isJoined ? 'Leave Squad' : 'Join Squad'}
                    </button>
                    <button type="button" onClick={() => setActiveChatId(squad.id)}>
                      Open Chat
                    </button>
                  </div>
                </article>
              )
            })}
          </section>
        </section>

        {/* Right Column: Safe-Walk Relay & Squad Chat */}
        <aside className="side-panel">
          {/* Safe-Walk Check-In Timer */}
          <section className="safe-walk-card">
            <h2>Safe-Walk Relay Timer</h2>
            <p>
              Status:{' '}
              <strong>
                {reachedSafely
                  ? 'Reached PG/Hostel Safely ✓'
                  : secondsLeft === 0
                  ? 'ALERT: Trusted Peers Pinged!'
                  : timerRunning
                  ? 'Active Countdown'
                  : 'Standby'}
              </strong>
            </p>

            <div className="timer-display">
              {formattedMins}:{formattedSecs}
            </div>

            <label>
              Walk Duration (mins)
              <input
                type="number"
                min="1"
                max="60"
                value={walkMinutes}
                onChange={(e) => setWalkMinutes(Number(e.target.value))}
              />
            </label>

            <button type="button" onClick={handleStartTimer}>
              Start Check-In Timer
            </button>

            <div>
              <label>
                Slide to Confirm "Reached Safely" ({sliderValue}%)
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sliderValue}
                  onChange={handleSliderChange}
                />
              </label>
            </div>
          </section>

          {/* Live Squad Chat */}
          <section className="squad-chat-card">
            <h2>
              Squad Chat {activeSquad ? `(${activeSquad.corridor})` : ''}
            </h2>

            <div className="chat-messages">
              {(messagesBySquad[activeChatId] || []).map((msg, index) => (
                <p key={index}>
                  <strong>{msg.sender}:</strong> {msg.text}
                </p>
              ))}
            </div>

            <div>
              {['At Gate 2', 'Got an Auto', '2 Mins Away', 'Splitting Fare'].map(
                (pill) => (
                  <button
                    key={pill}
                    type="button"
                    onClick={() => sendChatMessage(pill)}
                  >
                    {pill}
                  </button>
                )
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                sendChatMessage(chatInput)
              }}
            >
              <input
                type="text"
                placeholder="Type update..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
              />
              <button type="submit">Send</button>
            </form>
          </section>
        </aside>
      </main>
    </div>
  )
}

export default App