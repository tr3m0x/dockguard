import React, { useState } from 'react';
import { HardDrive, Copy, Check, Calendar, Tag, Download, Trash2, Loader2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import SkeletonLoader from './SkeletonLoader';
import PullImageModal from './PullImageModal';
import { removeImage, batchRemoveImages } from '../services/api';

export default function ImagesView({ images, isLoading, searchTerm, onCopyId, copiedId, onRefresh }) {
  const [isPullModalOpen, setIsPullModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [actionLoadingIds, setActionLoadingIds] = useState(new Set());
  const [batchLoading, setBatchLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);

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

  const dismissNotification = (nid) => {
    setNotifications((prev) => prev.filter((n) => n.id !== nid));
  };

  // Filter images by search term
  const filtered = (images || []).filter((img) => {
    const query = (searchTerm || '').toLowerCase();
    return (
      img.repository.toLowerCase().includes(query) ||
      img.tag.toLowerCase().includes(query) ||
      img.id.toLowerCase().includes(query) ||
      img.short_id.toLowerCase().includes(query) ||
      (img.tags || []).some((t) => t.toLowerCase().includes(query))
    );
  });

  const formatDate = (isoString) => {
    if (!isoString) return 'Unknown';
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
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
      setSelectedIds(new Set(filtered.map((img) => img.id)));
    }
  };

  const isAllSelected = filtered.length > 0 && selectedIds.size === filtered.length;

  // Single image remove
  const handleRemoveImage = async (imageId) => {
    setActionLoadingIds((prev) => new Set(prev).add(imageId));
    try {
      const result = await removeImage(imageId);
      if (result.status === 'success') {
        addNotification('success', result.message);
      } else {
        addNotification('error', result.message);
      }
      if (onRefresh) onRefresh();
    } catch (err) {
      const msg = err.response?.data?.detail?.message || err.message || 'Failed to remove image.';
      addNotification('error', msg);
    } finally {
      setActionLoadingIds((prev) => {
        const next = new Set(prev);
        next.delete(imageId);
        return next;
      });
    }
  };

  // Batch remove images
  const handleBatchRemove = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBatchLoading(true);
    try {
      const result = await batchRemoveImages(ids);
      if (result.successful.length > 0) {
        addNotification('success', `Removed ${result.successful.length} of ${result.total} image(s).`);
      }
      if (result.failed.length > 0) {
        result.failed.forEach((f) => {
          addNotification('error', `Image ${f.id.substring(0, 16)}: ${f.error}`);
        });
      }
      setSelectedIds(new Set());
      if (onRefresh) onRefresh();
    } catch (err) {
      addNotification('error', err.message || 'Batch remove failed.');
    } finally {
      setBatchLoading(false);
    }
  };

  // Checkbox style helper
  const checkboxStyle = (checked) => ({
    width: '18px',
    height: '18px',
    borderRadius: '4px',
    border: checked ? '2px solid var(--accent-purple)' : '2px solid rgba(255, 255, 255, 0.2)',
    background: checked ? 'rgba(168, 85, 247, 0.2)' : 'transparent',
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
              <button onClick={() => dismissNotification(n.id)} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="glass-panel" style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        {/* View Header */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(14, 19, 31, 0.4)',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <HardDrive size={20} color="var(--accent-purple)" />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Docker Images ({filtered.length})
            </h3>
          </div>

          {/* Pull New Image Action Button */}
          <button
            onClick={() => setIsPullModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.2), rgba(126, 34, 206, 0.2))',
              border: '1px solid rgba(168, 85, 247, 0.35)',
              color: '#c084fc',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: '0 0 12px rgba(168, 85, 247, 0.15)'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(168, 85, 247, 0.3)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'linear-gradient(135deg, rgba(168, 85, 247, 0.2), rgba(126, 34, 206, 0.2))'}
          >
            <Download size={15} />
            <span>Pull New Image</span>
          </button>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.size > 0 && (
          <div style={{
            padding: '12px 24px',
            background: 'linear-gradient(90deg, rgba(168, 85, 247, 0.08), rgba(244, 63, 94, 0.08))',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap'
          }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {selectedIds.size} image(s) selected
            </span>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={handleBatchRemove}
                disabled={batchLoading}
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
                {batchLoading ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Trash2 size={14} />}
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

        {/* Image Table */}
        {filtered.length === 0 ? (
          <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <HardDrive size={40} style={{ opacity: 0.3, marginBottom: '12px' }} />
            <p style={{ fontSize: '0.95rem', fontWeight: 500 }}>No Docker images found</p>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {searchTerm ? `No match for "${searchTerm}"` : 'There are currently no local Docker images.'}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th style={{ width: '40px' }}>
                    <div onClick={toggleSelectAll} style={checkboxStyle(isAllSelected)}>
                      {isAllSelected && <Check size={12} color="var(--accent-purple)" />}
                    </div>
                  </th>
                  <th>Repository</th>
                  <th>Tag</th>
                  <th>Image ID</th>
                  <th>Size</th>
                  <th>Created Date</th>
                  <th>Tags Count</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((img) => {
                  const isCopied = copiedId === img.id;
                  const isSelected = selectedIds.has(img.id);
                  const isActionLoading = actionLoadingIds.has(img.id);

                  return (
                    <tr key={img.id} style={{ background: isSelected ? 'rgba(168, 85, 247, 0.04)' : undefined }}>
                      {/* Checkbox */}
                      <td>
                        <div onClick={() => toggleSelect(img.id)} style={checkboxStyle(isSelected)}>
                          {isSelected && <Check size={12} color="var(--accent-purple)" />}
                        </div>
                      </td>

                      {/* Repository */}
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Tag size={15} color="var(--accent-purple)" />
                          <span>{img.repository}</span>
                        </div>
                      </td>

                      {/* Tag Pill */}
                      <td>
                        <span className="font-mono" style={{
                          display: 'inline-block',
                          padding: '3px 10px',
                          borderRadius: '12px',
                          background: img.tag === 'latest' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(255, 255, 255, 0.06)',
                          border: img.tag === 'latest' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(255, 255, 255, 0.1)',
                          color: img.tag === 'latest' ? '#c084fc' : 'var(--text-secondary)',
                          fontSize: '0.78rem',
                          fontWeight: 600
                        }}>
                          {img.tag}
                        </span>
                      </td>

                      {/* Image ID */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="font-mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {img.short_id}
                          </span>
                          <button
                            onClick={() => onCopyId(img.id)}
                            title="Copy Image ID"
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

                      {/* Size */}
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--accent-cyan)', fontSize: '0.875rem' }} className="font-mono">
                          {img.size_formatted}
                        </div>
                      </td>

                      {/* Created Date */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <Calendar size={13} />
                          <span>{formatDate(img.created)}</span>
                        </div>
                      </td>

                      {/* Tags Count */}
                      <td>
                        <span style={{
                          fontSize: '0.75rem',
                          padding: '2px 8px',
                          borderRadius: '10px',
                          background: 'rgba(255, 255, 255, 0.05)',
                          color: 'var(--text-muted)'
                        }}>
                          {img.tags ? img.tags.length : 0} tag(s)
                        </span>
                      </td>

                      {/* Row Actions */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          {isActionLoading ? (
                            <Loader2 size={16} color="var(--accent-purple)" style={{ animation: 'spin 1s linear infinite' }} />
                          ) : (
                            <button
                              onClick={() => handleRemoveImage(img.id)}
                              title="Remove image"
                              style={{
                                width: '30px',
                                height: '30px',
                                borderRadius: '6px',
                                border: 'none',
                                background: 'rgba(244, 63, 94, 0.12)',
                                color: '#fb7185',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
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

      {/* Pull Image Modal Component */}
      <PullImageModal
        isOpen={isPullModalOpen}
        onClose={() => setIsPullModalOpen(false)}
        onPullSuccess={() => {
          if (onRefresh) onRefresh();
        }}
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
