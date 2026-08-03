import React, { useState } from 'react';
import { Box, Copy, Check, Globe, Layers, ArrowRight, Play, Square, Trash2, Loader2, CheckCircle2, AlertCircle, X, Plus, Activity, Terminal, FileText } from 'lucide-react';
import SkeletonLoader from './SkeletonLoader';
import CreateContainerModal from './CreateContainerModal';
import ContainerMetricsModal from './ContainerMetricsModal';
import ContainerTerminalModal from './ContainerTerminalModal';
import ContainerLogsModal from './ContainerLogsModal';
import { startContainer, stopContainer, batchStartContainers, batchStopContainers, removeContainer, batchRemoveContainers } from '../services/api';

export default function ContainersView({ containers, images = [], isLoading, searchTerm, onCopyId, copiedId, onRefresh }) {
  const [filterState, setFilterState] = useState('all');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [actionLoadingIds, setActionLoadingIds] = useState(new Set());
  const [batchLoading, setBatchLoading] = useState(null); // 'start' | 'stop' | 'remove' | null
  const [notifications, setNotifications] = useState([]); // [{id, type, message}]
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedMetricsContainer, setSelectedMetricsContainer] = useState(null);
  const [selectedTerminalContainer, setSelectedTerminalContainer] = useState(null);
  const [selectedLogsContainer, setSelectedLogsContainer] = useState(null);

  if (isLoading) {
    return (
      <div className="glass-panel" style={{ padding: '20px' }}>
        <SkeletonLoader rows={6} />
      </div>
    );
  }

  // Notification helpers
  const addNotification = (type, message) => {
    const id = Date.now() + Math.random();
    setNotifications((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  };

  const removeNotification = (nid) => {
    setNotifications((prev) => prev.filter((n) => n.id !== nid));
  };

  // Filter containers by state & search term
  const filtered = (containers || []).filter((c) => {
    const matchesFilter =
      filterState === 'all'
        ? true
        : filterState === 'running'
        ? c.state === 'running'
        : c.state !== 'running';

    const query = (searchTerm || '').toLowerCase();
    const matchesSearch =
      c.name.toLowerCase().includes(query) ||
      c.image.toLowerCase().includes(query) ||
      c.id.toLowerCase().includes(query) ||
      c.short_id.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  const getStatusBadgeClass = (state) => {
    switch (state?.toLowerCase()) {
      case 'running':
        return 'badge-running';
      case 'exited':
      case 'stopped':
      case 'dead':
        return 'badge-exited';
      case 'paused':
        return 'badge-paused';
      default:
        return 'badge-neutral';
    }
  };

  // Selection handlers
  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((c) => c.id)));
    }
  };

  const isAllSelected = filtered.length > 0 && selectedIds.size === filtered.length;

  // Single container actions
  const handleStart = async (containerId) => {
    setActionLoadingIds((prev) => new Set(prev).add(containerId));
    try {
      const result = await startContainer(containerId);
      if (result.status === 'success') {
        addNotification('success', result.message);
      } else {
        addNotification('error', result.message);
      }
      if (onRefresh) onRefresh();
    } catch (err) {
      const msg = err.response?.data?.detail?.message || err.message || 'Failed to start container.';
      addNotification('error', msg);
    } finally {
      setActionLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(containerId);
        return next;
      });
    }
  };

  const handleStop = async (containerId) => {
    setActionLoadingIds((prev) => new Set(prev).add(containerId));
    try {
      const result = await stopContainer(containerId);
      if (result.status === 'success') {
        addNotification('success', result.message);
      } else {
        addNotification('error', result.message);
      }
      if (onRefresh) onRefresh();
    } catch (err) {
      const msg = err.response?.data?.detail?.message || err.message || 'Failed to stop container.';
      addNotification('error', msg);
    } finally {
      setActionLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(containerId);
        return next;
      });
    }
  };

  const handleRemove = async (containerId) => {
    setActionLoadingIds((prev) => new Set(prev).add(containerId));
    try {
      const result = await removeContainer(containerId);
      if (result.status === 'success') {
        addNotification('success', result.message);
      } else {
        addNotification('error', result.message);
      }
      if (onRefresh) onRefresh();
    } catch (err) {
      const msg = err.response?.data?.detail?.message || err.message || 'Failed to remove container.';
      addNotification('error', msg);
    } finally {
      setActionLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(containerId);
        return next;
      });
    }
  };

  // Batch actions
  const handleBatchStart = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBatchLoading('start');
    try {
      const result = await batchStartContainers(ids);
      if (result.successful.length > 0) {
        addNotification('success', `Started ${result.successful.length} of ${result.total} container(s).`);
      }
      if (result.failed.length > 0) {
        result.failed.forEach((f) => {
          addNotification('error', `Container ${f.id.substring(0, 12)}: ${f.error}`);
        });
      }
      setSelectedIds(new Set());
      if (onRefresh) onRefresh();
    } catch (err) {
      addNotification('error', err.message || 'Batch start failed.');
    } finally {
      setBatchLoading(null);
    }
  };

  const handleBatchStop = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBatchLoading('stop');
    try {
      const result = await batchStopContainers(ids);
      if (result.successful.length > 0) {
        addNotification('success', `Stopped ${result.successful.length} of ${result.total} container(s).`);
      }
      if (result.failed.length > 0) {
        result.failed.forEach((f) => {
          addNotification('error', `Container ${f.id.substring(0, 12)}: ${f.error}`);
        });
      }
      setSelectedIds(new Set());
      if (onRefresh) onRefresh();
    } catch (err) {
      addNotification('error', err.message || 'Batch stop failed.');
    } finally {
      setBatchLoading(null);
    }
  };

  const handleBatchRemove = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBatchLoading('remove');
    try {
      const result = await batchRemoveContainers(ids);
      if (result.successful.length > 0) {
        addNotification('success', `Removed ${result.successful.length} of ${result.total} container(s).`);
      }
      if (result.failed.length > 0) {
        result.failed.forEach((f) => {
          addNotification('error', `Container ${f.id.substring(0, 12)}: ${f.error}`);
        });
      }
      setSelectedIds(new Set());
      if (onRefresh) onRefresh();
    } catch (err) {
      addNotification('error', err.message || 'Batch remove failed.');
    } finally {
      setBatchLoading(null);
    }
  };

  // Checkbox style helper
  const checkboxStyle = (checked) => ({
    width: '18px',
    height: '18px',
    borderRadius: '4px',
    border: checked ? '2px solid var(--accent-cyan)' : '2px solid rgba(255, 255, 255, 0.2)',
    background: checked ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.15s ease',
    flexShrink: 0
  });

  return (
    <>
      {/* Toast Notifications */}
      {notifications.length > 0 && (
        <div style={{
          position: 'fixed',
          top: '20px',
          right: '20px',
          zIndex: 2000,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          maxWidth: '420px'
        }}>
          {notifications.map((n) => (
            <div key={n.id} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              background: n.type === 'success'
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.9), rgba(16, 185, 129, 0.7))'
                : 'linear-gradient(135deg, rgba(244, 63, 94, 0.9), rgba(244, 63, 94, 0.7))',
              backdropFilter: 'blur(12px)',
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 500,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.3)',
              animation: 'slideIn 0.3s ease'
            }}>
              {n.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <span style={{ flex: 1 }}>{n.message}</span>
              <button onClick={() => removeNotification(n.id)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="glass-panel" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        {/* View Header & Filter Controls */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          background: 'rgba(14, 19, 31, 0.4)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Box size={20} color="var(--accent-cyan)" />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Containers ({filtered.length})
            </h3>
          </div>

          {/* Right Header Actions: Filter Pills & Create Container Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: '8px', background: 'rgba(10, 13, 20, 0.6)', padding: '4px', borderRadius: 'var(--radius-md)' }}>
              {['all', 'running', 'exited'].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterState(st)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    background: filterState === st ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                    color: filterState === st ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    fontWeight: filterState === st ? 600 : 500,
                    fontSize: '0.8rem',
                    textTransform: 'capitalize',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {st}
                </button>
              ))}
            </div>

            {/* Create Container Button */}
            <button
              onClick={() => setIsCreateModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(14, 165, 233, 0.2))',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: 'var(--accent-cyan)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: '0 0 12px rgba(56, 189, 248, 0.15)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.3)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(14, 165, 233, 0.2))'}
            >
              <Plus size={15} />
              <span>Create Container</span>
            </button>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.size > 0 && (
          <div style={{
            padding: '12px 24px',
            background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.08), rgba(168, 85, 247, 0.08))',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap'
          }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {selectedIds.size} container(s) selected
            </span>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                onClick={handleBatchStart}
                disabled={batchLoading !== null}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#34d399',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: batchLoading ? 'not-allowed' : 'pointer',
                  opacity: batchLoading ? 0.5 : 1
                }}
              >
                {batchLoading === 'start' ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Play size={14} />}
                Start Selected ({selectedIds.size})
              </button>
              <button
                onClick={handleBatchStop}
                disabled={batchLoading !== null}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  color: '#fbbf24',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: batchLoading ? 'not-allowed' : 'pointer',
                  opacity: batchLoading ? 0.5 : 1
                }}
              >
                {batchLoading === 'stop' ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Square size={14} />}
                Stop Selected ({selectedIds.size})
              </button>
              <button
                onClick={handleBatchRemove}
                disabled={batchLoading !== null}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(244, 63, 94, 0.15)',
                  border: '1px solid rgba(244, 63, 94, 0.3)',
                  color: '#fb7185',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: batchLoading ? 'not-allowed' : 'pointer',
                  opacity: batchLoading ? 0.5 : 1
                }}
              >
                {batchLoading === 'remove' ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Trash2 size={14} />}
                Remove Selected ({selectedIds.size})
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                style={{
                  padding: '7px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-muted)',
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Container Table */}
        {filtered.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Box size={40} style={{ opacity: 0.3, marginBottom: '12px' }} />
            <p style={{ fontSize: '0.95rem', fontWeight: 500 }}>No containers found</p>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {searchTerm ? `No match for "${searchTerm}"` : 'There are currently no Docker containers.'}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th style={{ width: '40px' }}>
                    <div onClick={toggleSelectAll} style={checkboxStyle(isAllSelected)}>
                      {isAllSelected && <Check size={12} color="var(--accent-cyan)" />}
                    </div>
                  </th>
                  <th>Status</th>
                  <th>Container Name</th>
                  <th>Image Tag</th>
                  <th>Container ID</th>
                  <th>Port Mappings</th>
                  <th>Status Detail</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const isCopied = copiedId === c.id;
                  const isSelected = selectedIds.has(c.id);
                  const isActionLoading = actionLoadingIds.has(c.id);
                  const isRunning = c.state === 'running';

                  return (
                    <tr key={c.id} style={{ background: isSelected ? 'rgba(56, 189, 248, 0.04)' : undefined }}>
                      {/* Checkbox */}
                      <td>
                        <div onClick={() => toggleSelect(c.id)} style={checkboxStyle(isSelected)}>
                          {isSelected && <Check size={12} color="var(--accent-cyan)" />}
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td>
                        <span className={`badge ${getStatusBadgeClass(c.state)}`}>
                          <span className={`status-dot ${isRunning ? 'status-dot-active' : 'status-dot-inactive'}`} />
                          {c.state}
                        </span>
                      </td>

                      {/* Container Name */}
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                          {c.name}
                        </div>
                      </td>

                      {/* Image Tag */}
                      <td>
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          background: 'rgba(255, 255, 255, 0.05)',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                          fontSize: '0.8rem'
                        }} className="font-mono">
                          <Layers size={12} color="var(--accent-purple)" />
                          <span>{c.image}</span>
                        </div>
                      </td>

                      {/* Container ID with Copy Button */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="font-mono" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {c.short_id}
                          </span>
                          <button
                            onClick={() => onCopyId(c.id)}
                            title="Copy Container ID"
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: isCopied ? 'var(--accent-emerald)' : 'var(--text-muted)',
                              cursor: 'pointer',
                              padding: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              transition: 'color 0.2s ease'
                            }}
                          >
                            {isCopied ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        </div>
                      </td>

                      {/* Port Mappings */}
                      <td>
                        {c.ports && c.ports.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {c.ports.map((p, idx) => (
                              <span key={idx} className="font-mono" style={{
                                fontSize: '0.75rem',
                                padding: '3px 8px',
                                borderRadius: '4px',
                                background: 'rgba(56, 189, 248, 0.08)',
                                border: '1px solid rgba(56, 189, 248, 0.2)',
                                color: 'var(--accent-cyan)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}>
                                <Globe size={11} />
                                {p.public_port ? `${p.public_ip || '0.0.0.0'}:${p.public_port}` : ''}
                                {p.public_port && <ArrowRight size={10} />}
                                {p.private_port}/{p.type}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No ports mapped</span>
                        )}
                      </td>

                      {/* Status detail string */}
                      <td>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {c.status}
                        </span>
                      </td>

                      {/* Row Actions */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          {isActionLoading ? (
                            <Loader2 size={16} color="var(--accent-cyan)" style={{ animation: 'spin 1s linear infinite' }} />
                          ) : (
                            <>
                              {/* Live Metrics Button */}
                              <button
                                onClick={() => setSelectedMetricsContainer(c)}
                                title="View Live Metrics & Stats"
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: 'rgba(56, 189, 248, 0.15)',
                                  color: 'var(--accent-cyan)',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.15s ease'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.3)'}
                                onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(56, 189, 248, 0.15)'}
                              >
                                <Activity size={14} />
                              </button>

                              {/* Terminal Shell Button */}
                              <button
                                onClick={() => setSelectedTerminalContainer(c)}
                                disabled={!isRunning}
                                title={!isRunning ? 'Start container to access shell' : 'Open Interactive Terminal Shell'}
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: !isRunning ? 'rgba(255, 255, 255, 0.03)' : 'rgba(16, 185, 129, 0.15)',
                                  color: !isRunning ? 'var(--text-muted)' : 'rgba(52, 211, 153, 1)',
                                  cursor: !isRunning ? 'not-allowed' : 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: !isRunning ? 0.4 : 1,
                                  transition: 'all 0.15s ease'
                                }}
                                onMouseEnter={(e) => {
                                  if (isRunning) e.currentTarget.style.background = 'rgba(16, 185, 129, 0.3)';
                                }}
                                onMouseLeave={(e) => {
                                  if (isRunning) e.currentTarget.style.background = 'rgba(16, 185, 129, 0.15)';
                                }}
                              >
                                <Terminal size={14} />
                              </button>

                              {/* Container Logs Button */}
                              <button
                                onClick={() => setSelectedLogsContainer(c)}
                                title="View Container Logs"
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: 'rgba(168, 85, 247, 0.15)',
                                  color: '#c084fc',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.15s ease'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(168, 85, 247, 0.3)'}
                                onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(168, 85, 247, 0.15)'}
                              >
                                <FileText size={14} />
                              </button>

                              {/* Start Button */}
                              <button
                                onClick={() => handleStart(c.id)}
                                disabled={isRunning}
                                title={isRunning ? 'Already running' : 'Start container'}
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: isRunning ? 'rgba(255, 255, 255, 0.03)' : 'rgba(16, 185, 129, 0.12)',
                                  color: isRunning ? 'var(--text-muted)' : '#34d399',
                                  cursor: isRunning ? 'not-allowed' : 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: isRunning ? 0.4 : 1,
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <Play size={14} />
                              </button>

                              {/* Stop Button */}
                              <button
                                onClick={() => handleStop(c.id)}
                                disabled={!isRunning}
                                title={!isRunning ? 'Not running' : 'Stop container'}
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: !isRunning ? 'rgba(255, 255, 255, 0.03)' : 'rgba(245, 158, 11, 0.12)',
                                  color: !isRunning ? 'var(--text-muted)' : '#fbbf24',
                                  cursor: !isRunning ? 'not-allowed' : 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: !isRunning ? 0.4 : 1,
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <Square size={14} />
                              </button>

                              {/* Remove Button */}
                              <button
                                onClick={() => handleRemove(c.id)}
                                disabled={isRunning}
                                title={isRunning ? 'Stop container before removing' : 'Remove container'}
                                style={{
                                  width: '30px',
                                  height: '30px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: isRunning ? 'rgba(255, 255, 255, 0.03)' : 'rgba(244, 63, 94, 0.12)',
                                  color: isRunning ? 'var(--text-muted)' : '#fb7185',
                                  cursor: isRunning ? 'not-allowed' : 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: isRunning ? 0.4 : 1,
                                  transition: 'all 0.15s ease'
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Container Modal */}
      <CreateContainerModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        images={images}
        onCreateSuccess={(res) => {
          addNotification('success', res.message || `Container '${res.name}' created successfully.`);
          if (onRefresh) onRefresh();
        }}
      />

      {/* Live Container Metrics Modal */}
      <ContainerMetricsModal
        container={selectedMetricsContainer}
        isOpen={!!selectedMetricsContainer}
        onClose={() => setSelectedMetricsContainer(null)}
      />

      {/* Interactive Container Shell Terminal Modal */}
      <ContainerTerminalModal
        container={selectedTerminalContainer}
        isOpen={!!selectedTerminalContainer}
        onClose={() => setSelectedTerminalContainer(null)}
      />

      {/* Container Logs Modal */}
      <ContainerLogsModal
        container={selectedLogsContainer}
        isOpen={!!selectedLogsContainer}
        onClose={() => setSelectedLogsContainer(null)}
      />

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes slideIn {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `}</style>
    </>
  );
}
