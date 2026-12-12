import { useEffect, useState } from 'react';
import { authAPI, squadAPI, safetyAPI } from './services/api';

export default function App() {
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({
    full_name: '',
    email: 'aarav@college.edu.in',
    password: 'hashed_pw_1',
    phone: '',
    college_name: 'BIT Mesra',
    contact_name: '',
    contact_phone: '',
  });
  const [error, setError] = useState('');

  // Squad state
  const [openSquads, setOpenSquads] = useState([]);
  const [matchForm, setMatchForm] = useState({
    origin: 'Main Bus Stand',
    destination_sector: 'Sector 1',
    departure_time: new Date().toISOString().slice(0, 16),
  });
  const [activeSquadId, setActiveSquadId] = useState(null);
  const [roomData, setRoomData] = useState(null);
  const [chatText, setChatText] = useState('');

  // Safe-Walk Relay state
  const [walkForm, setWalkForm] = useState({
    start_location: 'Sector 1 Auto Stand',
    destination: 'Hostel Block B',
    duration_minutes: 10,
  });
  const [safetyState, setSafetyState] = useState({ checkin: null, alert_contacts: [] });
  const [secondsLeft, setSecondsLeft] = useState(null);

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res =
        authMode === 'login'
          ? await authAPI.login({ email: authForm.email, password: authForm.password })
          : await authAPI.register(authForm);
      setUser(res.user);
    } catch (err) {
      setError(err.message);
    }
  };

  const loadOpenSquads = async () => {
    try {
      const list = await squadAPI.listOpen();
      setOpenSquads(list);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (!user) return;
    loadOpenSquads();
  }, [user]);

  // Poll active squad room
  useEffect(() => {
    if (!activeSquadId) return;
    const fetchRoom = async () => {
      const data = await squadAPI.getDetails(activeSquadId);
      setRoomData(data);
    };
    fetchRoom();
    const id = setInterval(fetchRoom, 3000);
    return () => clearInterval(id);
  }, [activeSquadId]);

  // Poll Safe-Walk Relay status & countdown
  useEffect(() => {
    if (!user) return;
    const checkSafety = async () => {
      const data = await safetyAPI.getStatus(user.user_id);
      setSafetyState(data);
      if (data.checkin?.status === 'ACTIVE') {
        const diff = Math.max(
          0,
          Math.floor((new Date(data.checkin.expected_arrival) - Date.now()) / 1000)
        );
        setSecondsLeft(diff);
      } else {
        setSecondsLeft(null);
      }
    };
    checkSafety();
    const id = setInterval(checkSafety, 1000);
    return () => clearInterval(id);
  }, [user]);

  const handleMatchSquad = async (e) => {
    e.preventDefault();
    try {
      const res = await squadAPI.match({
        user_id: user.user_id,
        origin: matchForm.origin,
        destination_sector: matchForm.destination_sector,
        departure_time: new Date(matchForm.departure_time).toISOString(),
      });
      setActiveSquadId(res.squad.squad_id);
      loadOpenSquads();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    await squadAPI.sendMessage(activeSquadId, {
      sender_id: user.user_id,
      message: chatText,
    });
    setChatText('');
    const data = await squadAPI.getDetails(activeSquadId);
    setRoomData(data);
  };

  const handleStartWalk = async (e) => {
    e.preventDefault();
    const checkin = await safetyAPI.start({
      user_id: user.user_id,
      squad_id: activeSquadId,
      ...walkForm,
    });
    setSafetyState({ checkin, alert_contacts: [] });
  };

  const handleReachedSafely = async () => {
    if (!safetyState.checkin) return;
    await safetyAPI.markSafe(safetyState.checkin.checkin_id);
    setSafetyState({ checkin: null, alert_contacts: [] });
    setSecondsLeft(null);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h1 className="text-2xl font-bold text-amber-400">🚕 SquadRide</h1>
          <p className="text-sm text-slate-400 mt-1">
            Find Your Squad. Share Your Ride. Reach Safely.
          </p>

          <div className="flex gap-2 mt-5">
            <button
              onClick={() => setAuthMode('login')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium ${
                authMode === 'login' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800'
              }`}
            >
              Student Login
            </button>
            <button
              onClick={() => setAuthMode('register')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium ${
                authMode === 'register' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800'
              }`}
            >
              Verify & Register
            </button>
          </div>

          <form onSubmit={handleAuth} className="mt-4 space-y-3">
            {authMode === 'register' && (
              <>
                <input
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
                  placeholder="Full Name"
                  value={authForm.full_name}
                  onChange={(e) => setAuthForm({ ...authForm, full_name: e.target.value })}
                  required
                />
                <input
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
                  placeholder="College Name"
                  value={authForm.college_name}
                  onChange={(e) => setAuthForm({ ...authForm, college_name: e.target.value })}
                />
                <input
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
                  placeholder="Trusted Contact Name"
                  value={authForm.contact_name}
                  onChange={(e) => setAuthForm({ ...authForm, contact_name: e.target.value })}
                />
                <input
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
                  placeholder="Trusted Contact Phone"
                  value={authForm.contact_phone}
                  onChange={(e) => setAuthForm({ ...authForm, contact_phone: e.target.value })}
                />
              </>
            )}

            <input
              type="email"
              className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
              placeholder="College Email (.edu / .ac.in)"
              value={authForm.email}
              onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
              required
            />
            <input
              type="password"
              className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
              placeholder="Password"
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
              required
            />

            {error && <p className="text-red-400 text-sm">{error}</p>}

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300"
            >
              {authMode === 'login' ? 'Enter SquadRide' : 'Verify Student Account'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <header className="max-w-6xl mx-auto flex flex-wrap justify-between items-center pb-6 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-amber-400">🚕 SquadRide</h1>
          <p className="text-xs text-slate-400">
            Welcome, {user.full_name} {user.is_verified ? '✅ Verified Student' : '⚠️ Unverified'}
          </p>
        </div>
        <button
          onClick={() => setUser(null)}
          className="px-3 py-1.5 text-sm bg-slate-800 rounded-lg hover:bg-slate-700"
        >
          Logout
        </button>
      </header>

      <main className="max-w-6xl mx-auto grid md:grid-cols-2 gap-6 mt-6">
        {/* LEFT COLUMN: 10-Min Squad Matching & Live Room */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
          <h2 className="text-lg font-semibold text-amber-300">🚖 Instant Auto-Pool Squads</h2>

          <form onSubmit={handleMatchSquad} className="space-y-3">
            <input
              className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
              placeholder="Pickup Hub (e.g., Main Bus Stand)"
              value={matchForm.origin}
              onChange={(e) => setMatchForm({ ...matchForm, origin: e.target.value })}
              required
            />
            <input
              className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
              placeholder="Destination Sector (e.g., Sector 1)"
              value={matchForm.destination_sector}
              onChange={(e) => setMatchForm({ ...matchForm, destination_sector: e.target.value })}
              required
            />
            <input
              type="datetime-local"
              className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
              value={matchForm.departure_time}
              onChange={(e) => setMatchForm({ ...matchForm, departure_time: e.target.value })}
              required
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-amber-400 text-slate-950 font-semibold hover:bg-amber-300"
            >
              Find / Create Squad (±10 Min Window)
            </button>
          </form>

          {/* Active Squad Room */}
          {roomData && (
            <div className="bg-slate-950 border border-amber-400/40 rounded-xl p-4 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="font-semibold text-amber-300">
                  Squad #{roomData.squad.squad_id}: {roomData.squad.origin} → {roomData.squad.destination_sector}
                </h3>
                <button
                  onClick={() => squadAPI.confirmArrival(activeSquadId, user.user_id)}
                  className="text-xs px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-semibold"
                >
                  Mark Arrived
                </button>
              </div>

              <div className="text-xs text-slate-300 space-y-1">
                <p className="font-medium text-slate-400">Members ({roomData.members.length}/{roomData.squad.max_capacity}):</p>
                {roomData.members.map((m) => (
                  <div key={m.user_id} className="flex justify-between">
                    <span>{m.full_name} {m.is_verified ? '🎓' : ''}</span>
                    <span>{m.arrived_safely ? '✅ Reached' : '🚕 En route'}</span>
                  </div>
                ))}
              </div>

              {/* Squad Chat */}
              <div className="h-32 overflow-y-auto bg-slate-900 rounded-lg p-2.5 space-y-1.5 text-sm">
                {roomData.messages.length === 0 ? (
                  <p className="text-slate-500 text-xs">Coordinate pickup spot with your squad...</p>
                ) : (
                  roomData.messages.map((msg) => (
                    <div key={msg.message_id}>
                      <span className="font-semibold text-amber-300">{msg.sender_name}: </span>
                      <span>{msg.message}</span>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  className="flex-1 p-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
                  placeholder="Message squad..."
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                />
                <button className="px-4 py-2 rounded-lg bg-amber-400 text-slate-950 text-sm font-semibold">
                  Send
                </button>
              </form>
            </div>
          )}

          {/* Open Squads List */}
          <div>
            <h3 className="text-sm font-medium text-slate-400 mb-2">Open Squads Nearby</h3>
            <div className="space-y-2">
              {openSquads.map((sq) => (
                <div
                  key={sq.squad_id}
                  onClick={() => setActiveSquadId(sq.squad_id)}
                  className="p-3 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer flex justify-between items-center text-sm"
                >
                  <div>
                    <p className="font-medium">{sq.origin} → {sq.destination_sector}</p>
                    <p className="text-xs text-slate-400">
                      Departs: {new Date(sq.departure_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <span className="text-xs px-2 py-1 rounded bg-slate-900 text-amber-300">
                    {sq.member_count}/{sq.max_capacity} seats
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Safe-Walk Relay */}
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
          <h2 className="text-lg font-semibold text-emerald-400">🛡️ Safe-Walk Relay</h2>
          <p className="text-sm text-slate-400">
            Start a timed safety check-in for the final stretch to your PG or hostel.
          </p>

          {!safetyState.checkin ? (
            <form onSubmit={handleStartWalk} className="space-y-3">
              <input
                className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
                placeholder="Drop-off Point"
                value={walkForm.start_location}
                onChange={(e) => setWalkForm({ ...walkForm, start_location: e.target.value })}
                required
              />
              <input
                className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700"
                placeholder="PG / Hostel Destination"
                value={walkForm.destination}
                onChange={(e) => setWalkForm({ ...walkForm, destination: e.target.value })}
                required
              />
              <div className="flex gap-2">
                {[5, 10, 15].map((mins) => (
                  <button
                    type="button"
                    key={mins}
                    onClick={() => setWalkForm({ ...walkForm, duration_minutes: mins })}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium ${
                      walkForm.duration_minutes === mins
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400"
              >
                Start Safe-Walk Timer
              </button>
            </form>
          ) : (
            <div
              className={`p-5 rounded-xl border space-y-4 ${
                safetyState.checkin.status === 'OVERDUE'
                  ? 'bg-red-950/60 border-red-500'
                  : 'bg-slate-950 border-emerald-500/50'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="text-xs uppercase tracking-wider font-semibold">
                  Status: {safetyState.checkin.status}
                </span>
                {secondsLeft !== null && (
                  <span className="text-2xl font-mono font-bold text-emerald-400">
                    {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-300">
                Walking from <strong>{safetyState.checkin.start_location}</strong> to{' '}
                <strong>{safetyState.checkin.destination}</strong>
              </p>

              {safetyState.checkin.status === 'OVERDUE' && (
                <div className="p-3 rounded-lg bg-red-900/60 text-xs space-y-1">
                  <p className="font-bold text-red-200">
                    🚨 Check-in Overdue! Trusted contacts notified:
                  </p>
                  {safetyState.alert_contacts.length === 0 ? (
                    <p>No trusted contacts saved yet.</p>
                  ) : (
                    safetyState.alert_contacts.map((c) => (
                      <p key={c.contact_id}>
                        • {c.contact_name} ({c.relationship}) — {c.contact_phone}
                      </p>
                    ))
                  )}
                </div>
              )}

              <button
                onClick={handleReachedSafely}
                className="w-full py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-base hover:bg-emerald-400"
              >
                ✅ Reached Safely
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}