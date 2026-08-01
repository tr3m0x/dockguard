import React from 'react';

export default function SkeletonLoader({ rows = 5 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div className="skeleton" style={{ width: '40px', height: '24px' }} />
          <div className="skeleton" style={{ width: '140px', height: '20px' }} />
          <div className="skeleton" style={{ width: '180px', height: '20px' }} />
          <div className="skeleton" style={{ flex: 1, height: '20px' }} />
          <div className="skeleton" style={{ width: '100px', height: '20px' }} />
        </div>
      ))}
    </div>
  );
}
