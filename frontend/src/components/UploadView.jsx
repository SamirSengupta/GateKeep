import { useState, useRef, useCallback } from 'react'
import {
  BarChart3, RefreshCw, Lightbulb, HeartPulse,
  FileUp, X, Plus, Zap, FileText, Clock
} from 'lucide-react'

function fmtBytes(b) {
  if (b < 1024) return b + ' B'
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB'
  return (b / 1048576).toFixed(1) + ' MB'
}

export default function UploadView({ api, onProgress, pastAnalyses, onLoadPast, user, onLoginPrompt }) {
  const [selectedFiles, setSelectedFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef(null)

  const addFiles = useCallback((fileList) => {
    const newFiles = []
    for (const f of fileList) {
      if (f.type === 'application/pdf' && !selectedFiles.some(s => s.name === f.name)) {
        newFiles.push(f)
      }
    }
    if (newFiles.length) setSelectedFiles(prev => [...prev, ...newFiles])
  }, [selectedFiles])

  const removeFile = (idx) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== idx))
  }

  const handleAnalyze = async () => {
    if (!selectedFiles.length) return
    setUploading(true)

    const fd = new FormData()
    selectedFiles.forEach(f => fd.append('files', f))

    try {
      const res = await fetch(`${api}/api/upload`, { method: 'POST', body: fd })
      if (!res.ok) throw new Error((await res.json()).detail || 'Upload failed')
      const data = await res.json()
      onProgress(data.session_id, data)
    } catch (err) {
      alert('Upload failed: ' + err.message)
      setUploading(false)
    }
  }

  const handleDemo = async () => {
    setDemoLoading(true)
    try {
      const res = await fetch(`${api}/api/demo`, { method: 'POST' })
      const data = await res.json()
      onProgress(data.session_id, data)
    } catch (err) {
      alert('Demo failed: ' + err.message)
      setDemoLoading(false)
    }
  }

  return (
    <div className="view-enter">
      <div className="upload-welcome">
        <h1>Analyze your finances</h1>
        <p>Upload your Bank of America statements and let our 5-agent AI pipeline reveal hidden insights in seconds.</p>
      </div>

      <div className="feat-row">
        <div className="feat-card">
          <div className="feat-icon blue"><BarChart3 size={20} /></div>
          <div>
            <h4>Spending Analysis</h4>
            <p>Deep behavioral pattern recognition</p>
          </div>
        </div>
        <div className="feat-card">
          <div className="feat-icon purple"><RefreshCw size={20} /></div>
          <div>
            <h4>Subscription Finder</h4>
            <p>Detect every recurring charge</p>
          </div>
        </div>
        <div className="feat-card">
          <div className="feat-icon green"><Lightbulb size={20} /></div>
          <div>
            <h4>Savings Engine</h4>
            <p>Personalized money-saving strategies</p>
          </div>
        </div>
        <div className="feat-card">
          <div className="feat-icon yellow"><HeartPulse size={20} /></div>
          <div>
            <h4>Health Score</h4>
            <p>Multi-dimension financial health</p>
          </div>
        </div>
      </div>

      <div
        className={`drop-zone ${dragActive ? 'drag-active' : ''}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => { e.preventDefault(); setDragActive(false); addFiles(e.dataTransfer.files) }}
      >
        <div className="drop-icon"><FileUp size={28} /></div>
        <div className="drop-title">Drop your BofA statements here</div>
        <div className="drop-sub">or click to browse files</div>
        <div className="drop-badges">
          <span className="drop-badge">PDF only</span>
          <span className="drop-badge">Multiple files</span>
          <span className="drop-badge">Checking + Savings</span>
        </div>
        <input
          type="file"
          accept=".pdf"
          multiple
          className="drop-input"
          ref={fileInputRef}
          onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
        />
      </div>

      {selectedFiles.length > 0 && (
        <div className="file-area">
          <div className="file-list">
            {selectedFiles.map((f, i) => (
              <div className="file-row" key={f.name + i}>
                <span className="file-row-icon"><FileText size={18} /></span>
                <div className="file-row-info">
                  <div className="file-row-name">{f.name}</div>
                  <div className="file-row-size">{fmtBytes(f.size)}</div>
                </div>
                <span className="file-row-tag">Ready</span>
                <button className="file-row-rm" onClick={() => removeFile(i)} title="Remove">
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="btn-row">
            <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
              <Plus size={16} /> Add more
            </button>
            <button
              className="btn btn-primary"
              onClick={handleAnalyze}
              disabled={uploading}
            >
              {uploading ? (
                <><div className="spinner"></div> Uploading...</>
              ) : (
                <><Zap size={16} /> Analyze Statements</>
              )}
            </button>
          </div>
        </div>
      )}

      <div className="upload-divider"><span>or try it out</span></div>

      <div style={{ textAlign: 'center' }}>
        <button className="btn btn-ghost" onClick={handleDemo} disabled={demoLoading}>
          {demoLoading ? (
            <><div className="spinner"></div> Loading...</>
          ) : (
            <><Zap size={16} /> Run demo with sample data</>
          )}
        </button>
      </div>

      {/* Past Analyses */}
      {pastAnalyses && pastAnalyses.length > 0 && (
        <div className="past-analyses">
          <h3><Clock size={18} /> Recent Analyses</h3>
          <div className="past-list">
            {pastAnalyses.map(a => (
              <div className="past-card" key={a.id} onClick={() => onLoadPast(a)}>
                <div className="past-card-title">{a.title}</div>
                <div className="past-card-date">
                  {new Date(a.created_at).toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric', year: 'numeric'
                  })}
                </div>
                <div className="past-card-summary">{a.summary}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!user && pastAnalyses.length === 0 && (
        <div style={{
          textAlign: 'center', marginTop: 40, padding: '24px',
          borderRadius: 'var(--radius)', background: 'var(--bg-card)',
          border: '1px solid var(--border)'
        }}>
          <p style={{ color: 'var(--text-3)', fontSize: '0.82rem', marginBottom: 12 }}>
            Sign in to save your analyses and never re-upload
          </p>
          <button className="btn btn-ghost" onClick={onLoginPrompt}>
            Sign in with Google
          </button>
        </div>
      )}
    </div>
  )
}
