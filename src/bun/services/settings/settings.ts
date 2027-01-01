import {
    createCipheriv,
    createDecipheriv,
    randomBytes,
    scryptSync,
} from 'crypto';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'fs';
import { join } from 'path';
import { Utils } from 'electrobun/main';
import {
    BUILTIN_AGENT_PROFILES,
    type AgentProfile,
    type PersistedAgentProfile,
    type PersistedSettings,
    type ProviderSettings,
    type Settings,
} from '@/shared/types/project/settings';

const SETTINGS_FILE = 'settings.json';
const APP_SALT = 'novelty-app-v1';

interface EncryptedData {
    iv: string;
    encrypted: string;
    salt?: string;
}

interface SettingsFile {
    encryptionMode: 'machine' | 'password' | 'none';
    encryptedData?: EncryptedData;
    plainData?: PersistedSettings;
}

const defaultSettings: Settings = {
    general: {
        enableAutoSave: true,
        autoSaveInterval: 5,
        enableAutoBackup: true,
        autoBackupInterval: 1,
        enableAutoSync: true,
        autoSyncInterval: 1,
        enableAutoUpdate: true,
        autoUpdateInterval: 1,
        chatViewMode: 'full',
        confirmBeforeDelete: true,
        autoNamingMethod: 'ai-summarizer',
        maxContextTokens: 4000,
        chapterContextMode: 'brief',
        dailyTokenLimit: 100000,
        monthlyTokenLimit: 2000000,
        dailyRequestLimit: 100,
        monthlyRequestLimit: 2000,
    },
    appearance: {
        theme: {
            mode: 'system',
            active: 'midnight-gold',
            shape: 'pill',
            density: 'comfortable',
        },
        fontSize: 14,
        fontFamily: 'Inter',
        lineHeight: 1.5,
        sidebarConstraints: {
            enableCustomWidthCap: false,
            maxLeftWidth: 400,
            maxRightWidth: 700,
            leftWidth: 280,
            rightWidth: 550,
            enableAutoExpandLeft: false,
            leftPanelCollapsed: false,
            rightPanelCollapsed: false,
            enableAutoSwitchPanel: true,
        },
        editorWidthMode: 'fixed',
        editorMaxWidth: 800,
        previewWidth: 420,
        previewPosition: 'right',
    },
    projects: {
        defaultProjectsDir: join(Utils.paths.userData, 'projects'),
        projectDirs: [],
        openRecentProjectOnStartup: true,
        recentProjects: [],
    },
    assetLibrary: {
        storagePath: null,
        autoCleanupEnabled: false,
        cleanupIntervalDays: 30,
    },
    providers: {
        configs: [],
        modelDisplayMode: 'label',
        agentProfiles: BUILTIN_AGENT_PROFILES.map((p) => ({
            ...p,
            disabledTools: [...p.disabledTools],
        })),
        reselectLastUsedModel: true,
        profileDefaultModelOverrides: false,
        enableLoadedModelsPolling: true,
        loadedModelsPollIntervalSec: 15,
    },
    storage: {
        encryptionMode: 'machine',
        dataLocation: Utils.paths.userData,
        cacheSize: 0,
    },
    embeddings: {
        enabled: false,
        endpoint: 'http://localhost:1234/v1',
        model: 'nomic-embed-text',
        dimension: 768,
        chunkSize: 500,
        chunkOverlap: 50,
        autoIndexOnSave: true,
    },
};

let settingsCache: Settings | null = null;

function getSettingsPath(): string {
    return join(Utils.paths.userData, SETTINGS_FILE);
}

function ensureDir(): void {
    const dir = Utils.paths.userData;
    if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
    }
}

function ensureProjectsDir(settings: Settings): void {
    const projectsDir = settings.projects.defaultProjectsDir;
    if (projectsDir && !existsSync(projectsDir)) {
        mkdirSync(projectsDir, { recursive: true });
    }
}

function getMachineKey(): Buffer {
    const machineId =
        process.env.COMPUTERNAME || process.env.HOSTNAME || 'default-machine';
    return scryptSync(machineId + APP_SALT, 'salt', 32);
}

function getPasswordKey(password: string, salt: Buffer): Buffer {
    return scryptSync(password, salt, 32);
}

function encrypt(data: string, key: Buffer): EncryptedData {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    return {
        iv: iv.toString('hex'),
        encrypted: encrypted + ':' + authTag.toString('hex'),
    };
}

function decrypt(encryptedData: EncryptedData, key: Buffer): string {
    const iv = Buffer.from(encryptedData.iv, 'hex');
    const [encrypted, authTagHex] = encryptedData.encrypted.split(':');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

/** Strip code-owned fields from built-in profiles before writing settings.json. */
function serializeSettings(settings: Settings): PersistedSettings {
    return {
        ...settings,
        providers: {
            ...settings.providers,
            agentProfiles: (settings.providers.agentProfiles ?? []).map(
                (profile): PersistedAgentProfile => {
                    if (!profile.builtin) return profile;
                    return {
                        id: profile.id,
                        defaultModelId: profile.defaultModelId ?? null,
                        lastUsedModelId: profile.lastUsedModelId ?? null,
                        disableToolCalls: Boolean(profile.disableToolCalls),
                        disabledTools: Array.isArray(profile.disabledTools)
                            ? [...profile.disabledTools]
                            : [],
                    };
                }
            ),
        },
    };
}

function readSettingsFile(): SettingsFile {
    ensureDir();
    const path = getSettingsPath();
    if (!existsSync(path)) {
        const initial: SettingsFile = {
            encryptionMode: 'none',
            plainData: serializeSettings(defaultSettings),
        };
        initial.plainData!.storage.dataLocation = Utils.paths.userData;
        writeSettingsFile(initial);
        return initial;
    }
    try {
        const content = readFileSync(path, 'utf8');
        return JSON.parse(content);
    } catch {
        const fallback: SettingsFile = {
            encryptionMode: 'none',
            plainData: serializeSettings(defaultSettings),
        };
        fallback.plainData!.storage.dataLocation = Utils.paths.userData;
        writeSettingsFile(fallback);
        return fallback;
    }
}

function writeSettingsFile(data: SettingsFile): void {
    ensureDir();
    const path = getSettingsPath();
    writeFileSync(path, JSON.stringify(data, null, 2));
}

export function getAllSettings(): Settings {
    if (settingsCache) {
        migrateEmbeddings(settingsCache);
        migrateSidebarConstraints(settingsCache);
        migrateLegacyBluePanel(settingsCache);
        migrateDefaultThemeId(settingsCache);
        migrateEditorWidth(settingsCache);
        migrateAgentProfiles(settingsCache);
        migrateProviderRuntime(settingsCache);
        return settingsCache;
    }
    const file = readSettingsFile();
    let settings: Settings;
    if (file.plainData) {
        settings = file.plainData as unknown as Settings;
        settingsCache = settings;
    } else if (file.encryptionMode === 'none') {
        settings = serializeSettings(defaultSettings) as unknown as Settings;
        settings.storage = {
            ...settings.storage,
            dataLocation: Utils.paths.userData,
        };
        settingsCache = settings;
    } else if (file.encryptionMode === 'machine' && file.encryptedData) {
        try {
            const key = getMachineKey();
            const decrypted = decrypt(file.encryptedData, key);
            settings = JSON.parse(decrypted) as Settings;
            settings.storage.dataLocation = Utils.paths.userData;
            settingsCache = settings;
        } catch {
            settingsCache = { ...defaultSettings };
            settingsCache.storage.dataLocation = Utils.paths.userData;
            settings = settingsCache;
        }
    } else {
        settingsCache = { ...defaultSettings };
        settingsCache.storage.dataLocation = Utils.paths.userData;
        settings = settingsCache;
    }
    migrateModelEntries(settings);
    migrateEmbeddings(settings);
    migrateSidebarConstraints(settings);
    migrateLegacyBluePanel(settings);
    migrateDefaultThemeId(settings);
    migrateEditorWidth(settings);
    migrateAgentProfiles(settings);
    migrateProviderRuntime(settings);
    ensureProjectsDir(settings);
    migrationForDefaultProviderCleanUp(settings);
    return settings;
}

function migrateSidebarConstraints(settings: Settings): void {
    if (!settings.appearance) {
        settings.appearance = {
            theme: {
                mode: 'system',
                active: 'midnight-gold',
                shape: 'pill',
                density: 'comfortable',
            },
            fontSize: 14,
            fontFamily: 'Inter',
            lineHeight: 1.5,
            sidebarConstraints: {
                enableCustomWidthCap: false,
                maxLeftWidth: 400,
                maxRightWidth: 700,
                leftWidth: 280,
                rightWidth: 550,
                enableAutoExpandLeft: false,
                leftPanelCollapsed: false,
                rightPanelCollapsed: false,
                enableAutoSwitchPanel: true,
            },
            editorWidthMode: 'fixed',
            editorMaxWidth: 800,
            previewWidth: 420,
            previewPosition: 'right',
        };
    } else if (!settings.appearance.sidebarConstraints) {
        settings.appearance.sidebarConstraints = {
            enableCustomWidthCap: false,
            maxLeftWidth: 400,
            maxRightWidth: 700,
            leftWidth: 280,
            rightWidth: 550,
            enableAutoExpandLeft: false,
            leftPanelCollapsed: false,
            rightPanelCollapsed: false,
            enableAutoSwitchPanel: true,
        };
    } else {
        const c = settings.appearance.sidebarConstraints;
        if (c.leftPanelCollapsed === undefined) c.leftPanelCollapsed = false;
        if (c.rightPanelCollapsed === undefined) c.rightPanelCollapsed = false;
        if (c.enableAutoSwitchPanel === undefined)
            c.enableAutoSwitchPanel = true;
    }
}

function migrateLegacyBluePanel(settings: Settings): void {
    const appearance = settings.appearance as unknown as {
        legacyBluePanel?: boolean;
        theme?: { active?: string; mode?: string };
    };

    if (appearance?.legacyBluePanel === true) {
        appearance.theme = {
            ...(appearance.theme ?? {}),
            active: 'legacy-blue',
            mode: 'dark',
        };
    }

    if (appearance && 'legacyBluePanel' in appearance) {
        delete appearance.legacyBluePanel;
    }
}

function migrateDefaultThemeId(settings: Settings): void {
    const theme = settings.appearance?.theme as
        | (Settings['appearance']['theme'] & {
              cycleConfig?: {
                  dayTheme?: string;
                  nightTheme?: string;
                  playlist?: string[];
              };
          })
        | undefined;

    if (!theme) return;

    if ((theme.active as string) === 'default') {
        theme.active = 'midnight-amber' as typeof theme.active;
    }

    const cycle = theme.cycleConfig;
    if (!cycle) return;

    if (cycle.dayTheme === 'default') cycle.dayTheme = 'midnight-amber';
    if (cycle.nightTheme === 'default') cycle.nightTheme = 'midnight-amber';
    if (Array.isArray(cycle.playlist)) {
        cycle.playlist = cycle.playlist.map((id) =>
            id === 'default' ? 'midnight-amber' : id
        );
    }
}

function migrateEditorWidth(settings: Settings): void {
    if (!settings.appearance) {
        settings.appearance = {
            theme: {
                mode: 'system',
                active: 'midnight-gold',
                shape: 'pill',
                density: 'comfortable',
            },
            fontSize: 14,
            fontFamily: 'Inter',
            lineHeight: 1.5,
            sidebarConstraints: {
                enableCustomWidthCap: false,
                maxLeftWidth: 400,
                maxRightWidth: 700,
                leftWidth: 280,
                rightWidth: 550,
                enableAutoExpandLeft: false,
                leftPanelCollapsed: false,
                rightPanelCollapsed: false,
                enableAutoSwitchPanel: true,
            },
            editorWidthMode: 'fixed',
            editorMaxWidth: 800,
            previewWidth: 420,
            previewPosition: 'right',
        };
    } else {
        if (settings.appearance.editorWidthMode === undefined) {
            settings.appearance.editorWidthMode = 'fixed';
        }
        if (settings.appearance.editorMaxWidth === undefined) {
            settings.appearance.editorMaxWidth = 800;
        }
        if (settings.appearance.previewWidth === undefined) {
            settings.appearance.previewWidth = 420;
        }
        if (settings.appearance.previewPosition === undefined) {
            settings.appearance.previewPosition = 'right';
        }
    }
}

function migrateEmbeddings(settings: Settings): void {
    if (!settings.embeddings) {
        settings.embeddings = {
            enabled: false,
            endpoint: 'http://localhost:1234/v1',
            model: 'nomic-embed-text',
            dimension: 768,
            chunkSize: 500,
            chunkOverlap: 50,
            autoIndexOnSave: true,
        };
    }
}

function migrateModelEntries(settings: Settings): void {
    for (const config of Object.values(settings.providers.configs)) {
        if (config.models) {
            for (const [name, value] of Object.entries(config.models)) {
                if (typeof value === 'boolean') {
                    (config.models as Record<string, any>)[name] = {
                        enabled: value,
                    };
                }
            }
        }
    }
}

function migrateAgentProfiles(settings: Settings): void {
    const providers = settings.providers;
    if (!providers) return;

    if (providers.reselectLastUsedModel === undefined) {
        providers.reselectLastUsedModel = true;
    }
    if (providers.profileDefaultModelOverrides === undefined) {
        providers.profileDefaultModelOverrides = false;
    }

    const existing = Array.isArray(providers.agentProfiles)
        ? providers.agentProfiles
        : [];

    const merged: AgentProfile[] = BUILTIN_AGENT_PROFILES.map((builtin) => {
        const found = existing.find((p) => p?.id === builtin.id);
        return found
            ? {
                  ...builtin,
                  ...found,
                  builtin: true,
                  name: builtin.name,
                  mode: builtin.mode,
                  systemPrompt: builtin.systemPrompt,
                  defaultModelId: found.defaultModelId ?? null,
                  lastUsedModelId: found.lastUsedModelId ?? null,
                  disableToolCalls: Boolean(found.disableToolCalls),
                  disabledTools: Array.isArray(found.disabledTools)
                      ? [...found.disabledTools]
                      : [],
              }
            : { ...builtin, disabledTools: [...builtin.disabledTools] };
    });

    for (const profile of existing) {
        if (
            !profile ||
            typeof profile.id !== 'string' ||
            BUILTIN_AGENT_PROFILES.some((b) => b.id === profile.id)
        ) {
            continue;
        }
        merged.push({
            ...profile,
            builtin: false,
            mode: profile.mode === 'editor' ? 'editor' : 'assistant',
            systemPrompt:
                typeof profile.systemPrompt === 'string'
                    ? profile.systemPrompt
                    : '',
            defaultModelId: profile.defaultModelId ?? null,
            lastUsedModelId: profile.lastUsedModelId ?? null,
            disableToolCalls: Boolean(profile.disableToolCalls),
            disabledTools: Array.isArray(profile.disabledTools)
                ? [...profile.disabledTools]
                : [],
        });
    }

    providers.agentProfiles = merged;
}

function migrateProviderRuntime(settings: Settings): void {
    const providers = settings.providers;
    if (!providers) return;

    if (providers.enableLoadedModelsPolling === undefined) {
        providers.enableLoadedModelsPolling = true;
    }
    if (
        typeof providers.loadedModelsPollIntervalSec !== 'number' ||
        !Number.isFinite(providers.loadedModelsPollIntervalSec) ||
        providers.loadedModelsPollIntervalSec < 1
    ) {
        providers.loadedModelsPollIntervalSec = 15;
    }

    for (const config of providers.configs ?? []) {
        const runtime = config.runtime;
        config.runtime = {
            keepAlive:
                runtime?.keepAlive === 'default' ||
                runtime?.keepAlive === 'custom'
                    ? runtime.keepAlive
                    : 'forever',
            keepAliveSeconds:
                typeof runtime?.keepAliveSeconds === 'number' &&
                Number.isFinite(runtime.keepAliveSeconds) &&
                runtime.keepAliveSeconds > 0
                    ? runtime.keepAliveSeconds
                    : 300,
            contextLength:
                runtime?.contextLength === 'custom' ? 'custom' : 'default',
            contextLengthTokens:
                typeof runtime?.contextLengthTokens === 'number' &&
                Number.isFinite(runtime.contextLengthTokens) &&
                runtime.contextLengthTokens > 0
                    ? runtime.contextLengthTokens
                    : 4096,
        };
    }
}

function migrationForDefaultProviderCleanUp(
    settings: Settings & {
        providers: ProviderSettings & { defaultProvider?: string };
    }
): void {
    if (settings.providers) {
        delete settings.providers.defaultProvider;
    }
}

export function getSetting<K extends keyof Settings>(key: K): Settings[K] {
    const settings = getAllSettings();
    return settings[key];
}

export function setSetting<K extends keyof Settings>(
    key: K,
    value: Settings[K]
): void {
    const settings = getAllSettings();
    settings[key] = value;
    settingsCache = settings;
    saveSettings(settings);
}

export function saveSettings(settings: Settings): void {
    const file = readSettingsFile();
    const persisted = serializeSettings(settings);
    if (file.encryptionMode === 'none') {
        file.plainData = persisted;
    } else {
        let key: Buffer;
        if (file.encryptionMode === 'machine') {
            key = getMachineKey();
        } else if (
            file.encryptionMode === 'password' &&
            file.encryptedData?.salt
        ) {
            const salt = Buffer.from(file.encryptedData.salt, 'hex');
            key = getPasswordKey('', salt);
        } else {
            file.plainData = persisted;
            writeSettingsFile(file);
            return;
        }
        const json = JSON.stringify(persisted);
        file.encryptedData = encrypt(json, key);
    }
    settings.storage.dataLocation = Utils.paths.userData;
    writeSettingsFile(file);
}

export function setEncryptionMode(
    mode: 'machine' | 'password',
    password?: string
): void {
    const file = readSettingsFile();
    if (mode === 'password' && password) {
        const salt = randomBytes(32);
        const key = getPasswordKey(password, salt);
        const currentSettings = getAllSettings();
        const json = JSON.stringify(serializeSettings(currentSettings));
        file.encryptionMode = 'password';
        file.encryptedData = encrypt(json, key);
        file.encryptedData.salt = salt.toString('hex');
    } else {
        file.encryptionMode = 'machine';
        const key = getMachineKey();
        const currentSettings = getAllSettings();
        const json = JSON.stringify(serializeSettings(currentSettings));
        file.encryptedData = encrypt(json, key);
        delete file.encryptedData?.salt;
        file.plainData = undefined;
    }
    writeSettingsFile(file);
    settingsCache = null;
}

export function unlockWithPassword(password: string): boolean {
    const file = readSettingsFile();
    if (file.encryptionMode !== 'password' || !file.encryptedData?.salt) {
        return false;
    }
    try {
        const salt = Buffer.from(file.encryptedData.salt, 'hex');
        const key = getPasswordKey(password, salt);
        const decrypted = decrypt(file.encryptedData, key);
        const settings = JSON.parse(decrypted) as Settings;
        settingsCache = settings;
        return true;
    } catch {
        return false;
    }
}

export function lockSettings(): void {
    settingsCache = null;
}

export function isLocked(): boolean {
    const file = readSettingsFile();
    if (file.encryptionMode === 'none' || file.encryptionMode === 'machine') {
        return false;
    }
    return settingsCache === null;
}

export function getEncryptionMode(): 'machine' | 'password' | 'none' {
    const file = readSettingsFile();
    if (file.encryptionMode === 'password' && isLocked()) {
        return 'password';
    }
    return file.encryptionMode;
}

export function resetSettings(): void {
    settingsCache = null;
    const file: SettingsFile = {
        encryptionMode: 'none',
        plainData: serializeSettings(defaultSettings),
    };
    file.plainData!.storage.dataLocation = Utils.paths.userData;
    writeSettingsFile(file);
}

export function clearCache(): number {
    const cacheDir = Utils.paths.userCache;
    let cleared = 0;
    if (existsSync(cacheDir)) {
        try {
            const files = readdirSync(cacheDir);
            for (const file of files) {
                const filePath = join(cacheDir, file);
                const stat = statSync(filePath);
                rmSync(filePath, { recursive: true, force: true });
                cleared += stat.size;
            }
        } catch {
            // Ignore errors
        }
    }
    return cleared;
}

export function getCacheSize(): number {
    const cacheDir = Utils.paths.userCache;
    let size = 0;
    if (existsSync(cacheDir)) {
        try {
            const files = readdirSync(cacheDir);
            for (const file of files) {
                const filePath = join(cacheDir, file);
                const stat = statSync(filePath);
                if (stat.isDirectory()) {
                    size += getDirSize(filePath);
                } else {
                    size += stat.size;
                }
            }
        } catch {
            // Ignore errors
        }
    }
    return size;
}

function getDirSize(dirPath: string): number {
    let size = 0;
    try {
        const files = readdirSync(dirPath);
        for (const file of files) {
            const filePath = join(dirPath, file);
            const stat = statSync(filePath);
            if (stat.isDirectory()) {
                size += getDirSize(filePath);
            } else {
                size += stat.size;
            }
        }
    } catch {
        // Ignore errors
    }
    return size;
}
