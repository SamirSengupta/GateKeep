import { Search } from 'lucide-react'

const viewLabels = {
  upload: 'Upload',
  progress: 'Analyzing',
  dashboard: 'Dashboard',
  analysis: 'Analysis',
}

export default function Topbar({ user, activeView }) {
  return (
    <div className="topbar">
      <div className="topbar-left">
        <div className="topbar-breadcrumb">
          GateKeep <span>/</span> {viewLabels[activeView] || 'Dashboard'}
        </div>
      </div>

      <div className="topbar-search">
        <Search size={16} />
        <input type="text" placeholder="Ask: spending trends, subscriptions..." />
      </div>

      <div className="topbar-right">
        <div className="topbar-user-info">
          <div className="topbar-user-name">{user?.name || 'Guest'}</div>
          <div className="topbar-user-email">{user ? 'GateKeep Pro' : 'Free Tier'}</div>
        </div>
        <div className="topbar-avatar">
          {user?.picture ? (
            <img src={user.picture} alt={user.name} />
          ) : (
            user?.name?.charAt(0)?.toUpperCase() || 'G'
          )}
        </div>
      </div>
    </div>
  )
}
