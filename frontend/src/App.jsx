import { useState, useCallback } from 'react'
import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import UploadView from './components/UploadView'
import ProgressView from './components/ProgressView'
import DashboardView from './components/DashboardView'
import LoginModal from './components/LoginModal'
import ProfileModal from './components/ProfileModal'

const API = ''

function App() {
  // Auth state
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('gk_user')
    return saved ? JSON.parse(saved) : null
  })
  const [showLogin, setShowLogin] = useState(false)
  const [showProfile, setShowProfile] = useState(false)

  // Navigation
  const [activeView, setActiveView] = useState('upload')

  // Data state
  const [sessionId, setSessionId] = useState(null)
  const [parsedData, setParsedData] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [pastAnalyses, setPastAnalyses] = useState([])

  const login = useCallback(async (userData) => {
    try {
      const res = await fetch(`${API}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      })
      const data = await res.json()
      const profile = { ...userData, analysis_count: data.analysis_count }
      setUser(profile)
      localStorage.setItem('gk_user', JSON.stringify(profile))
      setShowLogin(false)

      // Load past analyses
      if (userData.email) {
        const res2 = await fetch(`${API}/api/user/${encodeURIComponent(userData.email)}/analyses`)
        const data2 = await res2.json()
        setPastAnalyses(data2.analyses || [])
      }
    } catch (err) {
      console.error('Auth error:', err)
      // Still set user locally for mock flow
      setUser(userData)
      localStorage.setItem('gk_user', JSON.stringify(userData))
      setShowLogin(false)
    }
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    localStorage.removeItem('gk_user')
    setPastAnalyses([])
    setActiveView('upload')
    setSessionId(null)
    setParsedData(null)
    setAnalysis(null)
    setShowProfile(false)
  }, [])

  const loadPastAnalysis = useCallback(async (analysisItem) => {
    if (!user?.email) return
    try {
      const res = await fetch(`${API}/api/user/${encodeURIComponent(user.email)}/analysis/${analysisItem.id}`)
      const data = await res.json()
      setParsedData(data.parsed_data)
      setAnalysis(data.analysis_results)
      setActiveView('dashboard')
    } catch (err) {
      console.error('Failed to load analysis:', err)
    }
  }, [user])

  const saveAnalysis = useCallback(async (sid) => {
    if (!user?.email || !sid) return
    try {
      const fd = new FormData()
      fd.append('session_id', sid)
      fd.append('user_email', user.email)
      await fetch(`${API}/api/save-analysis`, { method: 'POST', body: fd })
      // Refresh past analyses
      const res = await fetch(`${API}/api/user/${encodeURIComponent(user.email)}/analyses`)
      const data = await res.json()
      setPastAnalyses(data.analyses || [])
      setUser(prev => ({ ...prev, analysis_count: data.analyses?.length || 0 }))
    } catch (err) {
      console.error('Save failed:', err)
    }
  }, [user])

  const handleAnalysisComplete = useCallback((results, pData, sid) => {
    setAnalysis(results)
    if (pData) setParsedData(prev => ({ ...prev, ...pData }))
    setActiveView('dashboard')
    if (user?.email && sid) {
      saveAnalysis(sid)
    }
  }, [user, saveAnalysis])

  const restart = useCallback(() => {
    setSessionId(null)
    setParsedData(null)
    setAnalysis(null)
    setActiveView('upload')
  }, [])

  const navigateTo = useCallback((view) => {
    if (view === 'dashboard' && !analysis) return
    if (view === 'analysis' && !analysis) return
    setActiveView(view)
  }, [analysis])

  return (
    <div className="shell">
      <Sidebar
        activeView={activeView}
        onNavigate={navigateTo}
        user={user}
        onProfileClick={() => user ? setShowProfile(true) : setShowLogin(true)}
      />

      <div className="main-content">
        <Topbar user={user} activeView={activeView} />

        <div className="page">
          {activeView === 'upload' && (
            <UploadView
              api={API}
              onProgress={(sid, pData) => {
                setSessionId(sid)
                setParsedData(pData)
                setActiveView('progress')
              }}
              pastAnalyses={pastAnalyses}
              onLoadPast={loadPastAnalysis}
              user={user}
              onLoginPrompt={() => setShowLogin(true)}
            />
          )}

          {activeView === 'progress' && (
            <ProgressView
              api={API}
              sessionId={sessionId}
              parsedData={parsedData}
              onComplete={handleAnalysisComplete}
            />
          )}

          {(activeView === 'dashboard' || activeView === 'analysis') && (
            <DashboardView
              parsedData={parsedData}
              analysis={analysis}
              onRestart={restart}
            />
          )}
        </div>
      </div>

      {showLogin && (
        <LoginModal
          onLogin={login}
          onSkip={() => setShowLogin(false)}
        />
      )}

      {showProfile && user && (
        <ProfileModal
          user={user}
          pastAnalyses={pastAnalyses}
          onClose={() => setShowProfile(false)}
          onLogout={logout}
        />
      )}
    </div>
  )
}

export default App
