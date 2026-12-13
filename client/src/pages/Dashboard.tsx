import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BriefcaseBusiness,
  Clock3,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, errorMessage } from '../lib/api';

const colors = ['#2b8078', '#e1aa62', '#7398b8', '#9a84b8', '#d68070', '#96b17a'];

export default function Dashboard() {
  const [district, setDistrict] = useState('');
  const [ps, setPs] = useState('');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  function fetchSummary(d = district, p = ps) {
    api
      .get('/dashboard/summary', {
        params: {
          district: d || undefined,
          ps: p || undefined,
        },
      })
      .then((r) => {
        setData(r.data);
        setError('');
      })
      .catch((e) => setError(errorMessage(e)));
  }

  useEffect(() => {
    fetchSummary(district, ps);
  }, [district, ps]);

  if (error) {
    return (
      <div className="notice error-notice">
        {error}
        <button onClick={() => fetchSummary()}>
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="loading-surface">
        <div className="spinner" />
        Loading dashboard…
      </div>
    );
  }

  const todayLabel = new Date()
    .toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();

  const prop = data.propertySummary || {
    recoveryRate: 0,
    recoveredCount: 0,
    recoveredValue: 0,
  };

  const metrics = [
    {
      label: 'TOTAL CASES',
      value: data.totalCases,
      change: `${data.thisYear} this year`,
      icon: BriefcaseBusiness,
      tone: 'teal',
    },
    {
      label: 'OPEN INVESTIGATIONS',
      value:
        data.status
          ?.filter((x: any) => ['Registered', 'Under Investigation'].includes(x.name))
          .reduce((a: number, x: any) => a + x.value, 0) || 0,
      change: `${data.arrests || 0} arrests · ${data.convicted || 0} convicted`,
      icon: Activity,
      tone: 'blue',
    },
    {
      label: 'PENDING CHARGESHEETS',
      value: data.pending?.length || 0,
      change: 'Over 60 days',
      icon: Clock3,
      tone: 'amber',
    },
    {
      label: 'PROPERTY RECOVERY',
      value: `${prop.recoveryRate}%`,
      change: `${prop.recoveredCount} items · ₹${Number(prop.recoveredValue || 0).toLocaleString('en-IN')}`,
      icon: PackageCheck,
      tone: 'violet',
    },
  ];

  const arrestVsConviction = [
    { name: 'Arrests', count: data.arrests || 0 },
    { name: 'Disposals', count: data.disposalsTotal || 0 },
    { name: 'Convicted', count: data.convicted || 0 },
    { name: 'Acquitted', count: data.acquitted || 0 },
  ];

  return (
    <section>
      <div className="page-heading dashboard-heading">
        <div>
          <div className="eyebrow">
            {todayLabel} <span className="live-dot" /> JURISDICTIONAL ANALYTICS
          </div>
          <h1>Operational Overview</h1>
          <p>Drill down by District and Police Station across your authorized scope.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {(data.drilldown?.districts?.length || 0) > 1 && (
            <label className="filter-select">
              <select
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setPs('');
                }}
              >
                <option value="">All Districts</option>
                {data.drilldown.districts.map((d: string) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(data.drilldown?.policeStations?.length || 0) > 1 && (
            <label className="filter-select">
              <select value={ps} onChange={(e) => setPs(e.target.value)}>
                <option value="">All Police Stations</option>
                {data.drilldown.policeStations.map((p: string) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="dashboard-range">
            <span className="live-dot" /> Year <b>{new Date().getFullYear()}</b>
          </div>
        </div>
      </div>

      <div className="metric-grid">
        {metrics.map((m) => (
          <div className="metric-card" key={m.label}>
            <div className={`metric-icon ${m.tone}`}>
              <m.icon size={18} />
            </div>
            <small>{m.label}</small>
            <div className="metric-value">
              {m.value}
              <span className="metric-change">
                <ArrowUpRight size={13} />
                {m.change}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="chart-grid">
        <div className="panel chart-panel wide-chart">
          <div className="panel-heading">
            <div>
              <h3>Case activity</h3>
              <p>FIR registrations · last 12 months</p>
            </div>
            <span className="chart-legend">
              <i /> FIRs
            </span>
          </div>
          <div className="chart-body">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthly}>
                <defs>
                  <linearGradient id="caseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2b8078" stopOpacity={0.22} />
                    <stop offset="90%" stopColor="#2b8078" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e9eef0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#788891', fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#788891', fontSize: 11 }}
                  width={28}
                />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#2b8078"
                  strokeWidth={2.5}
                  fill="url(#caseFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-foot">
            <span>Year over year</span>
            <b>
              {data.thisYear} <small>current</small>
            </b>
            <b>
              {data.lastYear} <small>previous</small>
            </b>
          </div>
        </div>

        <div className="panel chart-panel status-panel">
          <div className="panel-heading">
            <div>
              <h3>Case status</h3>
              <p>Distribution by lifecycle stage</p>
            </div>
            <button className="small-link" onClick={() => navigate('/reports')}>
              Reports <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="donut-wrap">
            <div className="chart-body">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.status}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={82}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {(data.status || []).map((_: any, i: number) => (
                      <Cell key={i} fill={colors[i % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="donut-center">
              <b>{data.totalCases}</b>
              <small>total cases</small>
            </div>
          </div>
          <div className="status-legend">
            {data.status?.length ? (
              data.status.map((s: any, i: number) => (
                <div key={s.name}>
                  <i style={{ background: colors[i % colors.length] }} />
                  <span>{s.name}</span>
                  <b>{s.value}</b>
                </div>
              ))
            ) : (
              <div className="quiet-empty">No status data yet</div>
            )}
          </div>
        </div>
      </div>

      <div className="chart-grid lower-grid">
        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Crime head breakdown</h3>
              <p>Cases grouped by Act & Section</p>
            </div>
            <button className="small-link" onClick={() => navigate('/reports')}>
              View reports <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="chart-body short-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.crimeHeads || []} layout="vertical" margin={{ left: 10, right: 12 }}>
                <CartesianGrid stroke="#e9eef0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  width={150}
                  tick={{ fill: '#788891', fontSize: 11 }}
                />
                <Tooltip />
                <Bar dataKey="count" fill="#2b8078" radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <h3>Police station & outcome summary</h3>
              <p>PS workload vs Arrest & Conviction counts</p>
            </div>
            <button className="small-link" onClick={() => navigate('/cases')}>
              Compare <ArrowUpRight size={13} />
            </button>
          </div>
          <div className="chart-body short-chart" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.policeStations} layout="vertical" margin={{ left: 4, right: 10 }}>
                <CartesianGrid stroke="#e9eef0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  width={74}
                  tick={{ fill: '#788891', fontSize: 11 }}
                />
                <Tooltip />
                <Bar
                  dataKey="cases"
                  fill="#7398b8"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                  style={{ cursor: 'pointer' }}
                  onClick={(entry: any) => {
                    if (entry?.name) navigate(`/cases?ps=${encodeURIComponent(entry.name)}`);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={arrestVsConviction} margin={{ top: 8, right: 8 }}>
                <CartesianGrid stroke="#e9eef0" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#788891', fontSize: 10 }} />
                <YAxis allowDecimals={false} hide />
                <Tooltip />
                <Bar dataKey="count" fill="#e1aa62" radius={[4, 4, 0, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="panel pending-panel">
        <div className="panel-heading">
          <div>
            <h3>Needs attention — Pending Charge Sheets</h3>
            <p>FIRs registered over 60 days ago without Charge Sheet or Closure</p>
          </div>
          <span className="counter-pill">{data.pending?.length || 0}</span>
        </div>
        {data.pending?.length ? (
          data.pending.map((c: any) => (
            <div
              className="pending-row"
              key={c._id}
              onClick={() => navigate(`/cases/${c._id}`)}
            >
              <div className="pending-symbol">
                <ShieldAlert size={15} />
              </div>
              <div>
                <b>{c.data.FIR_Number || c._id}</b>
                <small>
                  {c.data.Police_Station || 'Station'} · {c.data.IO_Name || 'No IO assigned'} · Filed{' '}
                  {c.data.Date_of_FIR}
                </small>
              </div>
              <span>{c.data.Case_Status || 'Pending'}</span>
            </div>
          ))
        ) : (
          <div className="empty-note">
            <span className="success-mark">✓</span>
            <div>
              <b>All clear</b>
              <small>No cases currently over 60 days.</small>
            </div>
          </div>
        )}
        <button className="panel-footer-link" onClick={() => navigate('/cases')}>
          View case register <ArrowUpRight size={14} />
        </button>
      </div>

      <div className="dashboard-bottom-note">
        <span>
          <span className="live-dot" /> Demo dataset
        </span>
        <span>All records are fictional training data. No external systems are connected.</span>
      </div>
    </section>
  );
}
