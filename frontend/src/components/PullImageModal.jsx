import React, { useState, useEffect, useRef } from 'react';
import { Download, X, Search, Star, Award, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { searchDockerHub, pullDockerImage } from '../services/api';

export default function PullImageModal({ isOpen, onClose, onPullSuccess }) {
  const [imageInput, setImageInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [isPulling, setIsPulling] = useState(false);
  const [pullStatus, setPullStatus] = useState(null); // { type: 'success'|'error', message: '' }

  const searchDebounceTimer = useRef(null);
  const modalRef = useRef(null);

  // Clear state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setImageInput('');
      setSuggestions([]);
      setPullStatus(null);
      setShowSuggestions(false);
    }
  }, [isOpen]);

  // Debounced search auto-suggestions while typing
  const handleInputChange = (e) => {
    const value = e.target.value;
    setImageInput(value);
    setPullStatus(null);

    if (searchDebounceTimer.current) {
      clearTimeout(searchDebounceTimer.current);
    }

    // Extract base repo without tag for search
    const cleanSearch = value.split(':')[0].trim();

    if (!cleanSearch || cleanSearch.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    setIsSearching(true);
    setShowSuggestions(true);

    searchDebounceTimer.current = setTimeout(async () => {
      try {
        const data = await searchDockerHub(cleanSearch);
        setSuggestions(data.results || []);
      } catch (err) {
        console.error('Auto-suggestion search error:', err);
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  };

  const handleSelectSuggestion = (repoName) => {
    // Preserve tag if user already typed one, else append :latest
    const currentTag = imageInput.includes(':') ? imageInput.split(':')[1] : 'latest';
    setImageInput(`${repoName}:${currentTag || 'latest'}`);
    setShowSuggestions(false);
  };

  const handlePullSubmit = async (e) => {
    e.preventDefault();
    if (!imageInput || !imageInput.trim()) return;

    setIsPulling(true);
    setPullStatus(null);
    setShowSuggestions(false);

    try {
      const result = await pullDockerImage(imageInput.trim());
      setPullStatus({
        type: 'success',
        message: result.message || `Successfully pulled ${result.image}`
      });
      if (onPullSuccess) {
        setTimeout(() => {
          onPullSuccess();
        }, 1200);
      }
    } catch (err) {
      console.error('Pull image error:', err);
      const errMsg = err.response?.data?.detail?.message || err.response?.data?.message || err.message || 'Failed to pull image.';
      setPullStatus({
        type: 'error',
        message: errMsg
      });
    } finally {
      setIsPulling(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(5, 8, 15, 0.75)',
      backdropFilter: 'blur(10px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '20px'
    }}>
      <div
        ref={modalRef}
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '560px',
          borderRadius: 'var(--radius-lg)',
          padding: '28px',
          background: 'linear-gradient(135deg, rgba(18, 24, 36, 0.95), rgba(14, 19, 31, 0.98))',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          position: 'relative'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'rgba(168, 85, 247, 0.15)',
              border: '1px solid rgba(168, 85, 247, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Download size={20} color="var(--accent-purple)" />
            </div>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Pull Docker Image
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Search Docker Hub or type image tags (e.g. <span style={{ color: 'var(--accent-cyan)' }}>nginx:latest</span>)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isPulling}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Status Notification Banner */}
        {pullStatus && (
          <div style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            marginBottom: '18px',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: pullStatus.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)',
            border: pullStatus.type === 'success' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(244, 63, 94, 0.3)',
            color: pullStatus.type === 'success' ? '#34d399' : '#fb7185'
          }}>
            {pullStatus.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{pullStatus.message}</span>
          </div>
        )}

        {/* Input Form with Auto-Suggestions */}
        <form onSubmit={handlePullSubmit} style={{ position: 'relative' }}>
          <label style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '8px' }}>
            Image Specification
          </label>
          <div style={{ position: 'relative' }}>
            <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="e.g. nginx, redis:alpine, ubuntu:22.04"
              value={imageInput}
              onChange={handleInputChange}
              onFocus={() => { if (suggestions.length > 0) setShowSuggestions(true); }}
              disabled={isPulling}
              style={{
                width: '100%',
                padding: '12px 40px 12px 42px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(10, 13, 20, 0.8)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                fontFamily: 'var(--font-mono)',
                outline: 'none'
              }}
            />
            {isSearching && (
              <Loader2 size={16} color="var(--accent-purple)" style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', animation: 'spin 1s linear infinite' }} />
            )}
          </div>

          {/* Auto Suggestions Dropdown Menu */}
          {showSuggestions && suggestions.length > 0 && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: '6px',
              background: 'rgba(14, 19, 31, 0.98)',
              backdropFilter: 'blur(16px)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 'var(--radius-md)',
              maxHeight: '240px',
              overflowY: 'auto',
              zIndex: 100,
              boxShadow: '0 12px 32px rgba(0,0,0,0.5)'
            }}>
              <div style={{ padding: '8px 12px', fontSize: '0.725rem', fontWeight: 600, color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Docker Hub Search Suggestions (Cached)
              </div>
              {suggestions.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => handleSelectSuggestion(item.name)}
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.04)',
                    cursor: 'pointer',
                    transition: 'background 0.15s ease'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(168, 85, 247, 0.12)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.875rem' }} className="font-mono">
                        {item.name}
                      </span>
                      {item.is_official && (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          background: 'rgba(245, 158, 11, 0.15)',
                          border: '1px solid rgba(245, 158, 11, 0.3)',
                          color: '#fbbf24',
                          fontSize: '0.68rem',
                          fontWeight: 700
                        }}>
                          <Award size={10} />
                          OFFICIAL
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <Star size={12} color="#f59e0b" fill="#f59e0b" />
                      <span>{item.star_count}</span>
                    </div>
                  </div>
                  {item.description && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.description}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Modal Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isPulling}
              style={{
                padding: '10px 18px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                fontSize: '0.85rem',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPulling || !imageInput.trim()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 22px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, var(--accent-purple), #7e22ce)',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 600,
                border: 'none',
                cursor: (isPulling || !imageInput.trim()) ? 'not-allowed' : 'pointer',
                boxShadow: '0 0 16px rgba(168, 85, 247, 0.3)',
                opacity: (isPulling || !imageInput.trim()) ? 0.6 : 1
              }}
            >
              {isPulling ? (
                <>
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Pulling Image Layers...</span>
                </>
              ) : (
                <>
                  <Download size={16} />
                  <span>Pull Image</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
