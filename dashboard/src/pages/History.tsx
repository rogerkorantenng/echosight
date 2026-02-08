import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle, XCircle, Search, Filter } from 'lucide-react';
import { api } from '../services/api';
import { useSessionId } from '../hooks/useSessionId';

export default function History() {
  const sessionId = useSessionId();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'success' | 'failed'>('all');

  const { data: events, isLoading } = useQuery({
    queryKey: ['events', 'recent', 50, sessionId],
    queryFn: () => api.getRecentEvents(50, sessionId),
  });

  const filteredEvents = (events || []).filter((event: any) => {
    const matchesSearch =
      !searchQuery ||
      event.command?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.intent?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'success' && event.success) ||
      (filterStatus === 'failed' && !event.success);

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Command History</h1>
        <p className="text-dark-400 mt-1">View all your voice commands and actions</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-400" />
          <input
            type="text"
            placeholder="Search commands..."
            className="input w-full pl-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-5 h-5 text-dark-400" />
          <select
            className="input"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
          >
            <option value="all">All Status</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Events List */}
      <div className="card">
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary-500"></div>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEvents.map((event: any) => (
              <div
                key={event.id}
                className="flex items-start gap-4 p-4 bg-dark-800/50 rounded-lg"
              >
                <div
                  className={`p-2 rounded-lg ${
                    event.success ? 'bg-green-500/10' : 'bg-red-500/10'
                  }`}
                >
                  {event.success ? (
                    <CheckCircle className="w-5 h-5 text-green-500" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium truncate">
                      {event.command || 'Unknown command'}
                    </p>
                    {event.intent && (
                      <span className="text-xs bg-primary-500/20 text-primary-400 px-2 py-0.5 rounded">
                        {event.intent}
                      </span>
                    )}
                  </div>
                  {event.url && (
                    <p className="text-sm text-dark-400 truncate mt-1">{event.url}</p>
                  )}
                  {event.error && (
                    <p className="text-sm text-red-400 mt-1">{event.error}</p>
                  )}
                </div>
                <div className="text-right text-sm text-dark-400">
                  <p>{new Date(event.timestamp).toLocaleDateString()}</p>
                  <p>{new Date(event.timestamp).toLocaleTimeString()}</p>
                </div>
              </div>
            ))}

            {filteredEvents.length === 0 && (
              <div className="text-center py-8 text-dark-400">
                {searchQuery || filterStatus !== 'all'
                  ? 'No commands match your filters'
                  : 'No command history yet'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
