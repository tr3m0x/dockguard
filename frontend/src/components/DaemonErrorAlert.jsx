import React from 'react';
import { AlertTriangle, RefreshCw, Terminal, CheckCircle2 } from 'lucide-react';

export default function DaemonErrorAlert({ error, onRetry }) {
  const errorMessage = typeof error === 'string' ? error : error?.message || 'Docker daemon is unreachable at /var/run/docker.sock';

  return (
    <div className="glass-panel" style={{
      padding: '24px',
      borderRadius: 'var(--radius-lg)',
      borderColor: 'rgba(244, 63, 94, 0.4)',
      background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.08), rgba(18, 24, 36, 0.9))',
      marginBottom: '28px'
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
        <div style={{
          width: '44px',
          height: '44px',
          borderRadius: '12px',
          background: 'rgba(244, 63, 94, 0.18)',
          border: '1px solid rgba(244, 63, 94, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}>
          <AlertTriangle size={24} color="#f43f5e" />
        </div>

        <div style={{ flex: 1 }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fda4af', marginBottom: '4px' }}>
            Docker Daemon Connection Failed (HTTP 503)
          </h3>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            {errorMessage}
          </p>

          <div style={{
            background: 'rgba(10, 13, 20, 0.6)',
            padding: '14px 18px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
            fontSize: '0.825rem',
            fontFamily: 'var(--font-mono)',
            color: '#cbd5e1',
            marginBottom: '18px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-cyan)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
              <Terminal size={15} />
              <span>Recommended Troubleshooting Steps:</span>
            </div>
            <div style={{ margin: '4px 0' }}>1. Verify Docker Engine service is running: <span style={{ color: '#38bdf8' }}>sudo systemctl status docker</span></div>
            <div style={{ margin: '4px 0' }}>2. Start Docker service if stopped: <span style={{ color: '#38bdf8' }}>sudo systemctl start docker</span></div>
            <div style={{ margin: '4px 0' }}>3. Ensure current user has permission to socket: <span style={{ color: '#38bdf8' }}>sudo usermod -aG docker $USER</span></div>
          </div>

          <button
            onClick={onRetry}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(135deg, #f43f5e, #e11d48)',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: '0.85rem',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 0 16px var(--accent-rose-glow)'
            }}
          >
            <RefreshCw size={15} />
            <span>Retry Docker Daemon Connection</span>
          </button>
        </div>
      </div>
    </div>
  );
}
