import { useCallback, useEffect, useRef, useState } from 'react';
import { authAPI, squadAPI, safetyAPI } from './services/api';

const QUICK_SECTORS = ['Sector 1', 'Sector 2', 'Sector 3', 'Sector 4', 'Hostel Gate'];
const WALK_PRESETS = [1, 5, 10, 15];

function formatLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function toLocalSqlTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShortTime(ts) {
  if (!ts) return '--:--';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getInitials(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'SR'
  );
}

function normalizeRoomData(data) {
  if (!data) return null;
  const squad = data.squad || data;
  return {
    squad,
    members: Array.isArray(data.members) ? data.members : [],
    messages: Array.isArray(data.messages) ? data.messages : [],
  };
}

function normalizeSafetyData(data) {
  if (!data) return { checkin: null, alert_contacts: [], history: [] };
  return {
    checkin: data.checkin ?? data.active_checkin ?? null,
    alert_contacts: data.alert_contacts ?? data.trusted_contacts ?? [],
    history: Array.isArray(data.history) ? data.history : [],
  };
}

function loadSavedUser() {
  try {
    const raw = localStorage.getItem('squadride_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(loadSavedUser);
  const [toast, setToast] = useState(null);

  // Auth form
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
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Squads state
  const [openSquads, setOpenSquads] = useState([]);
  const [squadsLoading, setSquadsLoading] = useState(false);
  const [matchForm, setMatchForm] = useState({
    origin: 'Main Bus Stand',
    destination_sector: 'Sector 1',
    departure_time: formatLocalDateTimeInput(),
  });
  const [matchLoading, setMatchLoading] = useState(false);
  const [activeSquadId, setActiveSquadId] = useState(null);
  const [roomData, setRoomData] = useState(null);
  const [chatText, setChatText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Safe-Walk & Trusted Contacts state
  const [walkForm, setWalkForm] = useState({
    start_location: 'Sector 1 Auto Stand',
    destination: 'Hostel Block B',
    duration_minutes: 10,
  });
  const [walkLoading, setWalkLoading] = useState(false);
  const [safetyState, setSafetyState] = useState({
    checkin: null,
    alert_contacts: [],
    history: [],
  });
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [totalDurationSec, setTotalDurationSec] = useState(600);
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    contact_name: '',
    contact_phone: '',
    relationship: 'Parent',
  });
  const [savingContact, setSavingContact] = useState(false);

  // Refs to prevent stale poll flicker and auto-scroll chat cleanly
  const ignoreSafetyPollUntilRef = useRef(0);
  const chatEndRef = useRef(null);
  const prevMsgCountRef = useRef(0);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const loadOpenSquads = useCallback(async (silent = false) => {
    if (!silent) setSquadsLoading(true);
    try {
      const list = await squadAPI.listOpen();
      setOpenSquads(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load squads:', err);
    } finally {
      if (!silent) setSquadsLoading(false);
    }
  }, []);

  const fetchRoom = useCallback(async (squadId) => {
    if (!squadId) return;
    try {
      const data = await squadAPI.getDetails(squadId);
      setRoomData(normalizeRoomData(data));
    } catch (err) {
      console.error('Failed to fetch squad room:', err);
    }
  }, []);

  const fetchSafetyStatus = useCallback(async (userId, force = false) => {
    if (!userId) return;
    if (!force && Date.now() < ignoreSafetyPollUntilRef.current) return;

    try {
      const raw = await safetyAPI.getStatus(userId);
      if (!force && Date.now() < ignoreSafetyPollUntilRef.current) return;

      const normalized = normalizeSafetyData(raw);
      setSafetyState(normalized);

      if (normalized.checkin?.status === 'ACTIVE') {
        const remaining =
          typeof normalized.checkin.seconds_remaining === 'number'
            ? normalized.checkin.seconds_remaining
            : Math.max(
                0,
                Math.floor(
                  (new Date(normalized.checkin.expected_arrival).getTime() - Date.now()) / 1000
                )
              );
        setSecondsLeft(remaining);
        setTotalDurationSec((prev) => Math.max(prev, remaining || 60));
      } else {
        setSecondsLeft(null);
      }
    } catch (err) {
      console.error('Failed to fetch safety status:', err);
    }
  }, []);

  // Load initial dashboard data + refresh open squads periodically
  useEffect(() => {
    if (!user) return;
    loadOpenSquads();
    const id = setInterval(() => loadOpenSquads(true), 8000);
    return () => clearInterval(id);
  }, [user, loadOpenSquads]);

  // Poll active squad room every 3 seconds
  useEffect(() => {
    if (!user || !activeSquadId) return;
    fetchRoom(activeSquadId);
    const id = setInterval(() => fetchRoom(activeSquadId), 3000);
    return () => clearInterval(id);
  }, [user, activeSquadId, fetchRoom]);

  // Auto-scroll squad chat when new messages arrive
  useEffect(() => {
    const count = roomData?.messages?.length || 0;
    if (count > prevMsgCountRef.current) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMsgCountRef.current = count;
  }, [roomData?.messages?.length]);

  // Poll Safe-Walk status every 4 seconds
  useEffect(() => {
    if (!user) return;
    fetchSafetyStatus(user.user_id, true);
    const id = setInterval(() => fetchSafetyStatus(user.user_id), 4000);
    return () => clearInterval(id);
  }, [user, fetchSafetyStatus]);

  // Smooth 1-second local countdown synced to Postgres seconds_remaining
  useEffect(() => {
    if (safetyState.checkin?.status !== 'ACTIVE' || secondsLeft === null) return;

    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (user) fetchSafetyStatus(user.user_id, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [safetyState.checkin?.status, safetyState.checkin?.checkin_id, secondsLeft === null, user, fetchSafetyStatus]);

  // Handlers
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res =
        authMode === 'login'
          ? await authAPI.login({ email: authForm.email, password: authForm.password })
          : await authAPI.register(authForm);

      if (res.token) localStorage.setItem('squadride_token', res.token);
      localStorage.setItem('squadride_user', JSON.stringify(res.user));
      setUser(res.user);
      showToast(
        authMode === 'login'
          ? `Welcome back, ${res.user.full_name}!`
          : `Account verified for ${res.user.full_name}!`
      );
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('squadride_token');
    localStorage.removeItem('squadride_user');
    setUser(null);
    setOpenSquads([]);
    setActiveSquadId(null);
    setRoomData(null);
    setChatText('');
    setSafetyState({ checkin: null, alert_contacts: [], history: [] });
    setSecondsLeft(null);
    setAuthError('');
  };

  const handleMatchSquad = async (e) => {
    e.preventDefault();
    setMatchLoading(true);
    try {
      const localDeparture = toLocalSqlTimestamp(new Date(matchForm.departure_time));
      const res = await squadAPI.match({
        user_id: user.user_id,
        origin: matchForm.origin,
        destination_sector: matchForm.destination_sector,
        departure_time: localDeparture,
      });

      const matchedId = res.squad?.squad_id ?? res.squad_id;
      if (matchedId) {
        setActiveSquadId(matchedId);
        await fetchRoom(matchedId);
      }
      await loadOpenSquads(true);
      showToast(res.matched ? 'Matched with an active squad nearby!' : 'New squad created!');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setMatchLoading(false);
    }
  };

  const handleJoinSelectedSquad = async () => {
    if (!roomData?.squad) return;
    setMatchLoading(true);
    try {
      const sq = roomData.squad;
      const res = await squadAPI.match({
        user_id: user.user_id,
        origin: sq.origin,
        destination_sector: sq.destination_sector,
        departure_time: toLocalSqlTimestamp(new Date(sq.departure_time)),
      });
      const matchedId = res.squad?.squad_id ?? res.squad_id ?? sq.squad_id;
      setActiveSquadId(matchedId);
      await Promise.all([fetchRoom(matchedId), loadOpenSquads(true)]);
      showToast(`Joined Squad #${matchedId}!`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setMatchLoading(false);
    }
  };

  const handleConfirmArrival = async () => {
    if (!activeSquadId) return;
    try {
      const res = await squadAPI.confirmArrival(activeSquadId, user.user_id);
      await Promise.all([fetchRoom(activeSquadId), loadOpenSquads(true)]);
      showToast(
        res.squad_completed
          ? 'Everyone arrived safely! Squad marked completed.'
          : 'Arrival confirmed! Stay safe.'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatText.trim() || !activeSquadId || sendingMsg) return;
    setSendingMsg(true);
    try {
      await squadAPI.sendMessage(activeSquadId, {
        sender_id: user.user_id,
        message: chatText.trim(),
      });
      setChatText('');
      await fetchRoom(activeSquadId);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleStartWalk = async (e) => {
    e.preventDefault();
    setWalkLoading(true);
    ignoreSafetyPollUntilRef.current = Date.now() + 2500;
    try {
      const checkin = await safetyAPI.start({
        user_id: user.user_id,
        squad_id: activeSquadId,
        start_location: walkForm.start_location,
        destination: walkForm.destination,
        duration_minutes: walkForm.duration_minutes,
      });

      const secs =
        typeof checkin.seconds_remaining === 'number'
          ? checkin.seconds_remaining
          : Number(walkForm.duration_minutes) * 60;

      setTotalDurationSec(secs);
      setSecondsLeft(secs);
      setSafetyState((prev) => ({ ...prev, checkin }));
      showToast(`Safe-Walk timer started (${walkForm.duration_minutes} min).`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setWalkLoading(false);
    }
  };

  const handleReachedSafely = async () => {
    if (!safetyState.checkin) return;
    setWalkLoading(true);
    ignoreSafetyPollUntilRef.current = Date.now() + 3000;
    try {
      await safetyAPI.markSafe(safetyState.checkin.checkin_id);
      setSafetyState((prev) => ({
        ...prev,
        checkin: null,
        history: [{ ...prev.checkin, status: 'SAFE', completed_at: new Date().toISOString() }, ...prev.history].slice(0, 5),
      }));
      setSecondsLeft(null);
      showToast('Marked as Reached Safely! Trusted contacts are all clear.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setWalkLoading(false);
    }
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!contactForm.contact_name.trim() || !contactForm.contact_phone.trim()) return;
    setSavingContact(true);
    try {
      const created = await safetyAPI.addContact({
        user_id: user.user_id,
        ...contactForm,
      });
      setSafetyState((prev) => ({
        ...prev,
        alert_contacts: [...prev.alert_contacts, created],
      }));
      setContactForm({ contact_name: '', contact_phone: '', relationship: 'Parent' });
      setShowAddContact(false);
      showToast(`Added ${created.contact_name} as trusted contact.`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingContact(false);
    }
  };

  const handleDeleteContact = async (contactId) => {
    try {
      await safetyAPI.deleteContact(contactId);
      setSafetyState((prev) => ({
        ...prev,
        alert_contacts: prev.alert_contacts.filter((c) => c.contact_id !== contactId),
      }));
      showToast('Trusted contact removed.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // ===================== AUTH SCREEN =====================
  if (!user) {
    return (
      <div className="relative min-h-screen bg-slate-950 text-white flex items-center justify-center p-4 overflow-hidden">
        {/* Ambient animated background orbs */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-amber-500/15 blur-3xl animate-float-slow" />
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl animate-float-slow"
          style={{ animationDelay: '3s' }}
        />

        <div className="relative z-10 w-full max-w-md bg-slate-900/80 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-7 shadow-2xl animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 font-black text-xl shadow-lg shadow-amber-500/20">
              SR
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                SquadRide
              </h1>
              <p className="text-xs text-slate-400">
                Auto-Pool Squads & Safe-Walk Relay
              </p>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950/80 border border-slate-800 rounded-xl mt-6">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                authMode === 'login'
                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Student Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError('');
              }}
              className={`py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                authMode === 'register'
                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Verify & Register
            </button>
          </div>

          <form onSubmit={handleAuth} className="mt-5 space-y-3">
            {authMode === 'register' && (
              <div className="space-y-3 animate-fade-up">
                <input
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
                  placeholder="Full Name"
                  value={authForm.full_name}
                  onChange={(e) => setAuthForm({ ...authForm, full_name: e.target.value })}
                  required
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
                    placeholder="Phone"
                    value={authForm.phone}
                    onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                  />
                  <input
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
                    placeholder="College Name"
                    value={authForm.college_name}
                    onChange={(e) => setAuthForm({ ...authForm, college_name: e.target.value })}
                  />
                </div>
                <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/20 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Emergency Safe-Walk Contact
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      className="w-full px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-700 focus:border-emerald-400 focus:outline-none text-xs transition"
                      placeholder="Contact Name"
                      value={authForm.contact_name}
                      onChange={(e) => setAuthForm({ ...authForm, contact_name: e.target.value })}
                    />
                    <input
                      className="w-full px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-700 focus:border-emerald-400 focus:outline-none text-xs transition"
                      placeholder="Contact Phone"
                      value={authForm.contact_phone}
                      onChange={(e) => setAuthForm({ ...authForm, contact_phone: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}

            <input
              type="email"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
              placeholder="College Email (.edu / .ac.in)"
              value={authForm.email}
              onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
              required
            />
            <input
              type="password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
              placeholder="Password"
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
              required
            />

            {authError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-950/70 border border-red-500/40 text-red-300 text-xs animate-fade-up">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-[0.99] transition-all duration-150 shadow-lg shadow-amber-500/20 disabled:opacity-50"
            >
              {authLoading
                ? 'Connecting...'
                : authMode === 'login'
                ? 'Enter SquadRide →'
                : 'Verify Student Account →'}
            </button>

            {authMode === 'login' && (
              <button
                type="button"
                onClick={() =>
                  setAuthForm((prev) => ({
                    ...prev,
                    email: 'aarav@college.edu.in',
                    password: 'hashed_pw_1',
                  }))
                }
                className="w-full py-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs transition"
              >
                Use Demo Student (aarav@college.edu.in)
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  // ===================== MAIN DASHBOARD =====================
  const currentMember = roomData?.members.find((m) => m.user_id === user.user_id);
  const isMemberOfActiveSquad = Boolean(currentMember);

  // Circular countdown ring math
  const ringRadius = 58;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const progressRatio =
    safetyState.checkin?.status === 'ACTIVE' && secondsLeft !== null && totalDurationSec > 0
      ? Math.min(1, Math.max(0, secondsLeft / totalDurationSec))
      : 0;
  const strokeDashoffset = ringCircumference * (1 - progressRatio);

  return (
    <div className="relative min-h-screen bg-slate-950 text-white overflow-x-hidden">
      {/* Subtle ambient background glow */}
      <div className="pointer-events-none fixed -top-32 left-1/4 w-[28rem] h-[28rem] rounded-full bg-amber-500/10 blur-3xl animate-float-slow" />
      <div
        className="pointer-events-none fixed bottom-0 right-1/4 w-[28rem] h-[28rem] rounded-full bg-emerald-500/10 blur-3xl animate-float-slow"
        style={{ animationDelay: '4s' }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-2xl text-sm font-medium flex items-center gap-2.5 animate-fade-up ${
            toast.type === 'error'
              ? 'bg-red-950/90 border-red-500/50 text-red-200'
              : 'bg-slate-900/95 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              toast.type === 'error' ? 'bg-red-400' : 'bg-emerald-400'
            }`}
          />
          {toast.message}
        </div>
      )}

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-5 py-3.5 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 font-black text-base shadow-lg shadow-amber-500/20">
              SR
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-amber-400 leading-tight">
                SquadRide
              </h1>
              <p className="text-xs text-slate-400">
                {user.college_name || 'Campus Commute Network'}
              </p>
            </div>
          </div>

          {/* Live status pills + profile */}
          <div className="flex items-center gap-3">
            <div
              className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                safetyState.checkin?.status === 'OVERDUE'
                  ? 'bg-red-500/15 border-red-500/40 text-red-300 animate-pulse'
                  : safetyState.checkin?.status === 'ACTIVE'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  safetyState.checkin?.status === 'OVERDUE'
                    ? 'bg-red-400'
                    : safetyState.checkin?.status === 'ACTIVE'
                    ? 'bg-emerald-400 animate-ping'
                    : 'bg-slate-600'
                }`}
              />
              {safetyState.checkin?.status === 'OVERDUE'
                ? 'Safe-Walk Overdue'
                : safetyState.checkin?.status === 'ACTIVE'
                ? `Safe-Walk ${formatClock(secondsLeft)}`
                : 'Safe-Walk Standby'}
            </div>

            <div className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full bg-slate-900 border border-slate-800">
              <div className="w-7 h-7 rounded-full bg-amber-400/20 text-amber-300 font-bold text-xs flex items-center justify-center">
                {getInitials(user.full_name)}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-white">{user.full_name}</p>
                <p className="text-[10px] text-emerald-400">
                  {user.is_verified ? 'Verified Student' : 'Student Account'}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 hover:text-white transition"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-6xl mx-auto px-5 py-6 space-y-6">
        {/* Quick Metrics Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-fade-up">
          <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-3.5">
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Open Squads</p>
            <p className="text-2xl font-bold text-amber-400 mt-0.5">{openSquads.length}</p>
          </div>
          <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-3.5">
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Active Room</p>
            <p className="text-2xl font-bold text-white mt-0.5">
              {activeSquadId ? `#${activeSquadId}` : 'None'}
            </p>
          </div>
          <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-3.5">
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Trusted Contacts</p>
            <p className="text-2xl font-bold text-emerald-400 mt-0.5">
              {safetyState.alert_contacts.length}
            </p>
          </div>
          <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-3.5">
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Safe Arrivals</p>
            <p className="text-2xl font-bold text-sky-400 mt-0.5">{safetyState.history.length}</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (7 cols): Instant Auto-Pool Squads */}
          <section className="lg:col-span-7 bg-slate-900/75 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-6 space-y-6 shadow-xl animate-fade-up">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-amber-300 flex items-center gap-2">
                  <span>🚕</span> Instant Auto-Pool Squads
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Auto-clusters students heading to the same sector within a ±10 min window.
                </p>
              </div>
            </div>

            {/* Match / Create Form */}
            <form onSubmit={handleMatchSquad} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Pickup Hub</label>
                  <input
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
                    placeholder="e.g., Main Bus Stand"
                    value={matchForm.origin}
                    onChange={(e) => setMatchForm({ ...matchForm, origin: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Destination Sector
                  </label>
                  <input
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-sm transition"
                    placeholder="e.g., Sector 1"
                    value={matchForm.destination_sector}
                    onChange={(e) =>
                      setMatchForm({ ...matchForm, destination_sector: e.target.value })
                    }
                    required
                  />
                </div>
              </div>

              {/* Quick Sector Chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SECTORS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setMatchForm({ ...matchForm, destination_sector: sec })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                      matchForm.destination_sector === sec
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/50'
                        : 'bg-slate-800/70 text-slate-400 border border-slate-700/50 hover:text-white'
                    }`}
                  >
                    {sec}
                  </button>
                ))}
              </div>

              <div className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] text-slate-400 mb-1">Departure Time</label>
                  <input
                    type="datetime-local"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-xs transition"
                    value={matchForm.departure_time}
                    onChange={(e) => setMatchForm({ ...matchForm, departure_time: e.target.value })}
                    required
                  />
                </div>
                <div className="sm:col-span-7">
                  <button
                    type="submit"
                    disabled={matchLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-[0.99] transition shadow-lg shadow-amber-500/20 disabled:opacity-50"
                  >
                    {matchLoading ? 'Finding Squad...' : 'Find / Create Squad (±10 Min)'}
                  </button>
                </div>
              </div>
            </form>

            {/* Active Squad Room */}
            {roomData && (
              <div className="bg-slate-950/90 border border-amber-400/40 rounded-2xl p-4 space-y-4 shadow-inner animate-fade-up">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 text-[11px] font-bold">
                        SQUAD #{roomData.squad?.squad_id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          roomData.squad?.status === 'COMPLETED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : roomData.squad?.status === 'FULL'
                            ? 'bg-orange-500/20 text-orange-300'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {roomData.squad?.status}
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-white mt-1.5">
                      {roomData.squad?.origin} <span className="text-amber-400">→</span>{' '}
                      {roomData.squad?.destination_sector}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Departs at {formatShortTime(roomData.squad?.departure_time)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isMemberOfActiveSquad ? (
                      <button
                        type="button"
                        onClick={handleConfirmArrival}
                        disabled={currentMember?.arrived_safely}
                        className="text-xs px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition disabled:opacity-50"
                      >
                        {currentMember?.arrived_safely ? '✓ Arrived' : 'Mark Arrived'}
                      </button>
                    ) : (
                      roomData.squad?.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={handleJoinSelectedSquad}
                          disabled={matchLoading}
                          className="text-xs px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition disabled:opacity-50"
                        >
                          Join Squad
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSquadId(null);
                        setRoomData(null);
                      }}
                      className="text-xs px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
                      title="Close room preview"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Members Grid */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Squad Roster</span>
                    <span className="text-amber-300 font-semibold">
                      {roomData.members.length}/{roomData.squad?.max_capacity ?? 4} seats filled
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
                      style={{
                        width: `${Math.min(
                          100,
                          (roomData.members.length / (roomData.squad?.max_capacity || 4)) * 100
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-2 pt-1">
                    {roomData.members.map((m) => (
                      <div
                        key={m.user_id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/80 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-6 h-6 rounded-full bg-slate-800 text-amber-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {getInitials(m.full_name)}
                          </div>
                          <span className="truncate font-medium text-slate-200">
                            {m.full_name}
                            {m.user_id === user.user_id ? ' (You)' : ''}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                            m.arrived_safely
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {m.arrived_safely ? 'Reached' : 'En route'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Squad Chat */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Live Pickup Coordination
                  </p>
                  <div className="h-44 overflow-y-auto custom-scroll bg-slate-900/80 border border-slate-800/80 rounded-xl p-3 space-y-2">
                    {roomData.messages.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-slate-500 text-xs text-center">
                        Say hi and share your exact landmark at the pickup hub.
                      </div>
                    ) : (
                      roomData.messages.map((msg) => {
                        const isMine = msg.sender_id === user.user_id;
                        return (
                          <div
                            key={msg.message_id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${
                                isMine
                                  ? 'bg-amber-400 text-slate-950 font-medium rounded-br-sm'
                                  : 'bg-slate-800 text-slate-100 rounded-bl-sm'
                              }`}
                            >
                              {!isMine && (
                                <p className="text-[10px] font-bold text-amber-300 mb-0.5">
                                  {msg.sender_name}
                                </p>
                              )}
                              <p>{msg.message}</p>
                            </div>
                            <span className="text-[10px] text-slate-500 mt-0.5 px-1">
                              {formatShortTime(msg.sent_at)}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      className="flex-1 px-3.5 py-2 rounded-xl bg-slate-800/90 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-xs transition"
                      placeholder="Type a message to your squad..."
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !chatText.trim()}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition disabled:opacity-40"
                    >
                      Send
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Open Squads Nearby */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Open Squads Nearby
                </h3>
                <button
                  type="button"
                  onClick={() => loadOpenSquads()}
                  className="text-xs text-amber-400 hover:text-amber-300 font-medium transition"
                >
                  {squadsLoading ? 'Refreshing...' : '↻ Refresh'}
                </button>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scroll pr-1">
                {openSquads.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                    No open squads right now. Use the form above to start one!
                  </div>
                ) : (
                  openSquads.map((sq) => {
                    const seatCount = sq.member_count ?? sq.current_members ?? 0;
                    const maxCap = sq.max_capacity || 4;
                    const isSelected = activeSquadId === sq.squad_id;

                    return (
                      <div
                        key={sq.squad_id}
                        onClick={() => setActiveSquadId(sq.squad_id)}
                        className={`group p-3.5 rounded-2xl cursor-pointer transition-all duration-200 border ${
                          isSelected
                            ? 'bg-slate-800/90 border-amber-400/70 shadow-lg shadow-amber-500/10'
                            : 'bg-slate-800/45 border-slate-800 hover:border-slate-700 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex justify-between items-center gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-white truncate">
                              {sq.origin} <span className="text-amber-400">→</span>{' '}
                              {sq.destination_sector}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              Departs {formatShortTime(sq.departure_time)}
                              {sq.creator_name ? ` • Host: ${sq.creator_name}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="inline-block text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-950 text-amber-300 border border-slate-800">
                              {seatCount}/{maxCap} seats
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden mt-2.5">
                          <div
                            className="h-full bg-amber-400 transition-all duration-500"
                            style={{ width: `${Math.min(100, (seatCount / maxCap) * 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN (5 cols): Safe-Walk Relay & Trusted Contacts */}
          <div className="lg:col-span-5 space-y-6">
            <section
              className="bg-slate-900/75 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-6 space-y-5 shadow-xl animate-fade-up"
              style={{ animationDelay: '80ms' }}
            >
              <div>
                <h2 className="text-lg font-bold text-emerald-400 flex items-center gap-2">
                  <span>🛡️</span> Safe-Walk Relay
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Timed safety check-in for the final walk to your PG or hostel.
                </p>
              </div>

              {!safetyState.checkin ? (
                <form onSubmit={handleStartWalk} className="space-y-3.5 animate-fade-up">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Drop-off Point</label>
                    <input
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-emerald-400 focus:outline-none text-sm transition"
                      placeholder="e.g., Sector 1 Auto Stand"
                      value={walkForm.start_location}
                      onChange={(e) => setWalkForm({ ...walkForm, start_location: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      PG / Hostel Destination
                    </label>
                    <input
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 focus:border-emerald-400 focus:outline-none text-sm transition"
                      placeholder="e.g., Hostel Block B"
                      value={walkForm.destination}
                      onChange={(e) => setWalkForm({ ...walkForm, destination: e.target.value })}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1.5">
                      Expected Walk Duration
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {WALK_PRESETS.map((mins) => (
                        <button
                          type="button"
                          key={mins}
                          onClick={() => setWalkForm({ ...walkForm, duration_minutes: mins })}
                          className={`py-2 rounded-xl text-xs font-bold transition-all ${
                            walkForm.duration_minutes === mins
                              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25 scale-[1.02]'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {mins} min
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={walkLoading}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold text-sm hover:brightness-110 active:scale-[0.99] transition shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                  >
                    {walkLoading ? 'Starting Relay...' : 'Start Safe-Walk Timer'}
                  </button>
                </form>
              ) : (
                <div
                  className={`p-5 rounded-2xl border space-y-5 animate-fade-up ${
                    safetyState.checkin.status === 'OVERDUE'
                      ? 'bg-red-950/60 border-red-500/80 animate-sos-pulse'
                      : 'bg-slate-950/85 border-emerald-500/40'
                  }`}
                >
                  {/* Animated Circular Progress Ring */}
                  <div className="flex flex-col items-center">
                    <div className="relative w-36 h-36 flex items-center justify-center">
                      <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
                        <circle
                          cx="70"
                          cy="70"
                          r={ringRadius}
                          fill="none"
                          stroke="rgba(30,41,59,0.9)"
                          strokeWidth="8"
                        />
                        <circle
                          cx="70"
                          cy="70"
                          r={ringRadius}
                          fill="none"
                          stroke={
                            safetyState.checkin.status === 'OVERDUE' ? '#ef4444' : '#10b981'
                          }
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={
                            safetyState.checkin.status === 'OVERDUE' ? 0 : strokeDashoffset
                          }
                          className="transition-all duration-700 ease-linear"
                        />
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-widest ${
                            safetyState.checkin.status === 'OVERDUE'
                              ? 'text-red-300'
                              : 'text-emerald-400'
                          }`}
                        >
                          {safetyState.checkin.status}
                        </span>
                        <span
                          className={`text-3xl font-mono font-black tracking-tight mt-0.5 ${
                            safetyState.checkin.status === 'OVERDUE'
                              ? 'text-red-400'
                              : 'text-white'
                          }`}
                        >
                          {safetyState.checkin.status === 'OVERDUE'
                            ? '00:00'
                            : formatClock(secondsLeft)}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 text-center mt-2">
                      <span className="font-semibold text-white">
                        {safetyState.checkin.start_location}
                      </span>{' '}
                      <span className="text-emerald-400">→</span>{' '}
                      <span className="font-semibold text-white">
                        {safetyState.checkin.destination}
                      </span>
                    </p>
                  </div>

                  {safetyState.checkin.status === 'OVERDUE' && (
                    <div className="p-3.5 rounded-xl bg-red-900/50 border border-red-500/40 text-xs space-y-1.5">
                      <p className="font-bold text-red-200">
                        🚨 Check-in Overdue! Trusted contacts alerted:
                      </p>
                      {safetyState.alert_contacts.length === 0 ? (
                        <p className="text-red-300/80">No trusted contacts saved yet.</p>
                      ) : (
                        safetyState.alert_contacts.map((c) => (
                          <p key={c.contact_id} className="text-red-100">
                            • {c.contact_name}
                            {c.relationship ? ` (${c.relationship})` : ''} — {c.contact_phone}
                          </p>
                        ))
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleReachedSafely}
                    disabled={walkLoading}
                    className={`w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition active:scale-[0.98] disabled:opacity-50 ${
                      safetyState.checkin.status === 'ACTIVE' ? 'animate-radar-emerald' : ''
                    }`}
                  >
                    {walkLoading ? 'Updating...' : '✓ Reached Safely'}
                  </button>
                </div>
              )}
            </section>

            {/* Trusted Contacts & Recent Safe Walks */}
            <section
              className="bg-slate-900/75 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-5 space-y-4 shadow-xl animate-fade-up"
              style={{ animationDelay: '140ms' }}
            >
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-200">Trusted Emergency Contacts</h3>
                <button
                  type="button"
                  onClick={() => setShowAddContact((v) => !v)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 transition"
                >
                  {showAddContact ? 'Cancel' : '+ Add Contact'}
                </button>
              </div>

              {showAddContact && (
                <form
                  onSubmit={handleAddContact}
                  className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5 animate-fade-up"
                >
                  <input
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-xs"
                    placeholder="Contact Name (e.g., Father / Roommate)"
                    value={contactForm.contact_name}
                    onChange={(e) =>
                      setContactForm({ ...contactForm, contact_name: e.target.value })
                    }
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-xs"
                      placeholder="Phone Number"
                      value={contactForm.contact_phone}
                      onChange={(e) =>
                        setContactForm({ ...contactForm, contact_phone: e.target.value })
                      }
                      required
                    />
                    <input
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-xs"
                      placeholder="Relationship"
                      value={contactForm.relationship}
                      onChange={(e) =>
                        setContactForm({ ...contactForm, relationship: e.target.value })
                      }
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingContact}
                    className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
                  >
                    {savingContact ? 'Saving...' : 'Save Contact'}
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {safetyState.alert_contacts.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No emergency contacts added yet. Add one so they get alerted if a Safe-Walk goes
                    overdue.
                  </p>
                ) : (
                  safetyState.alert_contacts.map((c) => (
                    <div
                      key={c.contact_id}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-800/60 border border-slate-800 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {c.contact_name}{' '}
                          {c.relationship && (
                            <span className="text-slate-400 font-normal">({c.relationship})</span>
                          )}
                        </p>
                        <p className="text-slate-400 mt-0.5">{c.contact_phone}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteContact(c.contact_id)}
                        className="text-slate-500 hover:text-red-400 px-2 py-1 rounded-lg transition"
                        title="Remove contact"
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>

              {safetyState.history.length > 0 && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Recent Safe Arrivals
                  </p>
                  {safetyState.history.slice(0, 3).map((item) => (
                    <div
                      key={item.checkin_id}
                      className="flex justify-between items-center text-xs text-slate-400"
                    >
                      <span className="truncate pr-2">
                        ✓ {item.start_location} → {item.destination}
                      </span>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {formatShortTime(item.completed_at || item.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}