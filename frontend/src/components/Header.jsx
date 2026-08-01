import React from 'react';
import { RefreshCw, Search, Clock, CheckCircle2 } from 'lucide-react';

export default function Header({ 
  activeTab, 
  searchTerm, 
  setSearchTerm, 
  onRefresh, 
  isRefreshing, 
  autoRefresh, 
  setAutoRefresh,
  lastUpdated 
}) {
  const titles = {
    overview: { title: 'Security Dashboard', desc: 'System overview & Docker daemon status' },
    containers: { title: 'Container Management', desc: 'Monitor active & inactive Docker container instances' },
    images: { title: 'Image Repository', desc: 'Manage local Docker images and storage footprints' },
  };

  const current = titles[activeTab] || titles.overview;

  return (
    <header style={{
      display: 'flex',
      alignItems: 'center',
      justifySpaceBetween: 'space-between',
      padding: '20px 32px',
      borderBottom: '1px solid var(--border-color)',
      background: 'rgba(10, 13, 20, 0.4)',
      backdropFilter: 'blur(12px)',
      gap: '20px',
      flexWrap: 'wrap'
    }}>
      <div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
          {current.title}
        </h2>
        <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
          {current.desc}
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
        {/* Search Input */}
        <div style={{ position: 'relative', width: '260px' }}>
          <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            placeholder="Search containers, images, tags..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(18, 24, 36, 0.8)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              outline: 'none',
              transition: 'all 0.2s ease'
            }}
            onFocus={(e) => e.target.style.borderColor = 'var(--accent-cyan)'}
            onBlur={(e) => e.target.style.borderColor = 'var(--border-color)'}
          />
        </div>

        {/* Auto Refresh Toggle */}
        <button
          onClick={() => setAutoRefresh(!autoRefresh)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            background: autoRefresh ? 'rgba(56, 189, 248, 0.12)' : 'rgba(255, 255, 255, 0.04)',
            border: autoRefresh ? '1px solid var(--accent-cyan-glow)' : '1px solid var(--border-color)',
            color: autoRefresh ? 'var(--accent-cyan)' : 'var(--text-muted)',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer'
          }}
        >
          <Clock size={14} />
          <span>Auto 10s</span>
          {autoRefresh && <CheckCircle2 size={12} color="var(--accent-cyan)" />}
        </button>

        {/* Manual Refresh Button */}
        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(59, 130, 246, 0.2))',
            border: '1px solid var(--accent-cyan-glow)',
            color: 'var(--accent-cyan)',
            fontWeight: 600,
            fontSize: '0.85rem',
            cursor: isRefreshing ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease'
          }}
        >
          <RefreshCw size={15} style={{ animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }} />
          <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
        </button>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </header>
  );
}
