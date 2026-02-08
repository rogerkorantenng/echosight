import { useQuery } from '@tanstack/react-query';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { MessageSquare, CheckCircle, Globe, Clock } from 'lucide-react';
import StatCard from '../components/StatCard';
import { api } from '../services/api';
import { useSessionId } from '../hooks/useSessionId';

const COLORS = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899'];

export default function Dashboard() {
  const sessionId = useSessionId();

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['analytics', 'summary', sessionId],
    queryFn: () => api.getAnalyticsSummary(sessionId),
  });

  const { data: timeline } = useQuery({
    queryKey: ['analytics', 'timeline', sessionId],
    queryFn: () => api.getTimeline(7, sessionId),
  });

  const { data: commands } = useQuery({
    queryKey: ['analytics', 'commands', sessionId],
    queryFn: () => api.getCommandBreakdown(sessionId),
  });

  const { data: recentEvents } = useQuery({
    queryKey: ['events', 'recent', sessionId],
    queryFn: () => api.getRecentEvents(10, sessionId),
  });

  if (summaryLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-dark-400 mt-1">Overview of your EchoSight activity</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Commands"
          value={summary?.total_commands || 0}
          subtitle={`${summary?.commands_today || 0} today`}
          icon={MessageSquare}
          color="primary"
        />
        <StatCard
          title="Success Rate"
          value={`${summary?.success_rate || 0}%`}
          icon={CheckCircle}
          color="green"
        />
        <StatCard
          title="Sites Visited"
          value={summary?.sites_visited || 0}
          icon={Globe}
          color="blue"
        />
        <StatCard
          title="Time Saved"
          value={`${summary?.time_saved_minutes || 0}m`}
          subtitle="Estimated"
          icon={Clock}
          color="purple"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Activity Chart */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Activity This Week</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeline || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis
                  dataKey="date"
                  stroke="#64748b"
                  tickFormatter={(value) => {
                    const date = new Date(value);
                    return date.toLocaleDateString('en-US', { weekday: 'short' });
                  }}
                />
                <YAxis stroke="#64748b" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="#f97316"
                  strokeWidth={2}
                  dot={{ fill: '#f97316' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Command Types Pie Chart */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Command Types</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={commands || []}
                  dataKey="count"
                  nameKey="intent"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ intent, percent }) =>
                    `${intent} (${(percent * 100).toFixed(0)}%)`
                  }
                >
                  {(commands || []).map((_: unknown, index: number) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Recent Activity</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-dark-400 border-b border-dark-800">
                <th className="pb-3 font-medium">Command</th>
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody>
              {(recentEvents || []).map((event: any) => (
                <tr key={event.id} className="border-b border-dark-800/50">
                  <td className="py-3">
                    <p className="font-medium">{event.command || 'Unknown command'}</p>
                    <p className="text-sm text-dark-400">{event.event_type}</p>
                  </td>
                  <td className="py-3">
                    {event.success ? (
                      <span className="inline-flex items-center gap-1 text-green-500">
                        <CheckCircle className="w-4 h-4" />
                        Success
                      </span>
                    ) : (
                      <span className="text-red-500">Failed</span>
                    )}
                  </td>
                  <td className="py-3 text-dark-400">
                    {new Date(event.timestamp).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
              {(!recentEvents || recentEvents.length === 0) && (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-dark-400">
                    No activity yet. Start using EchoSight to see your analytics!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
