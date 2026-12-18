import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Slot } from '../lib/parking'

const chartData = [{ day: 'Mon', bookings: 32, occupancy: 48 }, { day: 'Tue', bookings: 45, occupancy: 62 }, { day: 'Wed', bookings: 39, occupancy: 55 }, { day: 'Thu', bookings: 58, occupancy: 74 }, { day: 'Fri', bookings: 72, occupancy: 86 }, { day: 'Sat', bookings: 64, occupancy: 79 }, { day: 'Sun', bookings: 51, occupancy: 67 }]
const tip = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }

export default function Charts({ slots }: { slots: Slot[] }) {
  const dist = ['available', 'occupied', 'reserved', 'maintenance'].map(k => ({ name: k[0].toUpperCase() + k.slice(1), count: slots.filter(s => s.status === k).length }))
  return (
    <div className="chart-grid">
      <div className="panel chart-panel">
        <div className="panel-title"><div><span className="eyebrow">WEEKLY ACTIVITY</span><h3>Bookings & occupancy</h3></div><span className="chart-tag">Sample data</span></div>
        <ResponsiveContainer width="100%" height={270}>
          <AreaChart data={chartData}>
            <defs><linearGradient id="mintFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#b8ffdc" stopOpacity={0.24} /><stop offset="95%" stopColor="#b8ffdc" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis dataKey="day" stroke="var(--muted)" tickLine={false} />
            <YAxis stroke="var(--muted)" tickLine={false} />
            <Tooltip contentStyle={tip} />
            <Area type="monotone" dataKey="bookings" stroke="#a9f4d0" fill="url(#mintFill)" strokeWidth={2.5} />
            <Area type="monotone" dataKey="occupancy" stroke="#9b9b9b" fill="transparent" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="panel chart-panel">
        <div className="panel-title"><div><span className="eyebrow">SLOT DISTRIBUTION</span><h3>Current availability</h3></div><span className="chart-tag">Live</span></div>
        <ResponsiveContainer width="100%" height={270}>
          <BarChart data={dist}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis dataKey="name" stroke="var(--muted)" tickLine={false} />
            <YAxis stroke="var(--muted)" tickLine={false} allowDecimals={false} />
            <Tooltip contentStyle={tip} />
            <Bar dataKey="count" fill="#b8f6d7" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
