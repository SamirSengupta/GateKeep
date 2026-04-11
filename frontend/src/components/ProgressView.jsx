import { useEffect, useRef } from 'react'
import { Brain, FileText, Check, AlertCircle } from 'lucide-react'

const STEPS = [
  { n: 1, title: 'Data Validation', desc: 'Verifying transactions with Llama 3.1 8B' },
  { n: 2, title: 'Spending Patterns', desc: 'Deep analysis with Qwen 3 235B' },
  { n: 3, title: 'Subscription Detection', desc: 'Identifying recurring charges' },
  { n: 4, title: 'Savings Recommendations', desc: 'Generating personalized strategies' },
  { n: 5, title: 'Financial Health Score', desc: 'Comprehensive health assessment' },
]

export default function ProgressView({ api, sessionId, parsedData, onComplete }) {
  const sseRef = useRef(null)
  const stepsRef = useRef({})

  useEffect(() => {
    if (!sessionId) return

    const src = new EventSource(`${api}/api/analyze/${sessionId}`)
    sseRef.current = src

    src.onmessage = (evt) => {
      const d = JSON.parse(evt.data)

      if (d.step >= 1 && d.step <= 5) {
        const el = document.getElementById(`step-${d.step}`)
        if (!el) return
        const num = el.querySelector('.step-num')
        const tag = el.querySelector('.step-tag')

        if (d.status === 'running') {
          el.className = 'step-card running'
          num.innerHTML = '<div class="spinner"></div>'
          tag.textContent = 'Running'
        } else if (d.status === 'complete') {
          el.className = 'step-card done'
          num.textContent = '✓'
          tag.textContent = 'Done'
        } else if (d.status === 'error') {
          el.className = 'step-card error'
          num.textContent = '!'
          tag.textContent = 'Error'
        }
      }

      if (d.status === 'done' && d.results) {
        src.close()
        // Fetch full results
        fetchFull()
      }
    }

    src.onerror = () => {
      src.close()
      setTimeout(fetchFull, 2000)
    }

    async function fetchFull() {
      try {
        const res = await fetch(`${api}/api/results/${sessionId}`)
        const data = await res.json()
        const pData = data.parsed_data ? { ...parsedData, ...data.parsed_data } : parsedData
        onComplete(data.analysis, pData, sessionId)
      } catch (e) {
        console.error(e)
      }
    }

    return () => {
      if (sseRef.current) sseRef.current.close()
    }
  }, [sessionId])

  const files = parsedData?.files || [{ filename: 'demo.pdf' }]

  return (
    <div className="view-enter">
      <div className="progress-wrap">
        <div className="progress-hero">
          <div className="p-brain">
            <Brain size={32} />
          </div>
          <h2>Analyzing your finances</h2>
          <p>5-pass deep analysis powered by Qwen 3 235B</p>
        </div>

        <div className="file-chips">
          {files.map((f, i) => (
            <div className="file-chip" key={i}>
              <FileText size={14} />
              {f.filename}
            </div>
          ))}
        </div>

        <div className="steps-list">
          {STEPS.map(step => (
            <div className="step-card" id={`step-${step.n}`} key={step.n}>
              <div className="step-num">{step.n}</div>
              <div className="step-body">
                <div className="step-title">{step.title}</div>
                <div className="step-desc">{step.desc}</div>
              </div>
              <span className="step-tag">Waiting</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
