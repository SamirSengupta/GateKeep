import { LogOut, X, BarChart3, Clock } from 'lucide-react'

export default function ProfileModal({ user, pastAnalyses, onClose, onLogout }) {
  return (
    <div className="profile-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="profile-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
          <div></div>
          <button
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--text-4)', padding: 4
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="profile-header">
          <div className="profile-avatar">
            {user.picture ? (
              <img src={user.picture} alt={user.name} />
            ) : (
              user.name?.charAt(0)?.toUpperCase() || 'U'
            )}
          </div>
          <div className="profile-details">
            <h3>{user.name}</h3>
            <p>{user.email}</p>
          </div>
        </div>

        <div className="profile-stat-row">
          <div className="profile-stat">
            <div className="profile-stat-value">
              <BarChart3 size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6, color: 'var(--accent-bright)' }} />
              {user.analysis_count || pastAnalyses.length || 0}
            </div>
            <div className="profile-stat-label">Analyses Saved</div>
          </div>
          <div className="profile-stat">
            <div className="profile-stat-value">
              <Clock size={20} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6, color: 'var(--green)' }} />
              Pro
            </div>
            <div className="profile-stat-label">Account Tier</div>
          </div>
        </div>

        <div className="profile-actions">
          <button className="btn btn-danger" onClick={onLogout}>
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  )
}
