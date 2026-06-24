import api from '../services/api';
import type { User, LoginResponse, ApiResponse, UserRole } from '../types/index';

export async function login(email: string, password: string): Promise<LoginResponse> {
  try {
    const response = await api.post<ApiResponse<LoginResponse>>('/auth/login', { email, password });
    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.error || 'Login failed');
    }
    return response.data.data;
  } catch (error: unknown) {
    // Extract backend error message from Axios error response
    if (error && typeof error === 'object' && 'response' in error) {
      const axiosError = error as { response?: { data?: { error?: string } } };
      const backendMessage = axiosError.response?.data?.error;
      if (backendMessage) {
        throw new Error(backendMessage);
      }
    }
    throw error;
  }
}

export async function getMe(): Promise<User> {
  const response = await api.get<ApiResponse<User>>('/auth/me');
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get user');
  }
  return response.data.data;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  try {
    const response = await api.put<ApiResponse<{ message: string }>>('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    if (!response.data.success) {
      throw new Error(response.data.error || 'Failed to change password');
    }
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'response' in error) {
      const axiosError = error as { response?: { data?: { error?: string } } };
      const backendMessage = axiosError.response?.data?.error;
      if (backendMessage) {
        throw new Error(backendMessage);
      }
    }
    throw error;
  }
}

export async function getUsers(): Promise<User[]> {
  const response = await api.get<ApiResponse<User[]>>('/auth/users');
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get users');
  }
  return response.data.data;
}

export async function createUser(data: {
  email: string;
  password: string;
  name: string;
  role: UserRole;
}): Promise<User> {
  const response = await api.post<ApiResponse<User>>('/auth/users', data);
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to create user');
  }
  return response.data.data;
}

export async function deleteUser(id: number): Promise<void> {
  const response = await api.delete<ApiResponse<{ message: string }>>(`/auth/users/${id}`);
  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to delete user');
  }
}

export async function forgotPassword(email: string): Promise<string> {
  try {
    const response = await api.post<ApiResponse<{ message: string }>>('/auth/forgot-password', { email });
    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.error || 'Failed to send reset email');
    }
    return response.data.data.message;
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'response' in error) {
      const axiosError = error as { response?: { data?: { error?: string } } };
      const backendMessage = axiosError.response?.data?.error;
      if (backendMessage) {
        throw new Error(backendMessage);
      }
    }
    throw error;
  }
}

export async function resetPassword(token: string, newPassword: string): Promise<string> {
  try {
    const response = await api.post<ApiResponse<{ message: string }>>('/auth/reset-password', {
      token,
      newPassword,
    });
    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.error || 'Failed to reset password');
    }
    return response.data.data.message;
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'response' in error) {
      const axiosError = error as { response?: { data?: { error?: string } } };
      const backendMessage = axiosError.response?.data?.error;
      if (backendMessage) {
        throw new Error(backendMessage);
      }
    }
    throw error;
  }
}
