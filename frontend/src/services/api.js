import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // 2 minute timeout for long image pulls
  headers: {
    'Content-Type': 'application/json',
  },
});

export const fetchContainers = async () => {
  const response = await apiClient.get('/containers');
  return response.data;
};

export const fetchImages = async () => {
  const response = await apiClient.get('/images');
  return response.data;
};

export const fetchSystemInfo = async () => {
  const response = await apiClient.get('/system/info');
  return response.data;
};

export const searchDockerHub = async (query) => {
  if (!query || !query.trim()) return { query, results: [] };
  const response = await apiClient.get('/images/search', {
    params: { q: query.trim() }
  });
  return response.data;
};

export const pullDockerImage = async (imageName) => {
  const response = await apiClient.post('/images/pull', {
    image: imageName
  });
  return response.data;
};

export const startContainer = async (containerId) => {
  const response = await apiClient.post(`/containers/${containerId}/start`);
  return response.data;
};

export const stopContainer = async (containerId) => {
  const response = await apiClient.post(`/containers/${containerId}/stop`);
  return response.data;
};

export const batchStartContainers = async (containerIds) => {
  const response = await apiClient.post('/containers/batch/start', {
    container_ids: containerIds
  });
  return response.data;
};

export const batchStopContainers = async (containerIds) => {
  const response = await apiClient.post('/containers/batch/stop', {
    container_ids: containerIds
  });
  return response.data;
};

export const removeContainer = async (containerId, force = false) => {
  const response = await apiClient.delete(`/containers/${containerId}`, {
    params: { force }
  });
  return response.data;
};

export const batchRemoveContainers = async (containerIds) => {
  const response = await apiClient.post('/containers/batch/remove', {
    container_ids: containerIds
  });
  return response.data;
};

export const removeImage = async (imageId, force = false) => {
  const response = await apiClient.delete(`/images/${encodeURIComponent(imageId)}`, {
    params: { force }
  });
  return response.data;
};

export const batchRemoveImages = async (imageIds, force = false) => {
  const response = await apiClient.post('/images/batch/remove', {
    image_ids: imageIds,
    force: force
  });
  return response.data;
};

export const createContainer = async (containerData) => {
  const response = await apiClient.post('/containers/create', containerData);
  return response.data;
};

export const fetchSecurityData = async () => {
  const response = await apiClient.get('/security/analysis');
  return response.data;
};

export const fetchContainerStats = async (containerId) => {
  const response = await apiClient.get(`/containers/${containerId}/stats`);
  return response.data;
};

export default apiClient;
