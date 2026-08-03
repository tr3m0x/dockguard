import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Search, Download, Copy, Play, Pause, Trash2, Sliders, AlertTriangle } from 'lucide-react';

export default function ContainerLogsModal({ container, isOpen, onClose }) {
  const [logs, setLogs] = useState([]); // Array of { stream, message, timestamp }
  const [streamFilter, setStreamFilter] = useState('all'); // 'all' | 'stdout' | 'stderr'
  const [searchQuery, setSearchQuery] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [tailCount, setTailCount] = useState(400);
  const [status, setStatus] = useState('disconnected'); // 'connecting' | 'connected' | 'disconnected'
  const [errorMsg, setErrorMsg] = useState('');

  const socketRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const logsBufferRef = useRef([]); // Hold logs received while paused

  // Helper: ANSI to styled HTML parser
  const parseAnsiColors = (text) => {
    if (!text) return '';
    let escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const ansiRegex = /\x1B\[([0-9;]*)[mK]/g;
    let result = '';
    let lastIndex = 0;
    let match;

    const getStyles = (codeStr) => {
      const codes = codeStr.split(';').map(Number);
      const styles = {};
      for (const code of codes) {
        if (code === 0) {
          styles.color = null;
          styles.fontWeight = null;
          styles.background = null;
          styles.textDecoration = null;
        } else if (code === 1) {
          styles.fontWeight = 'bold';
        } else if (code === 4) {
          styles.textDecoration = 'underline';
        } else if (code >= 30 && code <= 37) {
          const colors = [
            '#0f172a', // black
            '#f87171', // red
            '#4ade80', // green
            '#fbbf24', // yellow
            '#60a5fa', // blue
            '#c084fc', // magenta
            '#22d3ee', // cyan
            '#f8fafc'  // white
          ];
          styles.color = colors[code - 30];
        } else if (code >= 90 && code <= 97) {
          const brightColors = [
            '#64748b', // bright black
            '#f87171', // bright red
            '#4ade80', // bright green
            '#fbbf24', // bright yellow
            '#60a5fa', // bright blue
            '#c084fc', // bright magenta
            '#22d3ee', // bright cyan
            '#ffffff'  // bright white
          ];
          styles.color = brightColors[code - 90];
        } else if (code >= 40 && code <= 47) {
          const bgColors = [
            '#0f172a', '#ef4444', '#22c55e', '#eab308',
            '#3b82f6', '#a855f7', '#06b6d4', '#f8fafc'
          ];
          styles.background = bgColors[code - 40];
        }
      }
      return styles;
    };

    const styleToCss = (style) => {
      let css = '';
      if (style.color) css += `color:${style.color};`;
      if (style.fontWeight) css += `font-weight:${style.fontWeight};`;
      if (style.background) css += `background-color:${style.background};`;
      if (style.textDecoration) css += `text-decoration:${style.textDecoration};`;
      return css;
    };

    let activeStyle = {};

    while ((match = ansiRegex.exec(escaped)) !== null) {
      const part = escaped.substring(lastIndex, match.index);
      if (part) {
        const css = styleToCss(activeStyle);
        result += css ? `<span style="${css}">${part}</span>` : part;
      }
      const codes = match[1];
      const newStyles = getStyles(codes);
      if (codes === '0' || codes === '') {
        activeStyle = {};
      } else {
        activeStyle = { ...activeStyle, ...newStyles };
      }
      lastIndex = ansiRegex.lastIndex;
    }

    const rest = escaped.substring(lastIndex);
    if (rest) {
      const css = styleToCss(activeStyle);
      result += css ? `<span style="${css}">${rest}</span>` : rest;
    }

    return result;
  };

  const connectLogSocket = () => {
    if (!container) return;

    if (socketRef.current) {
      socketRef.current.close();
    }

    setLogs([]);
    logsBufferRef.current = [];
    setStatus('connecting');
    setErrorMsg('');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
    const wsUrl = `${protocol}//${host}:8000/api/containers/${container.id}/ws/logs?tail=${tailCount}&follow=true`;

    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setStatus('connected');
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.error) {
          setErrorMsg(data.message || 'Error fetching logs');
          return;
        }

        const logFrame = {
          stream: data.stream || 'stdout',
          message: data.message,
          timestamp: data.timestamp
        };

        if (isPaused) {
          logsBufferRef.current.push(logFrame);
        } else {
          setLogs((prev) => {
            const updated = [...prev, logFrame];
            // Enforce log buffer limit to avoid DOM performance bottleneck
            if (updated.length > 2000) {
              return updated.slice(updated.length - 2000);
            }
            return updated;
          });
        }
      } catch (err) {
        console.error('Failed to parse log WS frame:', err);
      }
    };

    socket.onerror = () => {
      setStatus('disconnected');
      setErrorMsg('Failed to connect to backend logs stream.');
    };

    socket.onclose = () => {
      setStatus('disconnected');
    };
  };

  useEffect(() => {
    if (isOpen && container) {
      connectLogSocket();
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [isOpen, container, tailCount]);

  // Handle auto-scroll logic
  useEffect(() => {
    if (autoScroll && scrollContainerRef.current && !isPaused) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll, isPaused]);

  // Handle logs buffering when resuming
  const togglePause = () => {
    if (isPaused) {
      // Resume: append all buffered logs
      setLogs((prev) => {
        const updated = [...prev, ...logsBufferRef.current];
        logsBufferRef.current = [];
        if (updated.length > 2000) {
          return updated.slice(updated.length - 2000);
        }
        return updated;
      });
    }
    setIsPaused(!isPaused);
  };

  // Filter and search computation
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchesStream = streamFilter === 'all' || log.stream === streamFilter;
      const matchesSearch =
        !searchQuery ||
        log.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (log.timestamp && log.timestamp.includes(searchQuery));
      return matchesStream && matchesSearch;
    });
  }, [logs, streamFilter, searchQuery]);

  const handleCopy = () => {
    const text = filteredLogs.map((l) => `[${l.timestamp || ''}] [${l.stream.toUpperCase()}] ${l.message}`).join('');
    navigator.clipboard.writeText(text);
  };

  const handleDownload = () => {
    const text = filteredLogs.map((l) => `[${l.timestamp || ''}] [${l.stream.toUpperCase()}] ${l.message}`).join('');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${container.name}_logs.log`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleClear = () => {
    setLogs([]);
    logsBufferRef.current = [];
  };

  if (!isOpen || !container) return null;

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
        maxWidth: '1200px',
        height: '88vh',
        borderRadius: '20px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.6), 0 0 30px rgba(56, 189, 248, 0.15)',
        border: '1px solid rgba(255, 255, 255, 0.12)'
      }}>
        {/* Header toolbar */}
        <div style={{
          padding: '18px 28px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          background: 'linear-gradient(135deg, rgba(14, 19, 31, 0.8), rgba(20, 27, 45, 0.8))'
        }}>
          {/* Main Info */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(16, 185, 129, 0.2))',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Sliders size={20} color="var(--accent-cyan)" />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {container.name} - Logs
                  </h3>
                  <span style={{
                    padding: '3px 8px',
                    borderRadius: '8px',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    background: status === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)',
                    color: status === 'connected' ? '#34d399' : '#fb7185',
                    border: `1px solid ${status === 'connected' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(244, 63, 94, 0.3)'}`
                  }}>
                    {status.toUpperCase()}
                  </span>
                </div>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }} className="font-mono">
                  ID: {container.id?.substring(0, 12)} &bull; State: {container.state}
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

          {/* Filter Controls Row */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px', justifyContent: 'space-between' }}>
            {/* Stream tabs */}
            <div style={{ display: 'flex', background: 'rgba(255, 255, 255, 0.05)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              {['all', 'stdout', 'stderr'].map((type) => (
                <button
                  key={type}
                  onClick={() => setStreamFilter(type)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: 'none',
                    background: streamFilter === type ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                    color: streamFilter === type ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                    fontWeight: 600,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    textTransform: 'uppercase',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {type}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative', flex: 1, maxWidth: '350px' }}>
              <input
                type="text"
                placeholder="Search within logs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 36px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  background: 'rgba(255, 255, 255, 0.04)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  outline: 'none',
                  transition: 'border 0.2s ease'
                }}
              />
              <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            </div>

            {/* Tail Count Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Initial lines:</span>
              <select
                value={tailCount}
                onChange={(e) => setTailCount(Number(e.target.value))}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'rgba(15, 23, 42, 0.8)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {[50, 100, 200, 500, 1000, 2000].map((count) => (
                  <option key={count} value={count}>{count}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Viewport logs terminal display */}
        <div
          ref={scrollContainerRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            background: '#06090e',
            padding: '20px 28px',
            fontFamily: 'monospace',
            fontSize: '0.85rem',
            lineHeight: '1.45',
            color: '#b1bac4',
            display: 'flex',
            flexDirection: 'column',
            gap: '3px'
          }}
        >
          {errorMsg && (
            <div style={{
              padding: '12px 16px',
              borderRadius: '10px',
              background: 'rgba(244, 63, 94, 0.12)',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              color: '#fb7185',
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '10px'
            }}>
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {filteredLogs.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No log messages matching current criteria.
            </div>
          ) : (
            filteredLogs.map((log, idx) => {
              const formattedTime = log.timestamp
                ? new Date(log.timestamp).toLocaleTimeString([], { hour12: false })
                : '';
              const isStderr = log.stream === 'stderr';

              return (
                <div key={idx} style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '12px',
                  wordBreak: 'break-all',
                  padding: '2px 0'
                }}>
                  {/* Timestamp */}
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0, userSelect: 'none' }}>
                    {formattedTime}
                  </span>
                  {/* Stream Indicator tag */}
                  <span style={{
                    width: '45px',
                    flexShrink: 0,
                    textAlign: 'center',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    borderRadius: '4px',
                    padding: '1px 3px',
                    background: isStderr ? 'rgba(244, 63, 94, 0.15)' : 'rgba(56, 189, 248, 0.15)',
                    color: isStderr ? '#fb7185' : '#38bdf8',
                    border: `1px solid ${isStderr ? 'rgba(244, 63, 94, 0.25)' : 'rgba(56, 189, 248, 0.25)'}`,
                    textTransform: 'uppercase',
                    userSelect: 'none'
                  }}>
                    {log.stream}
                  </span>
                  {/* Message body */}
                  <span
                    style={{ whiteSpace: 'pre-wrap', flex: 1 }}
                    dangerouslySetInnerHTML={{ __html: parseAnsiColors(log.message) }}
                  />
                </div>
              );
            })
          )}
        </div>

        {/* Footer controls bar */}
        <div style={{
          padding: '16px 28px',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(14, 19, 31, 0.8), rgba(20, 27, 45, 0.8))'
        }}>
          {/* Status/Pause Indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              onClick={togglePause}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: '8px',
                background: isPaused ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                border: `1px solid ${isPaused ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                color: isPaused ? '#34d399' : '#fbbf24',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
              {isPaused ? 'Resume stream' : 'Pause stream'}
            </button>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                style={{
                  cursor: 'pointer',
                  width: '15px',
                  height: '15px',
                  accentColor: 'var(--accent-cyan)'
                }}
              />
              Auto-scroll to bottom
            </label>
          </div>

          {/* Download, Copy, Clear actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={handleClear}
              title="Clear screen buffer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '8px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
            >
              <Trash2 size={14} />
              Clear
            </button>

            <button
              onClick={handleCopy}
              title="Copy filtered logs"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                borderRadius: '8px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
            >
              <Copy size={14} />
              Copy Logs
            </button>

            <button
              onClick={handleDownload}
              title="Download full log file"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                background: 'rgba(56, 189, 248, 0.15)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: '#38bdf8',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.25)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.15)'}
            >
              <Download size={14} />
              Download
            </button>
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
