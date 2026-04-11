import { useMemo, useEffect, useRef } from 'react'
import { Chart, registerables } from 'chart.js'
import {
  TrendingUp, Store, Calendar, AlertTriangle,
  ArrowUp, ArrowDown
} from 'lucide-react'

Chart.register(...registerables)

function fmt(n) {
  if (typeof n !== 'number') n = parseFloat(n) || 0
  return Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/* ── Cash Flow Timeline ──────────────────────────────────────────────────── */
function CashFlowChart({ transactions }) {
  const canvasRef = useRef(null)
  const chartRef = useRef(null)

  useEffect(() => {
    if (!transactions?.length) return
    if (chartRef.current) chartRef.current.destroy()

    // Group by date
    const dailyIn = {}
    const dailyOut = {}
    const dates = new Set()

    transactions.forEach(tx => {
      dates.add(tx.date)
      if (tx.type === 'credit') {
        dailyIn[tx.date] = (dailyIn[tx.date] || 0) + tx.abs_amount
      } else {
        dailyOut[tx.date] = (dailyOut[tx.date] || 0) + tx.abs_amount
      }
    })

    const sortedDates = Array.from(dates).sort()
    const inData = sortedDates.map(d => dailyIn[d] || 0)
    const outData = sortedDates.map(d => -(dailyOut[d] || 0))

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels: sortedDates,
        datasets: [
          {
            label: 'Income',
            data: inData,
            backgroundColor: 'rgba(52, 211, 153, 0.7)',
            borderColor: '#34d399',
            borderWidth: 1,
            borderRadius: 4,
          },
          {
            label: 'Spending',
            data: outData,
            backgroundColor: 'rgba(248, 113, 113, 0.7)',
            borderColor: '#f87171',
            borderWidth: 1,
            borderRadius: 4,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            labels: { color: '#a1a1aa', font: { family: 'Inter', size: 11 }, usePointStyle: true, pointStyleWidth: 8, padding: 16 }
          },
          tooltip: {
            backgroundColor: '#16161c', titleColor: '#fafafa', bodyColor: '#a1a1aa',
            borderColor: 'rgba(99,102,241,0.15)', borderWidth: 1, cornerRadius: 10,
            callbacks: { label: c => ` ${c.dataset.label}: $${fmt(Math.abs(c.parsed.y))}` }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#52525b', font: { family: 'Inter', size: 9 }, maxRotation: 45 }
          },
          y: {
            grid: { color: 'rgba(99,102,241,0.04)' },
            ticks: { color: '#52525b', font: { family: 'Inter', size: 10 }, callback: v => '$' + fmt(Math.abs(v)) }
          }
        }
      }
    })

    return () => { if (chartRef.current) chartRef.current.destroy() }
  }, [transactions])

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title"><TrendingUp size={16} /> Cash Flow Timeline</span>
      </div>
      <div className="card-body">
        <div className="chart-wrap" style={{ height: 240 }}>
          <canvas ref={canvasRef}></canvas>
        </div>
      </div>
    </div>
  )
}

/* ── Top Merchants ───────────────────────────────────────────────────────── */
function TopMerchants({ transactions }) {
  const merchants = useMemo(() => {
    if (!transactions?.length) return []
    const map = {}
    transactions.forEach(tx => {
      if (tx.type !== 'debit') return
      const name = tx.description?.split(/\s+/).slice(0, 3).join(' ').toUpperCase() || 'Unknown'
      if (!map[name]) map[name] = { name, total: 0, count: 0, category: tx.category }
      map[name].total += tx.abs_amount
      map[name].count++
    })
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 8)
  }, [transactions])

  const maxTotal = merchants[0]?.total || 1

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title"><Store size={16} /> Top Merchants</span>
        <span style={{ fontSize: '0.7rem', color: 'var(--text-4)' }}>{merchants.length} merchants</span>
      </div>
      <div className="card-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {merchants.map((m, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '10px 14px', borderRadius: 'var(--radius-xs)',
              background: 'var(--bg-card-inner)', border: '1px solid var(--border)',
              transition: 'all 200ms ease',
            }}>
              <div style={{
                width: 28, height: 28, borderRadius: 8,
                background: `hsl(${(i * 40) + 240}, 70%, 60%, 0.15)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.72rem', fontWeight: 800, color: `hsl(${(i * 40) + 240}, 70%, 70%)`,
                flexShrink: 0,
              }}>
                {i + 1}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-0)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {m.name}
                </div>
                <div style={{
                  height: 3, borderRadius: 2, marginTop: 4,
                  background: 'var(--bg-base)', overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%', borderRadius: 2,
                    width: `${(m.total / maxTotal) * 100}%`,
                    background: `hsl(${(i * 40) + 240}, 70%, 60%)`,
                    transition: 'width 0.8s ease',
                  }}></div>
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontFamily: 'var(--mono)', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-0)' }}>
                  ${fmt(m.total)}
                </div>
                <div style={{ fontSize: '0.62rem', color: 'var(--text-4)' }}>{m.count} txns</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Day-of-Week Heatmap ─────────────────────────────────────────────────── */
function DayOfWeekChart({ transactions }) {
  const dayData = useMemo(() => {
    if (!transactions?.length) return []
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const totals = new Array(7).fill(0)
    const counts = new Array(7).fill(0)

    transactions.forEach(tx => {
      if (tx.type !== 'debit') return
      // Parse date (MM/DD/YY format)
      const parts = tx.date?.split('/')
      if (!parts || parts.length < 3) return
      const month = parseInt(parts[0]) - 1
      let year = parseInt(parts[2])
      if (year < 100) year += 2000
      const date = new Date(year, month, parseInt(parts[1]))
      const day = date.getDay()
      totals[day] += tx.abs_amount
      counts[day]++
    })

    return days.map((name, i) => ({
      name,
      total: totals[i],
      avg: counts[i] ? totals[i] / counts[i] : 0,
      count: counts[i],
    }))
  }, [transactions])

  const maxTotal = Math.max(...dayData.map(d => d.total), 1)

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title"><Calendar size={16} /> Spending by Day of Week</span>
      </div>
      <div className="card-body">
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: 160, padding: '8px 0' }}>
          {dayData.map((d, i) => {
            const pct = (d.total / maxTotal) * 100
            const isWeekend = i === 0 || i === 6
            const hue = isWeekend ? 350 : 250
            return (
              <div key={d.name} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{ fontSize: '0.65rem', fontFamily: 'var(--mono)', fontWeight: 600, color: 'var(--text-2)' }}>
                  ${fmt(d.total)}
                </div>
                <div style={{
                  width: '100%', borderRadius: 6,
                  height: `${Math.max(pct, 4)}%`,
                  background: `linear-gradient(to top, hsl(${hue}, 70%, 55%), hsl(${hue}, 70%, 70%))`,
                  transition: 'height 0.8s cubic-bezier(0.4, 0, 0.2, 1)',
                  minHeight: 6,
                  opacity: 0.85,
                }}></div>
                <div style={{ fontSize: '0.72rem', fontWeight: 600, color: isWeekend ? 'var(--red)' : 'var(--text-3)' }}>
                  {d.name}
                </div>
              </div>
            )
          })}
        </div>
        <div style={{
          display: 'flex', justifyContent: 'center', gap: 20,
          marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)',
          fontSize: '0.7rem', color: 'var(--text-4)',
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'hsl(250, 70%, 60%)' }}></span>
            Weekday
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'hsl(350, 70%, 60%)' }}></span>
            Weekend
          </span>
        </div>
      </div>
    </div>
  )
}

/* ── Spending Anomalies ──────────────────────────────────────────────────── */
function SpendingAnomalies({ transactions }) {
  const anomalies = useMemo(() => {
    if (!transactions?.length) return []
    const debits = transactions.filter(t => t.type === 'debit')
    if (!debits.length) return []

    const avg = debits.reduce((s, t) => s + t.abs_amount, 0) / debits.length
    const stdDev = Math.sqrt(debits.reduce((s, t) => s + Math.pow(t.abs_amount - avg, 2), 0) / debits.length)
    const threshold = avg + 1.5 * stdDev

    return debits
      .filter(t => t.abs_amount > threshold)
      .sort((a, b) => b.abs_amount - a.abs_amount)
      .slice(0, 5)
      .map(t => ({
        ...t,
        deviation: ((t.abs_amount - avg) / stdDev).toFixed(1),
      }))
  }, [transactions])

  if (!anomalies.length) return null

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title"><AlertTriangle size={16} /> Spending Anomalies</span>
        <span style={{ fontSize: '0.68rem', color: 'var(--yellow)', fontWeight: 600 }}>{anomalies.length} flagged</span>
      </div>
      <div className="card-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {anomalies.map((a, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '12px 14px', borderRadius: 'var(--radius-xs)',
              background: 'rgba(251, 191, 36, 0.04)',
              border: '1px solid rgba(251, 191, 36, 0.15)',
            }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'var(--yellow-bg)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <ArrowUp size={16} style={{ color: 'var(--yellow)' }} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-0)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {a.description}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-4)' }}>
                  {a.date} &middot; {a.category} &middot; {a.deviation}σ above average
                </div>
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: '0.88rem', fontWeight: 700, color: 'var(--yellow)', flexShrink: 0 }}>
                ${fmt(a.abs_amount)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Export All ───────────────────────────────────────────────────────────── */
export { CashFlowChart, TopMerchants, DayOfWeekChart, SpendingAnomalies }
