import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import StatsOverview from './components/StatsOverview';
import ContainersView from './components/ContainersView';
import ImagesView from './components/ImagesView';
import SecurityView from './components/SecurityView';
import DaemonErrorAlert from './components/DaemonErrorAlert';
import { fetchContainers, fetchImages, fetchSystemInfo } from './services/api';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [containers, setContainers] = useState([]);
  const [images, setImages] = useState([]);
  const [systemInfo, setSystemInfo] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      // Fetch system info, containers, and images concurrently
      const [sysRes, containersRes, imagesRes] = await Promise.allSettled([
        fetchSystemInfo(),
        fetchContainers(),
        fetchImages()
      ]);

      if (sysRes.status === 'fulfilled') {
        setSystemInfo(sysRes.value);
        if (!sysRes.value.docker_connected) {
          setError(sysRes.value.error || 'Docker daemon is disconnected.');
        }
      }

      if (containersRes.status === 'fulfilled') {
        setContainers(containersRes.value.containers || []);
      } else if (containersRes.reason?.response?.data?.message) {
        setError(containersRes.reason.response.data.message);
      }

      if (imagesRes.status === 'fulfilled') {
        setImages(imagesRes.value.images || []);
      } else if (imagesRes.reason?.response?.data?.message) {
        setError(imagesRes.reason.response.data.message);
      }
    } catch (err) {
      console.error('API Error:', err);
      const msg = err.response?.data?.message || err.message || 'Unable to communicate with backend server.';
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-refresh interval (every 10 seconds)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadData(false);
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadData]);

  // Copy ID helper
  const handleCopyId = (id) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        systemInfo={systemInfo}
      />

      {/* Main Content Workspace */}
      <main style={{
        marginLeft: '260px',
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0
      }}>
        {/* Top Header */}
        <Header
          activeTab={activeTab}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          onRefresh={() => loadData(true)}
          isRefreshing={isRefreshing}
          autoRefresh={autoRefresh}
          setAutoRefresh={setAutoRefresh}
        />

        {/* Content Container */}
        <div style={{ padding: '28px 32px', flex: 1 }}>
          {/* Error Banner when Docker Daemon is Unreachable */}
          {error && (
            <DaemonErrorAlert
              error={error}
              onRetry={() => loadData(true)}
            />
          )}

          {/* High Level Stats Overview */}
          <StatsOverview
            systemInfo={systemInfo}
            onSelectTab={setActiveTab}
          />

          {/* Main View Router */}
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
              <ContainersView
                containers={containers}
                images={images}
                isLoading={isLoading}
                searchTerm={searchTerm}
                onCopyId={handleCopyId}
                copiedId={copiedId}
                onRefresh={() => loadData(false)}
              />
              <ImagesView
                images={images}
                isLoading={isLoading}
                searchTerm={searchTerm}
                onCopyId={handleCopyId}
                copiedId={copiedId}
                onRefresh={() => loadData(false)}
              />
            </div>
          )}

          {activeTab === 'containers' && (
            <ContainersView
              containers={containers}
              images={images}
              isLoading={isLoading}
              searchTerm={searchTerm}
              onCopyId={handleCopyId}
              copiedId={copiedId}
              onRefresh={() => loadData(false)}
            />
          )}

          {activeTab === 'images' && (
            <ImagesView
              images={images}
              isLoading={isLoading}
              searchTerm={searchTerm}
              onCopyId={handleCopyId}
              copiedId={copiedId}
              onRefresh={() => loadData(false)}
            />
          )}

          {activeTab === 'security' && (
            <SecurityView
              containers={containers}
              images={images}
              isLoading={isLoading}
              onRefresh={() => loadData(false)}
            />
          )}
        </div>
      </main>
    </div>
  );
}
