import * as cryptoService from './cryptoService.js';
import { request } from './httpClient.js';
import { notesService } from './notesService.js';

let currentUser = null;

export const authService = {
  getCurrentUser() {
    return currentUser;
  },

  handleUnauthorized() {
    currentUser = null;
    cryptoService.clearEncryptionKey();
    notesService.clearOfflineCache();
  },

  async restoreSession() {
    try {
      const data = await request('/api/auth/me', { skipAuthRedirect: true });
      currentUser = data.user;
      await cryptoService.restoreKey(currentUser.id);
    } catch {
      currentUser = null;
    }
    return currentUser;
  },

  async register(credentials) {
    const encryptionMetadata = await cryptoService.createEncryptionMetadata(credentials.password);
    const data = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...credentials, ...encryptionMetadata }),
    });
    currentUser = data.user;
    await cryptoService.rememberKey(currentUser.id);
    return currentUser;
  },

  async login(credentials) {
    const data = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
      skipAuthRedirect: true,
    });
    currentUser = data.user;
    try {
      await this.unlockEncryption(credentials.password);
    } catch (error) {
      await request('/api/auth/logout', { method: 'POST', skipAuthRedirect: true }).catch(() => {});
      currentUser = null;
      cryptoService.clearEncryptionKey();
      throw new Error('No se pudieron desbloquear tus notas. Comprueba tu contraseña.', {
        cause: error,
      });
    }
    return currentUser;
  },

  async logout() {
    await request('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
    currentUser = null;
    cryptoService.clearEncryptionKey();
    notesService.clearOfflineCache();
  },

  async deleteAccount(currentPassword) {
    await request('/api/auth/profile', {
      method: 'DELETE',
      body: JSON.stringify({ currentPassword }),
      skipAuthRedirect: true,
    });
    currentUser = null;
    cryptoService.clearEncryptionKey();
    notesService.clearOfflineCache();
  },

  async updateProfile(details) {
    const data = await request('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'username', ...details }),
      skipAuthRedirect: true,
    });
    currentUser = data.user;
    return currentUser;
  },

  async changePassword(credentials) {
    if (!cryptoService.isUnlocked()) await this.unlockEncryption(credentials.currentPassword);
    const encryptionMetadata = await cryptoService.preparePasswordChange(credentials.newPassword);
    const data = await request('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'password', ...credentials, ...encryptionMetadata }),
      skipAuthRedirect: true,
    });
    currentUser = data.user;
    return currentUser;
  },

  async updateTheme(theme) {
    const data = await request('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'theme', theme }),
    });
    currentUser = data.user;
    return currentUser;
  },

  async getSessions() {
    const data = await request('/api/auth/sessions');
    return data.sessions;
  },

  async revokeOtherSessions() {
    const data = await request('/api/auth/sessions', { method: 'DELETE' });
    return data.revoked;
  },

  async revokeSession(id) {
    const data = await request(`/api/auth/sessions?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return data.revoked;
  },

  async unlockEncryption(password) {
    if (currentUser?.encryptedDataKey) {
      await cryptoService.unlockEncryption(password, currentUser);
      await cryptoService.rememberKey(currentUser.id);
      return currentUser;
    }

    let encryptionMetadata;
    try {
      encryptionMetadata = await cryptoService.createEncryptionMetadata(password);
      const data = await request('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'encryption-init',
          currentPassword: password,
          ...encryptionMetadata,
        }),
        skipAuthRedirect: true,
      });
      currentUser = data.user;
    } catch (error) {
      cryptoService.clearEncryptionKey();
      throw error;
    }

    if (currentUser.encryptedDataKey !== encryptionMetadata.encryptedDataKey) {
      cryptoService.clearEncryptionKey();
      await cryptoService.unlockEncryption(password, currentUser);
    }
    await cryptoService.rememberKey(currentUser.id);
    return currentUser;
  },
};
