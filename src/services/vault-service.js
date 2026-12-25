const crypto = require('node:crypto');
const { encryptVaultData, decryptVaultData } = require('../vault-crypto');
const { buildEntry, normalizeEntry, normalizeTags } = require('../core/vault-entry');
const { generateTotp } = require('../totp');
const { FREE_SOLID_ICONS, FREE_SOLID_ICON_SET, defaultIconForCategory } = require('../core/category-icons');
const { deriveVaultKey, normalizeKdfParams, isCurrentKdf, LEGACY_KDF, CURRENT_KDF } = require('../auth-crypto');

const VAULT_CHANGED_MESSAGE = 'Vault sudah diubah oleh PassSa lain yang sedang terbuka. Perubahan ini belum disimpan. Tutup PassSa yang lain, lalu coba lagi.';

// Every encryption uses a fresh nonce, so nonce + tag identify one saved vault.
function envelopeRevision(envelope) {
  return envelope ? `${envelope.nonce}:${envelope.tag}` : '';
}

class VaultService {
  constructor(store, authService) {
    this.store = store;
    this.authService = authService;
    // Keep one decrypted snapshot for the active session. Opening a note used
    // to decrypt the complete vault again even though the list had just done
    // the same work. The cache is memory-only, scoped to the exact vault key,
    // and invalidated after every write or lock.
    this.documentCache = null;
    // Revision on disk that this session last read or wrote; null = unknown.
    this.knownRevision = null;
    // Last revision this process wrote; its own queued writes are no conflict.
    this.ownRevision = null;
  }

  clearCache() {
    this.documentCache = null;
    this.knownRevision = null;
  }

  async documentReference() {
    const { user, key } = this.authService.context();
    const cached = this.documentCache;
    if (cached && cached.userId === user.id && cached.key === key) {
      if (cached.promise) return cached.promise;
      return cached.document;
    }

    const promise = (async () => {
      const file = await this.store.read();
      const envelope = file.vaults[user.id];
      return { document: decryptVaultData(envelope, key), revision: envelopeRevision(envelope) };
    })();
    const documentPromise = promise.then((result) => result.document);
    this.documentCache = { userId: user.id, key, promise: documentPromise };
    try {
      const { document, revision } = await promise;
      // Do not retain a failed or superseded session's plaintext snapshot.
      if (this.documentCache?.promise === documentPromise) {
        this.documentCache = { userId: user.id, key, document };
        this.knownRevision = revision;
      }
      return document;
    } catch (error) {
      if (this.documentCache?.promise === documentPromise) this.clearCache();
      throw error;
    }
  }

  async document() {
    return structuredClone(await this.documentReference());
  }

  async envelopeKdf() {
    const user = this.authService.session();
    if (!user) throw new Error('Sesi telah berakhir. Silakan masuk kembali.');
    const file = await this.store.read();
    const envelope = file.vaults[user.id];
    return envelope ? normalizeKdfParams(envelope.kdf, LEGACY_KDF) : { ...CURRENT_KDF };
  }

  async ensureInitialized() {
    const { user } = this.authService.context();
    const file = await this.store.read();
    if (file.vaults?.[user.id]) return false;
    this.knownRevision = '';
    await this.writeDocument({ version: 2, items: [], categories: [] });
    return true;
  }

  async configureKey(password) {
    await this.authService.unlockVault(password, await this.envelopeKdf());
  }

  async upgradeKdf(password) {
    const previousKdf = this.authService.vaultKdf();
    if (isCurrentKdf(previousKdf)) return false;
    const document = await this.document();
    await this.authService.unlockVault(password, CURRENT_KDF);
    try {
      await this.writeDocument(document);
      return true;
    } catch (error) {
      await this.authService.unlockVault(password, previousKdf);
      throw error;
    }
  }

  async writeDocument(document) {
    const { user, key } = this.authService.context();
    return this.writeDocumentWithKey(document, key, this.authService.vaultKdf?.() ?? CURRENT_KDF);
  }

  async writeDocumentWithKey(document, key, kdf = CURRENT_KDF) {
    const { user } = this.authService.context();
    const envelope = {
      ...encryptVaultData(document, key),
      kdf: normalizeKdfParams(kdf, CURRENT_KDF),
      updatedAt: new Date().toISOString(),
    };
    const expectedRevision = this.knownRevision;
    const nextRevision = envelopeRevision(envelope);
    try {
      await this.store.update((file) => {
        file.vaults ||= {};
        // The whole vault is replaced, so never write over a version that
        // another PassSa process saved after this session read it.
        const diskRevision = envelopeRevision(file.vaults[user.id]);
        if (expectedRevision !== null && diskRevision !== expectedRevision && diskRevision !== this.ownRevision) {
          throw new Error(VAULT_CHANGED_MESSAGE);
        }
        file.vaults[user.id] = envelope;
        this.ownRevision = nextRevision;
        return file;
      });
    } catch (error) {
      this.clearCache();
      throw error;
    }
    this.clearCache();
    this.knownRevision = nextRevision;
  }

  async rekey(nextKey, kdf = CURRENT_KDF) {
    const document = await this.document();
    await this.writeDocumentWithKey(document, nextKey, kdf);
  }

  async list() {
    return (await this.document()).items.map(normalizeEntry);
  }

  async isEmpty() {
    const document = await this.document();
    return document.items.length === 0 && document.categories.length === 0;
  }

  syncAccount() {
    const user = this.authService.session();
    if (!user) throw new Error('Sesi telah berakhir. Silakan masuk kembali.');
    return user.googleEmail || user.email;
  }

  async exportEncryptedSnapshot() {
    const { user } = this.authService.context();
    let file = await this.store.read();
    if (!file.vaults[user.id]) {
      await this.writeDocument({ version: 2, items: [], categories: [] });
      file = await this.store.read();
    }
    // A sync may replace the vault based on this snapshot, not on older data.
    const revision = envelopeRevision(file.vaults[user.id]);
    if (this.knownRevision !== revision) {
      this.clearCache();
      this.knownRevision = revision;
    }
    return {
      schemaVersion: 1,
      email: user.email,
      vaultSalt: this.authService.vaultSalt(),
      envelope: structuredClone(file.vaults[user.id]),
    };
  }

  async importEncryptedSnapshot(snapshot, password) {
    if (!snapshot?.envelope || !snapshot?.vaultSalt) throw new Error('Snapshot Drive tidak valid.');
    const kdf = normalizeKdfParams(snapshot.envelope.kdf, LEGACY_KDF);
    const remoteSalt = Buffer.from(snapshot.vaultSalt, 'base64');
    let remoteKey;
    if (typeof password === 'string') {
      remoteKey = await deriveVaultKey(password, remoteSalt, kdf);
    } else {
      const localSalt = Buffer.from(this.authService.vaultSalt(), 'base64');
      if (localSalt.length !== remoteSalt.length || !crypto.timingSafeEqual(localSalt, remoteSalt)) {
        throw new Error('Password vault diperlukan untuk membuka data Google Drive.');
      }
      remoteKey = Buffer.from(this.authService.context().key);
    }
    let document;
    try {
      document = decryptVaultData(snapshot.envelope, remoteKey);
    } catch {
      throw new Error('Password vault tidak dapat membuka data dari Google Drive.');
    } finally {
      remoteKey.fill(0);
    }
    await this.writeDocument(document);
    return { ok: true, itemCount: document.items.length };
  }

  async getForEditing(id) {
    const document = await this.documentReference();
    const rawItem = document.items.find((candidate) => candidate.id === id && !candidate.deletedAt);
    const item = rawItem ? normalizeEntry(structuredClone(rawItem)) : null;
    if (!item) throw new Error('Item tidak ditemukan.');
    const { history = [], ...editable } = item;
    return {
      ...editable,
      passwordHistory: history
        .filter((entry) => typeof entry?.password === 'string')
        .map(({ password, savedAt }) => ({ password, savedAt })),
    };
  }

  async save(items) {
    const document = await this.document();
    document.items = items;
    await this.writeDocument(document);
  }

  async listCategories() {
    const document = await this.document();
    const categories = document.categories.map(normalizeCategory);
    const knownPaths = new Set(categories.map((category) => category.path.toLowerCase()));
    let migrated = false;
    for (const item of document.items) {
      const segments = String(item.group ?? '').split('/').map((part) => part.trim()).filter(Boolean);
      for (let depth = 1; depth <= segments.length; depth += 1) {
        const path = segments.slice(0, depth).join('/');
        if (knownPaths.has(path.toLowerCase())) continue;
        const name = segments[depth - 1];
        const now = new Date().toISOString();
        categories.push({
          id: crypto.randomUUID(),
          name,
          path,
          parentPath: parentPathOf(path),
          icon: defaultIconForCategory(name),
          custom: true,
          createdAt: now,
          updatedAt: now,
        });
        knownPaths.add(path.toLowerCase());
        migrated = true;
      }
    }
    if (migrated) {
      document.categories = categories;
      await this.writeDocument(document);
    }
    return categories;
  }

  categoryIcons() {
    return FREE_SOLID_ICONS;
  }

  async createCategory(input = {}) {
    const document = await this.document();
    const category = buildCategory(input);
    if (document.categories.some((item) => normalizeCategory(item).path.toLowerCase() === category.path.toLowerCase())) {
      throw new Error('Kategori dengan nama tersebut sudah ada.');
    }
    document.categories.push(category);
    await this.writeDocument(document);
    return { ok: true, category };
  }

  async updateCategory(input = {}) {
    const document = await this.document();
    const index = document.categories.findIndex((item) => item.id === input.id);
    if (index < 0) throw new Error('Kategori custom tidak ditemukan.');
    const previous = normalizeCategory(document.categories[index]);
    const updated = buildCategory(input, previous);
    if (updated.parentPath === previous.path || updated.parentPath.startsWith(`${previous.path}/`)) {
      throw new Error('Kategori tidak dapat menjadi anak dari dirinya sendiri.');
    }
    if (document.categories.some((item, itemIndex) => itemIndex !== index && normalizeCategory(item).path.toLowerCase() === updated.path.toLowerCase())) {
      throw new Error('Kategori dengan nama tersebut sudah ada.');
    }
    const replacePath = (value) => value === previous.path || value.startsWith(`${previous.path}/`)
      ? `${updated.path}${value.slice(previous.path.length)}` : value;
    document.categories = document.categories.map((item, itemIndex) => {
      const normalized = normalizeCategory(item);
      if (itemIndex === index) return updated;
      const path = replacePath(normalized.path);
      return path === normalized.path ? normalized : { ...normalized, path, parentPath: parentPathOf(path) };
    });
    document.items = document.items.map((item) => ({ ...item, group: replacePath(item.group ?? 'Umum') }));
    await this.writeDocument(document);
    return { ok: true, category: updated };
  }

  async deleteCategory(id) {
    const document = await this.document();
    const category = document.categories.map(normalizeCategory).find((item) => item.id === id);
    if (!category) throw new Error('Kategori custom tidak ditemukan.');
    const belongs = (path) => path === category.path || path.startsWith(`${category.path}/`);
    document.categories = document.categories.map(normalizeCategory).filter((item) => !belongs(item.path));
    const fallback = category.parentPath || 'Umum';
    document.items = document.items.map((item) => belongs(item.group ?? 'Umum') ? { ...item, group: fallback } : item);
    await this.writeDocument(document);
    return { ok: true, fallback };
  }

  async add(input) {
    const items = await this.list();
    const item = buildEntry(input);
    items.push(item);
    await this.save(items);
    return { ok: true, item };
  }

  async update(input = {}) {
    const items = await this.list();
    const index = items.findIndex((item) => item.id === input.id && !item.deletedAt);
    if (index < 0) throw new Error('Item tidak ditemukan.');
    items[index] = buildEntry(input, items[index]);
    await this.save(items);
    return { ok: true, item: items[index] };
  }

  async toggleFavorite(id) {
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && !candidate.deletedAt);
    if (!item) throw new Error('Item tidak ditemukan.');
    item.favorite = !item.favorite;
    item.updatedAt = new Date().toISOString();
    await this.save(items);
    return { ok: true, item };
  }

  async toggleQuickPinned(id) {
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && !candidate.deletedAt);
    if (!item) throw new Error('Item tidak ditemukan.');
    item.quickPinned = !item.quickPinned;
    item.updatedAt = new Date().toISOString();
    await this.save(items);
    return { ok: true, item };
  }

  async getTotpCodes(ids = []) {
    const requested = new Set(Array.isArray(ids) ? ids.map((id) => String(id || '')) : []);
    if (!requested.size) return {};
    const timestamp = Date.now();
    const epoch = Math.floor(timestamp / 1000);
    const document = await this.documentReference();
    const codes = {};
    for (const rawItem of document.items) {
      if (!requested.has(rawItem.id) || rawItem.deletedAt) continue;
      const item = normalizeEntry(rawItem);
      if (item.type !== 'authenticator' || !item.totp?.secret) continue;
      const { secret, ...options } = item.totp;
      const remaining = options.period - (epoch % options.period);
      codes[item.id] = {
        code: generateTotp(secret, timestamp, options),
        remaining,
        period: options.period,
      };
    }
    return codes;
  }

  async useTotpCode(id) {
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && candidate.type === 'authenticator' && !candidate.deletedAt);
    if (!item || !item.totp?.secret) throw new Error('Authenticator tidak ditemukan.');
    const timestamp = Date.now();
    const { secret, ...options } = item.totp;
    const value = generateTotp(secret, timestamp, options);
    const usedAt = new Date().toISOString();
    item.usageCount = (item.usageCount ?? 0) + 1;
    item.lastUsedAt = usedAt;
    item.recentUseHistory = [
      ...(item.recentUseHistory ?? []),
      { field: 'totp', usedAt },
    ].slice(-12);
    await this.save(items);
    return {
      value,
      usage: { id: item.id, field: 'totp', usageCount: item.usageCount, lastUsedAt: item.lastUsedAt, recentUseHistory: item.recentUseHistory },
    };
  }

  async useSecret(id, field) {
    if (!['username', 'password', 'url'].includes(field)) throw new Error('Field credential tidak valid.');
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && !candidate.deletedAt);
    if (!item) throw new Error('Item tidak ditemukan.');
    const value = String(item[field] ?? '');
    const usedAt = new Date().toISOString();
    item.usageCount = (item.usageCount ?? 0) + 1;
    item.lastUsedAt = usedAt;
    item.recentUseHistory = [
      ...(item.recentUseHistory ?? []),
      { field, usedAt },
    ].slice(-12);
    await this.save(items);
    return {
      value,
      usage: { id: item.id, field, usageCount: item.usageCount, lastUsedAt: item.lastUsedAt, recentUseHistory: item.recentUseHistory },
    };
  }

  async useNote(id) {
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && candidate.type === 'secure-note' && !candidate.deletedAt);
    if (!item) throw new Error('Secure Note tidak ditemukan.');
    const usedAt = new Date().toISOString();
    item.usageCount = (item.usageCount ?? 0) + 1;
    item.lastUsedAt = usedAt;
    item.recentUseHistory = [
      ...(item.recentUseHistory ?? []),
      { field: 'note', usedAt },
    ].slice(-12);
    await this.save(items);
    return {
      ok: true,
      usage: { id: item.id, field: 'note', usageCount: item.usageCount, lastUsedAt: item.lastUsedAt, recentUseHistory: item.recentUseHistory },
    };
  }

  async clearRecentUsage() {
    const document = await this.document();
    let cleared = 0;
    document.items = document.items.map((item) => {
      const hasUsage = Number(item.usageCount) > 0
        || Boolean(item.lastUsedAt)
        || (Array.isArray(item.recentUseHistory) && item.recentUseHistory.length > 0);
      if (!hasUsage) return item;
      cleared += 1;
      return { ...item, usageCount: 0, lastUsedAt: null, recentUseHistory: [] };
    });
    if (cleared > 0) await this.writeDocument(document);
    return { ok: true, cleared };
  }

  async moveToTrash(id) {
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && !candidate.deletedAt);
    if (!item) throw new Error('Item tidak ditemukan.');
    item.deletedAt = new Date().toISOString();
    item.updatedAt = item.deletedAt;
    await this.save(items);
    return { ok: true, item };
  }

  async restore(id) {
    const items = await this.list();
    const item = items.find((candidate) => candidate.id === id && candidate.deletedAt);
    if (!item) throw new Error('Item tidak ditemukan di Sampah.');
    item.deletedAt = null;
    item.updatedAt = new Date().toISOString();
    await this.save(items);
    return { ok: true, item };
  }

  async purge(id) {
    const items = await this.list();
    const filtered = items.filter((item) => item.id !== id || !item.deletedAt);
    if (filtered.length === items.length) throw new Error('Item tidak ditemukan di Sampah.');
    await this.save(filtered);
    return { ok: true };
  }

  async bulkUpdate(ids, changes = {}) {
    const selected = new Set(Array.isArray(ids) ? ids : []);
    const items = await this.list();
    let changed = 0;
    const group = changes.group === undefined ? undefined : String(changes.group).trim().slice(0, 80);
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!selected.has(item.id) || item.deletedAt) continue;
      const patch = { ...item };
      if (group) patch.group = group;
      if (typeof changes.favorite === 'boolean') patch.favorite = changes.favorite;
      if (changes.tagMode && changes.tagMode !== 'unchanged') {
        const incoming = normalizeTags(changes.tags);
        if (changes.tagMode === 'replace') patch.tags = incoming;
        if (changes.tagMode === 'add') patch.tags = normalizeTags([...(item.tags ?? []), ...incoming]);
        if (changes.tagMode === 'remove') {
          const removed = new Set(incoming.map((tag) => tag.toLowerCase()));
          patch.tags = (item.tags ?? []).filter((tag) => !removed.has(tag.toLowerCase()));
        }
      }
      items[index] = buildEntry(patch, item);
      changed += 1;
    }
    if (!changed) throw new Error('Tidak ada item aktif yang dipilih.');
    await this.save(items);
    return { ok: true, changed, items: items.filter((item) => selected.has(item.id)) };
  }

  async bulkMoveToTrash(ids) {
    const selected = new Set(Array.isArray(ids) ? ids : []);
    const items = await this.list();
    const now = new Date().toISOString();
    let changed = 0;
    for (const item of items) {
      if (!selected.has(item.id) || item.deletedAt) continue;
      item.deletedAt = now;
      item.updatedAt = now;
      changed += 1;
    }
    if (!changed) throw new Error('Tidak ada item aktif yang dipilih.');
    await this.save(items);
    return { ok: true, changed };
  }

  async bulkRestore(ids) {
    const selected = new Set(Array.isArray(ids) ? ids : []);
    const items = await this.list();
    const now = new Date().toISOString();
    let changed = 0;
    for (const item of items) {
      if (!selected.has(item.id) || !item.deletedAt) continue;
      item.deletedAt = null;
      item.updatedAt = now;
      changed += 1;
    }
    if (!changed) throw new Error('Tidak ada item Sampah yang dipilih.');
    await this.save(items);
    return { ok: true, changed };
  }

  async bulkPurge(ids) {
    const selected = new Set(Array.isArray(ids) ? ids : []);
    const items = await this.list();
    const filtered = items.filter((item) => !selected.has(item.id) || !item.deletedAt);
    const changed = items.length - filtered.length;
    if (!changed) throw new Error('Tidak ada item Sampah yang dipilih.');
    await this.save(filtered);
    return { ok: true, changed };
  }
}

function parentPathOf(path) {
  const segments = path.split('/');
  segments.pop();
  return segments.join('/');
}

function normalizeCategory(category) {
  const path = String(category.path ?? category.name ?? '').trim().slice(0, 240);
  return {
    id: category.id,
    name: String(category.name ?? path.split('/').at(-1) ?? '').trim().slice(0, 80),
    path,
    parentPath: String(category.parentPath ?? parentPathOf(path)).trim().slice(0, 240),
    icon: FREE_SOLID_ICON_SET.has(category.icon) ? category.icon : 'folder',
    custom: true,
    createdAt: category.createdAt ?? new Date().toISOString(),
    updatedAt: category.updatedAt ?? category.createdAt ?? new Date().toISOString(),
  };
}

function buildCategory(input, existing = null) {
  const name = String(input.name ?? existing?.name ?? '').trim().replaceAll('/', '-').slice(0, 80);
  const parentPath = String(input.parentPath ?? existing?.parentPath ?? '').trim().replace(/^\/+|\/+$/g, '').slice(0, 240);
  if (!name) throw new Error('Nama kategori wajib diisi.');
  const icon = FREE_SOLID_ICON_SET.has(input.icon) ? input.icon : existing?.icon ?? 'folder';
  const now = new Date().toISOString();
  return {
    id: existing?.id ?? crypto.randomUUID(),
    name,
    path: parentPath ? `${parentPath}/${name}` : name,
    parentPath,
    icon,
    custom: true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

module.exports = { VaultService, normalizeCategory };
