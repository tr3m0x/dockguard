import React, { useState, useEffect, useRef } from 'react';
import {
  X, Activity, Cpu, HardDrive, Wifi, Server,
  RotateCcw, Clock, RefreshCw, Zap, AlertTriangle
} from 'lucide-react';
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { fetchContainerStats } from '../services/api';

export default function ContainerMetricsModal({ container, isOpen, onClose }) {
  const [wsStatus, setWsStatus] = useState('disconnected'); // 'connecting' | 'connected' | 'polling' | 'disconnected' | 'error'
  const [currentMetrics, setCurrentMetrics] = useState(null);
  const [history, setHistory] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const wsRef = useRef(null);
  const pollIntervalRef = useRef(null);

  // Helper byte formatter
  const formatBytes = (bytes) => {
    if (bytes === undefined || bytes === null || isNaN(bytes) || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const processMetricData = (data) => {
    setCurrentMetrics(data);

    const timeLabel = new Date(data.timestamp || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const newPoint = {
      time: timeLabel,
      cpu: data.cpu_percent,
      memory: data.memory_percent,
      memoryMb: parseFloat((data.memory_usage / (1024 * 1024)).toFixed(1)),
      rxKb: parseFloat((data.network_rx_bytes / 1024).toFixed(1)),
      txKb: parseFloat((data.network_tx_bytes / 1024).toFixed(1)),
      readMb: parseFloat((data.disk_read_bytes / (1024 * 1024)).toFixed(2)),
      writeMb: parseFloat((data.disk_write_bytes / (1024 * 1024)).toFixed(2))
    };

    setHistory((prev) => {
      const updated = [...prev, newPoint];
      if (updated.length > 30) {
        return updated.slice(updated.length - 30);
      }
      return updated;
    });
  };

  // HTTP Polling fallback function
  const startPolling = () => {
    if (pollIntervalRef.current) return;
    setWsStatus('polling');
    setErrorMsg('');

    const doPoll = async () => {
      try {
        const data = await fetchContainerStats(container.id);
        processMetricData(data);
      } catch (err) {
        console.error('Polling error:', err);
        const msg = err.response?.data?.detail?.message || err.message || 'Failed to fetch metrics snapshot.';
        setErrorMsg(msg);
      }
    };

    doPoll();
    pollIntervalRef.current = setInterval(doPoll, 1500);
  };

  useEffect(() => {
    if (!isOpen || !container) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      setHistory([]);
      setCurrentMetrics(null);
      setWsStatus('disconnected');
      return;
    }

    setWsStatus('connecting');
    setErrorMsg('');

    // Determine correct WS port and host (8000 for backend)
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
    const wsUrl = `${protocol}//${host}:8000/api/containers/${container.id}/ws/stats`;

    let socket = null;
    try {
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsStatus('connected');
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.error) {
            setErrorMsg(data.message || 'Error streaming metrics');
            startPolling();
            return;
          }
          processMetricData(data);
        } catch (err) {
          console.error('Failed to parse stats JSON:', err);
        }
      };

      socket.onerror = (err) => {
        console.warn('WebSocket error, falling back to HTTP polling:', err);
        startPolling();
      };

      socket.onclose = () => {
        if (isOpen) {
          startPolling();
        }
      };
    } catch (err) {
      console.warn('Failed to initiate WebSocket, switching to polling:', err);
      startPolling();
    }

    return () => {
      if (socket) {
        socket.close();
      }
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [isOpen, container]);

  if (!isOpen || !container) return null;

  const getStatusBadge = () => {
    switch (wsStatus) {
      case 'connected':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '12px',
            background: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#34d399',
            fontSize: '0.75rem',
            fontWeight: 600
          }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#34d399',
              boxShadow: '0 0 8px #34d399',
              animation: 'pulse 1.5s infinite ease-in-out'
            }} />
            LIVE WEBSOCKET
          </span>
        );
      case 'polling':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '12px',
            background: 'rgba(56, 189, 248, 0.15)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            color: '#38bdf8',
            fontSize: '0.75rem',
            fontWeight: 600
          }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#38bdf8',
              boxShadow: '0 0 8px #38bdf8',
              animation: 'pulse 1.5s infinite ease-in-out'
            }} />
            HTTP POLLING
          </span>
        );
      case 'connecting':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '12px',
            background: 'rgba(245, 158, 11, 0.15)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            color: '#fbbf24',
            fontSize: '0.75rem',
            fontWeight: 600
          }}>
            <RefreshCw size={12} style={{ animation: 'spin 1s linear infinite' }} />
            Connecting...
          </span>
        );
      case 'error':
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '12px',
            background: 'rgba(244, 63, 94, 0.15)',
            border: '1px solid rgba(244, 63, 94, 0.3)',
            color: '#fb7185',
            fontSize: '0.75rem',
            fontWeight: 600
          }}>
            <AlertTriangle size={12} />
            Error
          </span>
        );
      default:
        return (
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: '12px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            color: 'var(--text-muted)',
            fontSize: '0.75rem',
            fontWeight: 600
          }}>
            Offline
          </span>
        );
    }
  };

  // Custom Chart Tooltip
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{
          background: 'rgba(14, 19, 31, 0.92)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          borderRadius: '8px',
          padding: '10px 14px',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
          fontSize: '0.8rem',
          color: '#ffffff'
        }}>
          <p style={{ fontWeight: 600, marginBottom: '6px', color: 'var(--accent-cyan)' }}>{label}</p>
          {payload.map((entry, index) => (
            <div key={`item-${index}`} style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '3px 0' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: entry.color }} />
              <span style={{ color: 'var(--text-secondary)' }}>{entry.name}:</span>
              <span style={{ fontWeight: 600 }}>{entry.value}{entry.unit || ''}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1500,
      background: 'rgba(5, 7, 12, 0.75)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      animation: 'fadeIn 0.25s ease'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '1050px',
        maxHeight: '92vh',
        borderRadius: '20px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 30px rgba(56, 189, 248, 0.15)',
        border: '1px solid rgba(255, 255, 255, 0.12)'
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 28px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(14, 19, 31, 0.8), rgba(20, 27, 45, 0.8))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(168, 85, 247, 0.2))',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Activity size={22} color="var(--accent-cyan)" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {container.name}
                </h3>
                {getStatusBadge()}
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }} className="font-mono">
                ID: {container.id} &bull; Image: {container.image}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(244, 63, 94, 0.2)';
              e.currentTarget.style.color = '#fb7185';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
              e.currentTarget.style.color = 'var(--text-secondary)';
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{
          padding: '24px 28px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px'
        }}>
          {errorMsg && (
            <div style={{
              padding: '14px 18px',
              borderRadius: '12px',
              background: 'rgba(244, 63, 94, 0.12)',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              color: '#fb7185',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <AlertTriangle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Quick Metrics Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '14px'
          }}>
            {/* 1. CPU */}
            <div className="glass-panel" style={{ padding: '16px 18px', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  CPU Utilization
                </span>
                <Cpu size={18} color="var(--accent-cyan)" />
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                {currentMetrics ? `${currentMetrics.cpu_percent}%` : '--'}
              </div>
              <div style={{ marginTop: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', height: '5px', overflow: 'hidden' }}>
                <div style={{
                  width: `${Math.min(currentMetrics?.cpu_percent || 0, 100)}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #38bdf8, #818cf8)',
                  transition: 'width 0.4s ease'
                }} />
              </div>
            </div>

            {/* 2. Memory */}
            <div className="glass-panel" style={{ padding: '16px 18px', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Memory Usage
                </span>
                <Server size={18} color="var(--accent-purple)" />
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                {currentMetrics ? `${currentMetrics.memory_percent}%` : '--'}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {currentMetrics ? `${formatBytes(currentMetrics.memory_usage)} / ${formatBytes(currentMetrics.memory_limit)}` : 'Loading...'}
              </p>
            </div>

            {/* 3. Network RX / TX */}
            <div className="glass-panel" style={{ padding: '16px 18px', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Network I/O
                </span>
                <Wifi size={18} color="#34d399" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>RX: </span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#34d399', fontFamily: 'monospace' }}>
                    {currentMetrics ? formatBytes(currentMetrics.network_rx_bytes) : '--'}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>TX: </span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#60a5fa', fontFamily: 'monospace' }}>
                    {currentMetrics ? formatBytes(currentMetrics.network_tx_bytes) : '--'}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '6px' }}>Total Interface Traffic</p>
            </div>

            {/* 4. Disk I/O */}
            <div className="glass-panel" style={{ padding: '16px 18px', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Disk I/O
                </span>
                <HardDrive size={18} color="#fbbf24" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Read: </span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#fbbf24', fontFamily: 'monospace' }}>
                    {currentMetrics ? formatBytes(currentMetrics.disk_read_bytes) : '--'}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Write: </span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f472b6', fontFamily: 'monospace' }}>
                    {currentMetrics ? formatBytes(currentMetrics.disk_write_bytes) : '--'}
                  </span>
                </div>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '6px' }}>Block I/O Operations</p>
            </div>

            {/* 5. PIDs & Restart Count */}
            <div className="glass-panel" style={{ padding: '16px 18px', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  PIDs & Restarts
                </span>
                <RotateCcw size={18} color="#c084fc" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>PIDs: </span>
                  <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                    {currentMetrics?.pids ?? '--'}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Restarts: </span>
                  <span style={{ fontSize: '1.2rem', fontWeight: 800, color: '#c084fc', fontFamily: 'monospace' }}>
                    {currentMetrics?.restart_count ?? '0'}
                  </span>
                </div>
              </div>
            </div>

            {/* 6. Uptime */}
            <div className="glass-panel" style={{ padding: '16px 18px', borderRadius: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Container Uptime
                </span>
                <Clock size={18} color="var(--accent-cyan)" />
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-cyan)', fontFamily: 'monospace' }}>
                {currentMetrics ? currentMetrics.uptime : '--'}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>State: {container.state}</p>
            </div>
          </div>

          {/* Charts Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Realtime CPU & Memory Graph */}
            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Zap size={18} color="var(--accent-cyan)" />
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    CPU & Memory Utilization History (%)
                  </h4>
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Rolling buffer (Last {history.length}s)
                </span>
              </div>

              <div style={{ width: '100%', height: '240px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cpuGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="memGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#a855f7" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#a855f7" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.06)" />
                    <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={11} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} domain={[0, 100]} tickLine={false} unit="%" />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '0.8rem', paddingTop: '10px' }} />
                    <Area
                      type="monotone"
                      dataKey="cpu"
                      name="CPU Usage"
                      unit="%"
                      stroke="#38bdf8"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#cpuGradient)"
                    />
                    <Area
                      type="monotone"
                      dataKey="memory"
                      name="Memory Usage"
                      unit="%"
                      stroke="#a855f7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#memGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Network Throughput Graph */}
            <div className="glass-panel" style={{ padding: '20px', borderRadius: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Wifi size={18} color="#34d399" />
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Network Traffic (KB)
                  </h4>
                </div>
              </div>

              <div style={{ width: '100%', height: '180px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.06)" />
                    <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={11} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} tickLine={false} unit=" KB" />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: '0.8rem', paddingTop: '8px' }} />
                    <Line type="monotone" dataKey="rxKb" name="Network RX" unit=" KB" stroke="#34d399" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="txKb" name="Network TX" unit=" KB" stroke="#60a5fa" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.98); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.15); }
        }
      `}</style>
    </div>
  );
}
