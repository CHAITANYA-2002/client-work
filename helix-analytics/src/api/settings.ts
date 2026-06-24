import api from '../services/api';

export async function getThemeSetting(): Promise<string> {
  const res = await api.get('/settings/theme');
  return res.data?.data?.theme ?? 'amber';
}

export async function updateThemeSetting(theme: string): Promise<string> {
  const res = await api.put('/settings/theme', { theme });
  return res.data?.data?.theme ?? theme;
}
