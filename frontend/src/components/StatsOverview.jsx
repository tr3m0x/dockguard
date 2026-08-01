import React from 'react';
import { Box, PlayCircle, StopCircle, HardDrive, Database } from 'lucide-react';

export default function StatsOverview({ systemInfo, onSelectTab }) {
  const stats = [
    {
      title: 'Total Containers',
      value: systemInfo?.containers_total ?? 0,
      subtext: 'All local environments',
      icon: Box,
      color: 'var(--accent-cyan)',
      bgColor: 'rgba(56, 189, 248, 0.1)',
      borderColor: 'rgba(56, 189, 248, 0.25)',
      tabTarget: 'containers'
    },
    {
      title: 'Running Containers',
      value: systemInfo?.containers_running ?? 0,
      subtext: 'Active runtime processes',
      icon: PlayCircle,
      color: 'var(--accent-emerald)',
      bgColor: 'rgba(16, 185, 129, 0.1)',
      borderColor: 'rgba(16, 185, 129, 0.25)',
      tabTarget: 'containers'
    },
    {
      title: 'Stopped Containers',
      value: systemInfo?.containers_stopped ?? 0,
      subtext: 'Exited or paused states',
      icon: StopCircle,
      color: 'var(--accent-rose)',
      bgColor: 'rgba(244, 63, 94, 0.1)',
      borderColor: 'rgba(244, 63, 94, 0.25)',
      tabTarget: 'containers'
    },
    {
      title: 'Local Images',
      value: systemInfo?.images_count ?? 0,
      subtext: 'Available repo tags',
      icon: HardDrive,
      color: 'var(--accent-purple)',
      bgColor: 'rgba(168, 85, 247, 0.1)',
      borderColor: 'rgba(168, 85, 247, 0.25)',
      tabTarget: 'images'
    },
    {
      title: 'Total Disk Storage',
      value: systemInfo?.total_image_size_formatted ?? '0 B',
      subtext: 'Virtual image layer size',
      icon: Database,
      color: 'var(--accent-blue)',
      bgColor: 'rgba(59, 130, 246, 0.1)',
      borderColor: 'rgba(59, 130, 246, 0.25)',
      tabTarget: 'images'
    }
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
      gap: '16px',
      marginBottom: '28px'
    }}>
      {stats.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div
            key={idx}
            className="glass-panel"
            onClick={() => stat.tabTarget && onSelectTab(stat.tabTarget)}
            style={{
              padding: '20px',
              cursor: 'pointer',
              borderColor: stat.borderColor,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                {stat.title}
              </span>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: stat.bgColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Icon size={18} color={stat.color} />
              </div>
            </div>

            <div>
              <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                {stat.value}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {stat.subtext}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
