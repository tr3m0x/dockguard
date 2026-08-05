import React, { useState, useEffect } from 'react';
import { AlertCircle, Shield, Lock, Network, AlertTriangle, TrendingDown } from 'lucide-react';
import SkeletonLoader from './SkeletonLoader';
import { fetchSecurityData } from '../services/api';

export default function SecurityView({ isLoading, containers, onRefresh }) {
  const [securityData, setSecurityData] = useState(null);
  const [localLoading, setLocalLoading] = useState(isLoading);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadSecurityData = async () => {
      setLocalLoading(true);
      setError(null);
      try {
        const data = await fetchSecurityData();
        setSecurityData(data);
      } catch (err) {
        console.error('Failed to fetch security data:', err);
        setError(err.message || 'Failed to load security data');
        // Fallback to computed data from containers
        setSecurityData(computeSecurityData(containers));
      } finally {
        setLocalLoading(false);
      }
    };

    loadSecurityData();
  }, [containers]);

  const computeSecurityData = (containerList = []) => {
    const totalContainers = containerList.length;
    const privilegedContainers = containerList.filter(c => c.privileged || false).length;
    const rootRunningContainers = containerList.filter(c => {
      const user = c.user || '';
      return user === 'root' || user === '0' || user === '';
    }).length;
    const dockerSocketMounted = containerList.filter(c => {
      const mounts = c.mounts || [];
      return mounts.some(m => m.includes('docker.sock'));
    }).length;

    // Calculate security score: Lower score = higher risk
    let score = 100;
    score -= privilegedContainers * 5;
    score -= rootRunningContainers * 3;
    score -= dockerSocketMounted * 8;
    score = Math.max(0, Math.min(100, score));

    const highRiskContainers = containerList.filter(c => {
      let riskScore = 0;
      if (c.privileged) riskScore += 50;
      if (c.user === 'root' || c.user === '' || c.user === '0') riskScore += 30;
      if ((c.mounts || []).some(m => m.includes('docker.sock'))) riskScore += 40;
      return riskScore >= 50;
    }).length;

    return {
      total_containers: totalContainers,
      running_as_root: rootRunningContainers,
      privileged_containers: privilegedContainers,
      docker_socket_mounted: dockerSocketMounted,
      latest_cves: 0, // Placeholder - will be updated with Trivy integration
      high_risk_containers: highRiskContainers,
      security_score: score,
      timestamp: new Date().toISOString()
    };
  };

  const data = securityData || computeSecurityData(containers);
  const loading = localLoading || isLoading;

  if (loading) {
    return (
      <div className="glass-panel" style={{ padding: '20px' }}>
        <SkeletonLoader rows={8} />
      </div>
    );
  }

  const securityMetrics = [
    {
      label: 'Containers',
      value: data.total_containers,
      icon: Shield,
      color: '#94a3b8',
      bgColor: 'rgba(148, 163, 184, 0.1)'
    },
    {
      label: 'Running as root',
      value: data.running_as_root,
      icon: AlertTriangle,
      color: '#f87171',
      bgColor: 'rgba(248, 113, 113, 0.1)',
      warning: data.running_as_root > 0
    },
    {
      label: 'Privileged',
      value: data.privileged_containers,
      icon: Lock,
      color: '#fbbf24',
      bgColor: 'rgba(251, 191, 36, 0.1)',
      warning: data.privileged_containers > 0
    },
    {
      label: 'Docker socket mounted',
      value: data.docker_socket_mounted,
      icon: Network,
      color: '#60a5fa',
      bgColor: 'rgba(96, 165, 250, 0.1)',
      warning: data.docker_socket_mounted > 0
    },
    {
      label: 'Latest CVEs',
      value: data.latest_cves,
      icon: AlertCircle,
      color: '#f87171',
      bgColor: 'rgba(248, 113, 113, 0.1)',
      warning: data.latest_cves > 0
    },
    {
      label: 'High Risk Containers',
      value: data.high_risk_containers,
      icon: AlertTriangle,
      color: '#f87171',
      bgColor: 'rgba(248, 113, 113, 0.1)',
      warning: data.high_risk_containers > 0
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Security Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '12px'
      }}>
        <div>
          <h2 style={{
            fontSize: '1.875rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: '4px'
          }}>Security Dashboard</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Container and image security analysis
          </p>
        </div>
        <button
          onClick={onRefresh}
          style={{
            padding: '8px 16px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)',
            background: 'transparent',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            fontSize: '0.875rem',
            fontWeight: 500,
            transition: 'all 0.2s ease'
          }}
          onMouseEnter={(e) => {
            e.target.style.background = 'rgba(148, 163, 184, 0.1)';
          }}
          onMouseLeave={(e) => {
            e.target.style.background = 'transparent';
          }}
        >
          Refresh
        </button>
      </div>

      {/* Security Score Card */}
      <div
        className="glass-panel"
        style={{
          padding: '32px',
          textAlign: 'center',
          background: `linear-gradient(135deg, rgba(148, 163, 184, 0.1) 0%, rgba(96, 165, 250, 0.05) 100%)`,
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-color)'
        }}
      >
        <div style={{ marginBottom: '16px' }}>
          <Shield
            size={48}
            style={{
              color: '#60a5fa',
              margin: '0 auto',
              display: 'block'
            }}
          />
        </div>
        <h3 style={{
          fontSize: '0.875rem',
          color: 'var(--text-secondary)',
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
          fontWeight: 600,
          marginBottom: '8px'
        }}>Security Score</h3>
        <div style={{
          fontSize: '3.5rem',
          fontWeight: 700,
          color: data.security_score >= 70 ? '#4ade80' : data.security_score >= 50 ? '#fbbf24' : '#f87171',
          marginBottom: '8px'
        }}>
          {data.security_score} <span style={{ fontSize: '1.5rem' }}>/100</span>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          {data.security_score >= 70 ? '✓ Good security posture' : data.security_score >= 50 ? '⚠ Needs attention' : '✗ Critical issues detected'}
        </p>
      </div>

      {/* Security Overview Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '16px'
        }}
      >
        {securityMetrics.map((metric, idx) => {
          const Icon = metric.icon;
          return (
            <div
              key={idx}
              className="glass-panel"
              style={{
                padding: '20px',
                background: metric.bgColor,
                borderRadius: 'var(--radius-md)',
                border: metric.warning ? `1px solid ${metric.color}` : '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                transition: 'all 0.2s ease',
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.borderColor = metric.color;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.borderColor = metric.warning ? metric.color : 'var(--border-color)';
              }}
            >
              <div>
                <p style={{
                  color: 'var(--text-secondary)',
                  fontSize: '0.875rem',
                  marginBottom: '8px',
                  textTransform: 'capitalize',
                  fontWeight: 500
                }}>
                  {metric.label}
                </p>
                <p style={{
                  fontSize: '2rem',
                  fontWeight: 700,
                  color: metric.warning ? metric.color : 'var(--text-primary)'
                }}>
                  {metric.value}
                </p>
              </div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '64px',
                height: '64px',
                borderRadius: '12px',
                background: `${metric.color}20`
              }}>
                <Icon size={28} color={metric.color} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Analysis Section */}
      <div
        className="glass-panel"
        style={{
          padding: '24px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)',
          background: 'rgba(14, 19, 31, 0.5)'
        }}
      >
        <h3 style={{
          fontSize: '1.125rem',
          fontWeight: 700,
          marginBottom: '16px',
          color: 'var(--text-primary)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <AlertCircle size={20} color="#60a5fa" />
          Security Findings
        </h3>

        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          {data.privileged_containers > 0 && (
            <div style={{
              padding: '12px',
              background: 'rgba(251, 191, 36, 0.1)',
              borderLeft: '4px solid #fbbf24',
              borderRadius: '4px'
            }}>
              <p style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                Privileged Containers Detected
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.813rem' }}>
                {data.privileged_containers} container{data.privileged_containers !== 1 ? 's are' : ' is'} running with elevated privileges. This can pose significant security risks.
              </p>
            </div>
          )}

          {data.running_as_root > 0 && (
            <div style={{
              padding: '12px',
              background: 'rgba(248, 113, 113, 0.1)',
              borderLeft: '4px solid #f87171',
              borderRadius: '4px'
            }}>
              <p style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                Root Execution Risk
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.813rem' }}>
                {data.running_as_root} container{data.running_as_root !== 1 ? 's are' : ' is'} running as the root user. Consider using non-root users for better security.
              </p>
            </div>
          )}

          {data.docker_socket_mounted > 0 && (
            <div style={{
              padding: '12px',
              background: 'rgba(248, 113, 113, 0.1)',
              borderLeft: '4px solid #f87171',
              borderRadius: '4px'
            }}>
              <p style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                Docker Socket Exposure
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.813rem' }}>
                {data.docker_socket_mounted} container{data.docker_socket_mounted !== 1 ? 's have' : ' has'} access to the Docker socket. This is a critical security risk.
              </p>
            </div>
          )}

          {data.latest_cves > 0 && (
            <div style={{
              padding: '12px',
              background: 'rgba(248, 113, 113, 0.1)',
              borderLeft: '4px solid #f87171',
              borderRadius: '4px'
            }}>
              <p style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                Known Vulnerabilities
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.813rem' }}>
                {data.latest_cves} recent CVE{data.latest_cves !== 1 ? 's have' : ' has'} been detected. Trivy integration coming soon for detailed analysis.
              </p>
            </div>
          )}

          {data.high_risk_containers > 0 && (
            <div style={{
              padding: '12px',
              background: 'rgba(248, 113, 113, 0.1)',
              borderLeft: '4px solid #f87171',
              borderRadius: '4px'
            }}>
              <p style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                High Risk Containers
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.813rem' }}>
                {data.high_risk_containers} container{data.high_risk_containers !== 1 ? 's have' : ' has'} been flagged as high risk based on security configurations.
              </p>
            </div>
          )}

          {data.privileged_containers === 0 && 
           data.running_as_root === 0 && 
           data.docker_socket_mounted === 0 && 
           data.latest_cves === 0 && 
           data.high_risk_containers === 0 && (
            <div style={{
              padding: '12px',
              background: 'rgba(74, 222, 128, 0.1)',
              borderLeft: '4px solid #4ade80',
              borderRadius: '4px'
            }}>
              <p style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.875rem', marginBottom: '4px' }}>
                ✓ No Security Issues Detected
              </p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.813rem' }}>
                Your container security configuration looks good. Keep monitoring for any changes.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Info Note */}
      <div style={{
        padding: '12px 16px',
        background: 'rgba(96, 165, 250, 0.1)',
        borderLeft: '4px solid #60a5fa',
        borderRadius: '4px',
        fontSize: '0.813rem',
        color: 'var(--text-secondary)'
      }}>
        <p>
          <strong>Trivy Integration:</strong> Advanced vulnerability scanning and detailed CVE analysis will be available soon. Currently showing placeholder data for CVEs.
        </p>
      </div>
    </div>
  );
}
