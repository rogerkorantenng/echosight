import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { AlertTriangle, TrendingUp, Globe } from 'lucide-react';
import { api } from '../services/api';
import { useSessionId } from '../hooks/useSessionId';

export default function Insights() {
  const sessionId = useSessionId();

  const { data: siteStats } = useQuery({
    queryKey: ['analytics', 'sites', sessionId],
    queryFn: () => api.getSiteStats(sessionId),
  });

  const { data: commands } = useQuery({
    queryKey: ['analytics', 'commands', sessionId],
    queryFn: () => api.getCommandBreakdown(sessionId),
  });

  // Identify sites with potential accessibility issues (low success rate)
  const problematicSites = (siteStats || []).filter(
    (site: any) => site.success_rate < 80 && site.command_count >= 3
  );

  // Top performing commands
  const topCommands = (commands || [])
    .filter((cmd: any) => cmd.success_rate >= 90)
    .slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Accessibility Insights</h1>
        <p className="text-dark-400 mt-1">
          Analyze website accessibility and optimize your workflow
        </p>
      </div>

      {/* Accessibility Issues */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <AlertTriangle className="w-5 h-5 text-yellow-500" />
          <h2 className="text-lg font-semibold">Sites with Accessibility Issues</h2>
        </div>

        {problematicSites.length > 0 ? (
          <div className="space-y-3">
            {problematicSites.map((site: any) => (
              <div
                key={site.domain}
                className="flex items-center justify-between p-4 bg-dark-800/50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-dark-400" />
                  <div>
                    <p className="font-medium">{site.domain}</p>
                    <p className="text-sm text-dark-400">
                      {site.command_count} commands attempted
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p
                    className={`font-medium ${
                      site.success_rate < 50 ? 'text-red-500' : 'text-yellow-500'
                    }`}
                  >
                    {site.success_rate}% success rate
                  </p>
                  <p className="text-sm text-dark-400">
                    Avg response: {Math.round(site.avg_duration_ms)}ms
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-dark-400 py-4">
            No accessibility issues detected yet. Keep using EchoSight to identify
            problematic sites.
          </p>
        )}
      </div>

      {/* Site Performance Chart */}
      <div className="card">
        <h2 className="text-lg font-semibold mb-4">Site Performance</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={(siteStats || []).slice(0, 10)} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis type="number" stroke="#64748b" domain={[0, 100]} />
              <YAxis
                dataKey="domain"
                type="category"
                stroke="#64748b"
                width={150}
                tick={{ fontSize: 12 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1e293b',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                }}
                formatter={(value: number) => [`${value}%`, 'Success Rate']}
              />
              <Bar dataKey="success_rate" fill="#f97316" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Commands */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <TrendingUp className="w-5 h-5 text-green-500" />
          <h2 className="text-lg font-semibold">Most Reliable Commands</h2>
        </div>

        {topCommands.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topCommands.map((cmd: any) => (
              <div
                key={cmd.intent}
                className="p-4 bg-dark-800/50 rounded-lg"
              >
                <p className="font-medium capitalize">{cmd.intent.replace('_', ' ')}</p>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-sm text-dark-400">{cmd.count} uses</span>
                  <span className="text-green-500">{cmd.success_rate}%</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-dark-400 py-4">
            Use more commands to see which ones work best for you.
          </p>
        )}
      </div>

      {/* Tips */}
      <div className="card bg-gradient-to-r from-primary-500/10 to-primary-600/5 border-primary-500/20">
        <h2 className="text-lg font-semibold mb-4">Tips for Better Accessibility</h2>
        <ul className="space-y-2 text-dark-300">
          <li className="flex items-start gap-2">
            <span className="text-primary-500">1.</span>
            <span>Use specific element names when clicking (e.g., "click submit button")</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary-500">2.</span>
            <span>Ask to describe the page before taking actions on unfamiliar sites</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary-500">3.</span>
            <span>For forms, say "fill the form with my info" and EchoSight will use your saved data</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-primary-500">4.</span>
            <span>Report problematic sites so we can improve accessibility support</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
