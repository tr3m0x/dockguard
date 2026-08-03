import React, { useState, useEffect, useRef } from 'react';
import { X, Terminal as TerminalIcon, RefreshCw, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

export default function ContainerTerminalModal({ container, isOpen, onClose }) {
  const [status, setStatus] = useState('disconnected'); // 'connecting' | 'connected' | 'disconnected' | 'error'
  const [activeShell, setActiveShell] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const terminalRef = useRef(null);
  const xtermInstanceRef = useRef(null);
  const fitAddonRef = useRef(null);
  const socketRef = useRef(null);

  const initTerminalSession = () => {
    if (!container || !terminalRef.current) return;

    // Clean up previous socket & xterm if any
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    if (xtermInstanceRef.current) {
      xtermInstanceRef.current.dispose();
      xtermInstanceRef.current = null;
    }

    setStatus('connecting');
    setErrorMsg('');

    // Create Xterm instance with custom DockGuard dark glass theme
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: 14,
      lineHeight: 1.2,
      theme: {
        background: '#0a0d14',
        foreground: '#e2e8f0',
        cursor: '#38bdf8',
        cursorAccent: '#0a0d14',
        selectionBackground: 'rgba(56, 189, 248, 0.3)',
        black: '#0f172a',
        red: '#f43f5e',
        green: '#10b981',
        yellow: '#f59e0b',
        blue: '#3b82f6',
        magenta: '#a855f7',
        cyan: '#06b6d4',
        white: '#f8fafc',
        brightBlack: '#475569',
        brightRed: '#fb7185',
        brightGreen: '#34d399',
        brightYellow: '#fbbf24',
        brightBlue: '#60a5fa',
        brightMagenta: '#c084fc',
        brightCyan: '#38bdf8',
        brightWhite: '#ffffff'
      }
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);

    term.open(terminalRef.current);
    fitAddon.fit();

    xtermInstanceRef.current = term;
    fitAddonRef.current = fitAddon;

    term.writeln('\x1b[36m[*] Initializing interactive terminal session...\x1b[0m');

    // Build WebSocket URL
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname || 'localhost';
    const cols = term.cols || 80;
    const rows = term.rows || 24;
    const wsUrl = `${protocol}//${host}:8000/api/containers/${container.id}/ws/terminal?cols=${cols}&rows=${rows}`;

    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      // Socket connected
    };

    socket.onmessage = (event) => {
      try {
        const msg = event.data;
        if (typeof msg === 'string' && msg.startsWith('{') && msg.includes('"type"')) {
          const parsed = JSON.parse(msg);
          if (parsed.type === 'connected') {
            setStatus('connected');
            setActiveShell(parsed.shell || '/bin/sh');
            term.writeln(`\x1b[32m[+] Connected to ${container.name} via ${parsed.shell}\x1b[0m\r\n`);
            return;
          }
          if (parsed.type === 'error') {
            setStatus('error');
            setErrorMsg(parsed.message || 'Terminal error');
            term.writeln(`\r\n\x1b[31m[-] Error: ${parsed.message}\x1b[0m\r\n`);
            return;
          }
        }
        // Write stdout data chunk directly to Xterm
        term.write(msg);
      } catch (err) {
        term.write(event.data);
      }
    };

    // Stdin user typing handler
    term.onData((data) => {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(data);
      }
    });

    socket.onerror = (err) => {
      setStatus('error');
      setErrorMsg('WebSocket connection error.');
      term.writeln('\r\n\x1b[31m[-] Terminal connection failed.\x1b[0m\r\n');
    };

    socket.onclose = () => {
      setStatus('disconnected');
      term.writeln('\r\n\x1b[33m[*] Terminal session closed.\x1b[0m\r\n');
    };
  };

  useEffect(() => {
    if (isOpen && container) {
      // Delay initialization slightly so DOM modal container ref is mounted
      const timer = setTimeout(() => {
        initTerminalSession();
      }, 100);

      const handleResize = () => {
        if (fitAddonRef.current && xtermInstanceRef.current && socketRef.current?.readyState === WebSocket.OPEN) {
          fitAddonRef.current.fit();
          const cols = xtermInstanceRef.current.cols;
          const rows = xtermInstanceRef.current.rows;
          socketRef.current.send(JSON.stringify({ type: 'resize', cols, rows }));
        }
      };

      window.addEventListener('resize', handleResize);

      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', handleResize);
        if (socketRef.current) {
          socketRef.current.close();
          socketRef.current = null;
        }
        if (xtermInstanceRef.current) {
          xtermInstanceRef.current.dispose();
          xtermInstanceRef.current = null;
        }
      };
    }
  }, [isOpen, container]);

  if (!isOpen || !container) return null;

  const handleClear = () => {
    if (xtermInstanceRef.current) {
      xtermInstanceRef.current.clear();
    }
  };

  const handleReconnect = () => {
    initTerminalSession();
  };

  const getStatusBadge = () => {
    switch (status) {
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
            ATTACHED ({activeShell || 'TTY'})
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
            Attaching TTY...
          </span>
        );
      case 'error':
      case 'disconnected':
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
            {status === 'error' ? 'Error' : 'Disconnected'}
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1500,
      background: 'rgba(5, 7, 12, 0.8)',
      backdropFilter: 'blur(14px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      animation: 'fadeIn 0.2s ease'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '1100px',
        height: '85vh',
        borderRadius: '20px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 35px rgba(56, 189, 248, 0.2)',
        border: '1px solid rgba(255, 255, 255, 0.15)',
        background: '#0a0d14'
      }}>
        {/* Terminal Window Header */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.95))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(16, 185, 129, 0.25))',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <TerminalIcon size={20} color="var(--accent-cyan)" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#f8fafc' }}>
                  {container.name}
                </h3>
                {getStatusBadge()}
              </div>
              <p style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }} className="font-mono">
                Container ID: {container.short_id || container.id?.substring(0, 12)}
              </p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={handleClear}
              title="Clear Terminal Screen"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#94a3b8',
                fontSize: '0.8rem',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.12)';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                e.currentTarget.style.color = '#94a3b8';
              }}
            >
              <Trash2 size={14} />
              Clear
            </button>

            <button
              onClick={handleReconnect}
              title="Reconnect Terminal Session"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                background: 'rgba(56, 189, 248, 0.15)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: '#38bdf8',
                fontSize: '0.8rem',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.25)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.15)'}
            >
              <RefreshCw size={14} />
              Reconnect
            </button>

            <button
              onClick={onClose}
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#94a3b8',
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
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                e.currentTarget.style.color = '#94a3b8';
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Terminal Screen Viewport */}
        <div style={{
          flex: 1,
          padding: '16px 20px',
          background: '#0a0d14',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div ref={terminalRef} style={{ width: '100%', height: '100%' }} />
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
        .xterm {
          padding: 6px;
          height: 100%;
        }
        .xterm-viewport {
          border-radius: 8px;
        }
      `}</style>
    </div>
  );
}
