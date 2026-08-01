import React, { useState, useEffect } from 'react';
import { X, Box, Plus, Trash2, Loader2, AlertCircle, Layers, Globe, Key, Settings, Play } from 'lucide-react';
import { createContainer } from '../services/api';

export default function CreateContainerModal({ isOpen, onClose, images = [], onCreateSuccess }) {
  const [selectedImage, setSelectedImage] = useState('');
  const [customImage, setCustomImage] = useState('');
  const [useCustomImage, setUseCustomImage] = useState(false);
  const [containerName, setContainerName] = useState('');
  const [command, setCommand] = useState('');
  const [restartPolicy, setRestartPolicy] = useState('no');
  const [startImmediately, setStartImmediately] = useState(true);

  // Dynamic port mappings: [{ host_port: '', container_port: '', protocol: 'tcp' }]
  const [ports, setPorts] = useState([]);
  
  // Dynamic env variables: [{ key: '', value: '' }]
  const [environment, setEnvironment] = useState([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Populate default image selection when modal opens or images update
  useEffect(() => {
    if (isOpen) {
      setError(null);
      if (images && images.length > 0) {
        const firstTag = images[0].tags && images[0].tags.length > 0 ? images[0].tags[0] : `${images[0].repository}:${images[0].tag}`;
        setSelectedImage(firstTag);
        setUseCustomImage(false);
      } else {
        setUseCustomImage(true);
      }
    }
  }, [isOpen, images]);

  if (!isOpen) return null;

  // Handlers for dynamic Ports
  const addPort = () => {
    setPorts((prev) => [...prev, { host_port: '', container_port: '', protocol: 'tcp' }]);
  };

  const removePort = (index) => {
    setPorts((prev) => prev.filter((_, i) => i !== index));
  };

  const updatePort = (index, field, val) => {
    setPorts((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  // Handlers for dynamic Environment Variables
  const addEnv = () => {
    setEnvironment((prev) => [...prev, { key: '', value: '' }]);
  };

  const removeEnv = (index) => {
    setEnvironment((prev) => prev.filter((_, i) => i !== index));
  };

  const updateEnv = (index, field, val) => {
    setEnvironment((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  // Reset form
  const handleReset = () => {
    setContainerName('');
    setCommand('');
    setRestartPolicy('no');
    setStartImmediately(true);
    setPorts([]);
    setEnvironment([]);
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const imageToUse = useCustomImage ? customImage.trim() : selectedImage.trim();
    if (!imageToUse) {
      setError('Please select or specify a Docker image tag.');
      return;
    }

    // Filter valid ports
    const validPorts = ports
      .filter((p) => p.host_port.trim() && p.container_port.trim())
      .map((p) => ({
        host_port: p.host_port.trim(),
        container_port: p.container_port.trim(),
        protocol: p.protocol.toLowerCase()
      }));

    // Filter valid env vars
    const validEnv = environment
      .filter((e) => e.key.trim())
      .map((e) => ({
        key: e.key.trim(),
        value: e.value.trim()
      }));

    const payload = {
      image: imageToUse,
      name: containerName.trim() || undefined,
      command: command.trim() || undefined,
      restart_policy: restartPolicy,
      start_immediately: startImmediately,
      ports: validPorts,
      environment: validEnv
    };

    setIsSubmitting(true);
    try {
      const res = await createContainer(payload);
      handleReset();
      onClose();
      if (onCreateSuccess) onCreateSuccess(res);
    } catch (err) {
      const msg = err.response?.data?.detail?.message || err.message || 'Failed to create container.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 1500,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      background: 'rgba(5, 8, 15, 0.75)',
      backdropFilter: 'blur(8px)',
      animation: 'fadeIn 0.2s ease'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '680px',
        maxHeight: '90vh',
        overflowY: 'auto',
        background: 'linear-gradient(145deg, rgba(20, 26, 40, 0.95), rgba(12, 16, 26, 0.98))',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(56, 189, 248, 0.1)',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Modal Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(14, 19, 31, 0.5)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Box size={22} color="var(--accent-cyan)" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Create New Container
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: 'var(--radius-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
            onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Error Banner */}
          {error && (
            <div style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(244, 63, 94, 0.12)',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              color: '#fb7185',
              fontSize: '0.85rem'
            }}>
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Image Selection */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={14} color="var(--accent-purple)" />
                Docker Image <span style={{ color: '#fb7185' }}>*</span>
              </span>
              {images.length > 0 && (
                <button
                  type="button"
                  onClick={() => setUseCustomImage(!useCustomImage)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--accent-cyan)',
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    cursor: 'pointer'
                  }}
                >
                  {useCustomImage ? '← Select local image' : '+ Enter custom tag'}
                </button>
              )}
            </label>

            {!useCustomImage && images.length > 0 ? (
              <select
                value={selectedImage}
                onChange={(e) => setSelectedImage(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(10, 13, 20, 0.7)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '0.875rem',
                  outline: 'none'
                }}
              >
                {images.map((img) => {
                  const tagDisplay = img.tags && img.tags.length > 0 ? img.tags[0] : `${img.repository}:${img.tag}`;
                  return (
                    <option key={img.id} value={tagDisplay} style={{ background: '#0e131f' }}>
                      {tagDisplay} ({img.size_formatted})
                    </option>
                  );
                })}
              </select>
            ) : (
              <input
                type="text"
                placeholder="e.g. nginx:latest, redis:7-alpine, ubuntu:22.04"
                value={customImage}
                onChange={(e) => setCustomImage(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(10, 13, 20, 0.7)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '0.875rem',
                  outline: 'none'
                }}
              />
            )}
          </div>

          {/* Section 2: Basic Configuration */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            {/* Container Name */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Container Name <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. my-web-app"
                value={containerName}
                onChange={(e) => setContainerName(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(10, 13, 20, 0.7)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  outline: 'none'
                }}
              />
            </div>

            {/* Restart Policy */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Settings size={13} />
                Restart Policy
              </label>
              <select
                value={restartPolicy}
                onChange={(e) => setRestartPolicy(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(10, 13, 20, 0.7)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  outline: 'none'
                }}
              >
                <option value="no" style={{ background: '#0e131f' }}>No (Never restart)</option>
                <option value="always" style={{ background: '#0e131f' }}>Always</option>
                <option value="unless-stopped" style={{ background: '#0e131f' }}>Unless Stopped</option>
                <option value="on-failure" style={{ background: '#0e131f' }}>On Failure</option>
              </select>
            </div>
          </div>

          {/* Command Override */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Command / Entrypoint <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. nginx -g 'daemon off;'"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              className="font-mono"
              style={{
                padding: '9px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(10, 13, 20, 0.7)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                outline: 'none'
              }}
            />
          </div>

          {/* Section 3: Port Mappings */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Globe size={14} color="var(--accent-cyan)" />
                Port Mappings
              </label>
              <button
                type="button"
                onClick={addPort}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  color: 'var(--accent-cyan)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Plus size={12} /> Add Port
              </button>
            </div>

            {ports.length === 0 ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                No ports exposed. Click "+ Add Port" to publish container ports.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {ports.map((p, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Host Port (e.g. 8080)"
                      value={p.host_port}
                      onChange={(e) => updatePort(idx, 'host_port', e.target.value)}
                      className="font-mono"
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(10, 13, 20, 0.7)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem'
                      }}
                    />
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>➔</span>
                    <input
                      type="text"
                      placeholder="Container Port (e.g. 80)"
                      value={p.container_port}
                      onChange={(e) => updatePort(idx, 'container_port', e.target.value)}
                      className="font-mono"
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(10, 13, 20, 0.7)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem'
                      }}
                    />
                    <select
                      value={p.protocol}
                      onChange={(e) => updatePort(idx, 'protocol', e.target.value)}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(10, 13, 20, 0.7)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.8rem'
                      }}
                    >
                      <option value="tcp" style={{ background: '#0e131f' }}>TCP</option>
                      <option value="udp" style={{ background: '#0e131f' }}>UDP</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removePort(idx)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#fb7185',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 4: Environment Variables */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Key size={14} color="var(--accent-emerald)" />
                Environment Variables
              </label>
              <button
                type="button"
                onClick={addEnv}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  color: 'var(--accent-emerald)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Plus size={12} /> Add Variable
              </button>
            </div>

            {environment.length === 0 ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                No environment variables configured. Click "+ Add Variable" to inject env vars.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {environment.map((env, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="KEY (e.g. NODE_ENV)"
                      value={env.key}
                      onChange={(e) => updateEnv(idx, 'key', e.target.value)}
                      className="font-mono"
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(10, 13, 20, 0.7)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem'
                      }}
                    />
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>=</span>
                    <input
                      type="text"
                      placeholder="VALUE (e.g. production)"
                      value={env.value}
                      onChange={(e) => updateEnv(idx, 'value', e.target.value)}
                      className="font-mono"
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(10, 13, 20, 0.7)',
                        border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => removeEnv(idx)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#fb7185',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 5: Startup Toggle */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(10, 13, 20, 0.5)',
            border: '1px solid var(--border-color)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Play size={16} color="var(--accent-emerald)" />
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Start Immediately
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Start container execution right after creation
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={startImmediately}
              onChange={(e) => setStartImmediately(e.target.checked)}
              style={{
                width: '18px',
                height: '18px',
                accentColor: 'var(--accent-emerald)',
                cursor: 'pointer'
              }}
            />
          </div>

          {/* Modal Footer / Actions */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '12px',
            marginTop: '8px',
            paddingTop: '16px',
            borderTop: '1px solid var(--border-color)'
          }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 18px',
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
              disabled={isSubmitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 22px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(14, 165, 233, 0.25))',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                color: 'var(--accent-cyan)',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                opacity: isSubmitting ? 0.6 : 1,
                boxShadow: '0 0 16px rgba(56, 189, 248, 0.15)'
              }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Creating Container...</span>
                </>
              ) : (
                <>
                  <Plus size={16} />
                  <span>Create Container</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
