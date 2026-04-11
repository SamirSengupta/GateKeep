import { Shield, Upload, LayoutDashboard, Search as SearchIcon, User, LogIn } from 'lucide-react'

export default function Sidebar({ activeView, onNavigate, user, onProfileClick }) {
  const navItems = [
    { id: 'upload', label: 'Upload', icon: Upload },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'analysis', label: 'Analysis', icon: SearchIcon },
  ]

  return (
    <aside className="sidebar">
      <a className="sidebar-brand" onClick={() => onNavigate('upload')}>
        <div className="sidebar-logo">
          <Shield size={18} />
        </div>
        <span className="sidebar-name">GateKeep</span>
      </a>

      <div className="sidebar-welcome">
        <h3>{user ? `Welcome, ${user.name?.split(' ')[0]}` : 'Welcome back'}</h3>
        <p>Your financial intelligence hub</p>
      </div>

      <div className="sidebar-section-label">Main Menu</div>
      <nav className="sidebar-nav">
        {navItems.map(item => (
          <button
            key={item.id}
            className={`sidebar-link ${activeView === item.id ? 'active' : ''}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="link-icon">
              <item.icon size={18} />
            </span>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button className="sidebar-profile-btn" onClick={onProfileClick}>
          <div className="sidebar-profile-avatar">
            {user?.picture ? (
              <img src={user.picture} alt={user.name} />
            ) : user ? (
              user.name?.charAt(0)?.toUpperCase() || 'U'
            ) : (
              <LogIn size={16} />
            )}
          </div>
          <div className="sidebar-profile-info">
            <div className="sidebar-profile-name">
              {user ? user.name : 'Sign In'}
            </div>
            <div className="sidebar-profile-email">
              {user ? user.email : 'Google Account'}
            </div>
          </div>
        </button>

        <div className="sidebar-chip">
          <span className="sidebar-dot"></span>
          Cerebras AI Connected
        </div>
        <div className="sidebar-chip">
          <Shield size={12} />
          Qwen 3 235B
        </div>
      </div>
    </aside>
  )
}
