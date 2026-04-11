import { useState, useEffect, useRef } from 'react'
import { Chart, registerables } from 'chart.js'
import { CashFlowChart, TopMerchants, DayOfWeekChart, SpendingAnomalies } from './InsightsPanel'
import {
  DollarSign, TrendingDown, Hash, Percent,
  Search, Lightbulb, Target, ArrowRight,
  Heart, Dumbbell, Shield, RotateCcw,
  Tv, Music, Cloud, Monitor, Package,
  Wallet, CreditCard, Zap
} from 'lucide-react'

Chart.register(...registerables)

const PAL = ['#6366f1', '#a855f7', '#34d399', '#fbbf24', '#f87171', '#22d3ee', '#ec4899', '#8b5cf6', '#f97316', '#14b8a6', '#818cf8', '#84cc16']

function fmt(n) {
  if (typeof n !== 'number') n = parseFloat(n) || 0
  return Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function esc(s) { return s || '' }

export default function DashboardView({ parsedData, analysis, onRestart }) {
  const [txPage, setTxPage] = useState(0)
  const TX_PAGE = 12
  const donutRef = useRef(null)
  const barRef = useRef(null)
  const donutChart = useRef(null)
  const barChart = useRef(null)

  // Charts
  useEffect(() => {
    const cats = parsedData?.category_totals || {}
    const labels = Object.keys(cats)
    const values = Object.values(cats)
    if (!labels.length) return

    // Destroy old charts
    if (donutChart.current) donutChart.current.destroy()
    if (barChart.current) barChart.current.destroy()

    donutChart.current = new Chart(donutRef.current, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: PAL.slice(0, labels.length),
          borderWidth: 0,
          hoverOffset: 12,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '72%',
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#a1a1aa', font: { family: 'Inter', size: 11 }, padding: 10, usePointStyle: true, pointStyleWidth: 8 }
          },
          tooltip: {
            backgroundColor: '#16161c',
            titleColor: '#fafafa',
            bodyColor: '#a1a1aa',
            borderColor: 'rgba(99,102,241,0.15)',
            borderWidth: 1, cornerRadius: 10,
            callbacks: { label: c => ` $${fmt(c.parsed)} (${((c.parsed / values.reduce((a, b) => a + b, 0)) * 100).toFixed(1)}%)` }
          }
        }
      }
    })

    barChart.current = new Chart(barRef.current, {
      type: 'bar',
      data: {
        labels: labels.slice(0, 8),
        datasets: [{
          data: values.slice(0, 8),
          backgroundColor: PAL.slice(0, 8).map(c => c + 'cc'),
          borderColor: PAL.slice(0, 8),
          borderWidth: 1, borderRadius: 8
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#16161c', titleColor: '#fafafa', bodyColor: '#a1a1aa',
            borderColor: 'rgba(99,102,241,0.15)', borderWidth: 1, cornerRadius: 10,
            callbacks: { label: c => ` $${fmt(c.parsed.x)}` }
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(99,102,241,0.04)' },
            ticks: { color: '#52525b', font: { family: 'Inter', size: 10 }, callback: v => '$' + fmt(v) }
          },
          y: {
            grid: { display: false },
            ticks: { color: '#a1a1aa', font: { family: 'Inter', size: 11 } }
          }
        }
      }
    })

    return () => {
      if (donutChart.current) donutChart.current.destroy()
      if (barChart.current) barChart.current.destroy()
    }
  }, [parsedData])

  // Data
  const sp = analysis?.spending_patterns || {}
  const income = parsedData?.total_credits || sp.total_income || 0
  const spending = parsedData?.total_debits || sp.total_spending || 0
  const net = income - spending
  const count = parsedData?.transaction_count || 0
  const period = parsedData?.statement_period
  const txs = parsedData?.transactions || []
  const visibleTx = txs.slice(0, (txPage + 1) * TX_PAGE)
  const sub = analysis?.subscriptions || {}
  const subs = sub.subscriptions || []
  const patterns = sp.patterns || []
  const sv = analysis?.savings || {}
  const recs = sv.recommendations || []
  const qw = sv.quick_wins || []
  const budget = sv.budget_suggestion
  const hs = analysis?.health_score || {}
  const score = hs.overall_score || 0
  const grade = hs.grade || 'N/A'
  const dims = hs.dimensions || []
  const strengths = hs.strengths || []
  const improvements = hs.areas_for_improvement || []
  const actionPlan = hs.action_plan || []

  let scoreColor = '#f87171'
  if (score >= 80) scoreColor = '#34d399'
  else if (score >= 60) scoreColor = '#6366f1'
  else if (score >= 40) scoreColor = '#fbbf24'

  const circ = 2 * Math.PI * 72
  const off = circ - (score / 100) * circ

  const subIcons = {
    streaming: Tv, entertainment: Monitor, productivity: Monitor,
    fitness: Dumbbell, music: Music, storage: Cloud, software: Monitor,
  }

  return (
    <div className="view-enter">

      {/* Row 1: Total + Mini cards */}
      <div className="dash-top-row">
        <div className="card total-card">
          <div className="card-header">
            <span className="card-title"><Wallet size={16} /> Total Spending</span>
          </div>
          <div className="card-body">
            <div className="big-number">$ {fmt(spending)}</div>
            <span className={`change-pill ${net >= 0 ? 'positive' : 'negative'}`}>
              {net >= 0 ? '+' : ''}${fmt(net)} net
            </span>
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <span className="card-title"><CreditCard size={16} /> My Overview</span>
            {period && <span style={{ fontSize: '0.72rem', color: 'var(--text-4)' }}>{period.start} — {period.end}</span>}
          </div>
          <div className="mini-cards-grid">
            <div className="mini-card">
              <div className="mc-amount">${fmt(income)}</div>
              <div className="mc-change" style={{ color: 'var(--green)' }}>Income</div>
              <div className="mc-label"><span className="mc-icon"><DollarSign size={14} /></span> Credits</div>
            </div>
            <div className="mini-card">
              <div className="mc-amount">${fmt(spending)}</div>
              <div className="mc-change" style={{ color: 'var(--red)' }}>Spending</div>
              <div className="mc-label"><span className="mc-icon"><TrendingDown size={14} /></span> Debits</div>
            </div>
            <div className="mini-card">
              <div className="mc-amount">{count}</div>
              <div className="mc-change" style={{ color: 'var(--accent-bright)' }}>{(count / 30).toFixed(1)}/day</div>
              <div className="mc-label"><span className="mc-icon"><Hash size={14} /></span> Txns</div>
            </div>
            <div className="mini-card">
              <div className="mc-amount">{sp.savings_rate || ((net / (income || 1)) * 100).toFixed(1) + '%'}</div>
              <div className="mc-change" style={{ color: net >= 0 ? 'var(--green)' : 'var(--red)' }}>{net >= 0 ? 'Saving' : 'Deficit'}</div>
              <div className="mc-label"><span className="mc-icon"><Percent size={14} /></span> Rate</div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Charts */}
      <div className="two-col">
        <div className="card chart-card">
          <div className="card-header"><span className="card-title">Spending by Category</span></div>
          <div className="card-body"><div className="chart-wrap"><canvas ref={donutRef}></canvas></div></div>
        </div>
        <div className="card chart-card">
          <div className="card-header"><span className="card-title">Top Categories</span></div>
          <div className="card-body"><div className="chart-wrap"><canvas ref={barRef}></canvas></div></div>
        </div>
      </div>

      {/* Row 2b: Cash Flow + Day of Week */}
      <div className="two-col">
        <CashFlowChart transactions={txs} />
        <DayOfWeekChart transactions={txs} />
      </div>

      {/* Row 2c: Top Merchants + Anomalies */}
      <div className="two-col">
        <TopMerchants transactions={txs} />
        {txs.length > 0 ? <SpendingAnomalies transactions={txs} /> : <div />}
      </div>

      {/* Row 3: Transactions + Subscriptions */}
      <div className="two-col">
        <div className="card">
          <div className="card-header">
            <span className="card-title">Transaction Ledger</span>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-4)' }}>{txs.length} txns</span>
          </div>
          <div className="card-body">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Description</th><th>Category</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
              <tbody>
                {visibleTx.map((tx, i) => (
                  <tr key={i}>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-4)', fontSize: '0.72rem' }}>{esc(tx.date)}</td>
                    <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{esc(tx.description)}</td>
                    <td><span className="cat-badge">{esc(tx.category)}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <span className={`td-amount ${tx.type === 'credit' ? 'td-green' : 'td-red'}`}>
                        {tx.type === 'credit' ? '+' : '-'}${fmt(tx.abs_amount)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleTx.length < txs.length && (
              <div className="show-more-row">
                <button className="show-more-btn" onClick={() => setTxPage(p => p + 1)}>Show more</button>
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Subscriptions</span>
            {sub.total_monthly_subscriptions && (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-4)' }}>${fmt(sub.total_monthly_subscriptions)}/mo</span>
            )}
          </div>
          <div className="card-body">
            <div className="sub-grid">
              {subs.length ? subs.map((s, i) => {
                const Icon = subIcons[s.category?.toLowerCase()] || Package
                return (
                  <div className="sub-row" key={i}>
                    <div className="sub-icon"><Icon size={18} /></div>
                    <div className="sub-info">
                      <div className="sub-name-text">{esc(s.name)}</div>
                      <div className="sub-desc-text">{esc(s.category || '')}</div>
                    </div>
                    <div className="sub-price">
                      <div className="sub-price-main">${fmt(s.amount)}</div>
                      <div className="sub-price-yr">${fmt(s.annual_cost || s.amount * 12)}/yr</div>
                    </div>
                    <span className={`sub-badge ${s.essential !== false ? 'keep' : 'review'}`}>
                      {s.essential !== false ? 'Keep' : 'Review'}
                    </span>
                  </div>
                )
              }) : (
                <div style={{ color: 'var(--text-4)', fontSize: '0.82rem', textAlign: 'center', padding: 16 }}>
                  No subscriptions detected
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Patterns + Recommendations */}
      <div className="two-col">
        <div className="card">
          <div className="card-header"><span className="card-title"><Search size={16} /> Spending Patterns</span></div>
          <div className="card-body">
            <div className="insight-grid">
              {patterns.length ? patterns.map((p, i) => (
                <div className="insight-card" key={i}>
                  <h4>{esc(p.pattern)}</h4>
                  <p>{esc(p.insight)}</p>
                </div>
              )) : (
                <div className="insight-card">
                  <h4>No patterns detected</h4>
                  <p>Upload more statements for deeper analysis.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title"><Lightbulb size={16} /> Savings Recommendations</span>
            {sv.total_potential_monthly_savings && (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-4)' }}>~${fmt(sv.total_potential_monthly_savings)}/mo</span>
            )}
          </div>
          <div className="card-body">
            <div className="rec-list">
              {recs.length ? recs.map((r, i) => (
                <div className="rec-row" key={i}>
                  <div className={`rec-bar ${(r.priority || 'medium').toLowerCase()}`}></div>
                  <div className="rec-body">
                    <h4>{esc(r.title)}</h4>
                    <p>{esc(r.description)}</p>
                    <div className="rec-footer">
                      <span className="rec-save-text">Save ${fmt(r.potential_monthly_savings || 0)}/mo</span>
                      <span className="rec-chip">{r.difficulty || 'medium'}</span>
                    </div>
                  </div>
                </div>
              )) : (
                <div style={{ color: 'var(--text-4)', fontSize: '0.82rem', textAlign: 'center', padding: 16 }}>
                  No recommendations yet
                </div>
              )}
            </div>
            {qw.length > 0 && (
              <div className="qw-strip">
                <strong style={{ fontSize: '0.75rem', color: 'var(--text-3)', width: '100%', marginBottom: 2 }}>
                  <Zap size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                  Quick Wins
                </strong>
                {qw.map((w, i) => <span className="qw-tag" key={i}>✓ {esc(w)}</span>)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 5: Budget + Health */}
      <div className="two-col">
        {budget && (
          <div className="card">
            <div className="card-header"><span className="card-title"><Target size={16} /> Budget Allocation</span></div>
            <div className="card-body">
              <div className="budget-rows">
                <div className="budget-item">
                  <div className="budget-lbl">Needs</div>
                  <div className="budget-track">
                    <div className="budget-fill needs" style={{ width: `${budget.needs_percentage || 50}%` }}>
                      {budget.needs_percentage || 50}%
                    </div>
                  </div>
                </div>
                <div className="budget-item">
                  <div className="budget-lbl">Wants</div>
                  <div className="budget-track">
                    <div className="budget-fill wants" style={{ width: `${budget.wants_percentage || 30}%` }}>
                      {budget.wants_percentage || 30}%
                    </div>
                  </div>
                </div>
                <div className="budget-item">
                  <div className="budget-lbl">Savings</div>
                  <div className="budget-track">
                    <div className="budget-fill savings" style={{ width: `${budget.savings_percentage || 20}%` }}>
                      {budget.savings_percentage || 20}%
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-header"><span className="card-title"><Heart size={16} /> Financial Health</span></div>
          <div className="card-body">
            <div className="health-hero">
              <div className="health-ring">
                <svg viewBox="0 0 160 160">
                  <circle className="trk" cx="80" cy="80" r="72" />
                  <circle
                    className="val" cx="80" cy="80" r="72"
                    stroke={scoreColor}
                    strokeDasharray={circ}
                    strokeDashoffset={off}
                  />
                </svg>
                <div className="health-num" style={{ color: scoreColor }}>{score}</div>
              </div>
              <div className="health-grade" style={{ color: scoreColor }}>Grade: {esc(grade)}</div>
              <div className="health-summary">{esc(hs.summary || '')}</div>
            </div>

            {dims.length > 0 && (
              <div className="dims-grid">
                {dims.map((d, i) => {
                  let c = '#f87171'
                  if (d.score >= 80) c = '#34d399'
                  else if (d.score >= 60) c = '#6366f1'
                  else if (d.score >= 40) c = '#fbbf24'
                  return (
                    <div className="dim-card" key={i}>
                      <div className="dim-top">
                        <div className="dim-name">{esc(d.name)}</div>
                        <div className="dim-score" style={{ color: c }}>{d.score}/100</div>
                      </div>
                      <div className="dim-bar"><div className="dim-fill" style={{ width: `${d.score}%`, background: c }}></div></div>
                      <div className="dim-note">{esc(d.assessment || '')}</div>
                    </div>
                  )
                })}
              </div>
            )}

            {(strengths.length > 0 || improvements.length > 0) && (
              <div className="si-grid">
                <div className="si-card strengths">
                  <h4><Dumbbell size={14} /> Strengths</h4>
                  <ul>{strengths.map((s, i) => <li key={i}>{esc(s)}</li>)}</ul>
                </div>
                <div className="si-card improvements">
                  <h4><ArrowRight size={14} /> Improve</h4>
                  <ul>{improvements.map((im, i) => <li key={i}>{esc(im)}</li>)}</ul>
                </div>
              </div>
            )}

            {actionPlan.length > 0 && (
              <div className="ap-list">
                <strong style={{ fontSize: '0.78rem', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Target size={14} /> Action Plan
                </strong>
                {actionPlan.map((a, i) => (
                  <div className="ap-item" key={i}>
                    <span className="ap-time">{esc(a.timeframe)}</span>
                    <span className="ap-text">{esc(a.action)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Restart */}
      <div style={{ textAlign: 'center', padding: '24px 0' }}>
        <button className="btn btn-ghost" onClick={onRestart}>
          <RotateCcw size={16} /> New Analysis
        </button>
      </div>
    </div>
  )
}

