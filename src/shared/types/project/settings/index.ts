import type { Provider } from '../../ai/provider';
import type { ThemeSettings } from './appearance/theme';

export type GeneralSettings = {
    enableAutoSave: boolean;
    autoSaveInterval: number;
    enableAutoBackup: boolean;
    autoBackupInterval: number;
    enableAutoSync: boolean;
    autoSyncInterval: number;
    enableAutoUpdate: boolean;
    autoUpdateInterval: number;
    chatViewMode: 'full' | 'truncate' | 'accordion';
    confirmBeforeDelete: boolean;
    autoNamingMethod: 'ai-summarizer' | 'smart-truncation';
    maxContextTokens: number;
    chapterContextMode: 'brief' | 'full';
    dailyTokenLimit: number;
    monthlyTokenLimit: number;
    dailyRequestLimit: number;
    monthlyRequestLimit: number;
};

export type ProjectSettings = {
    defaultProjectsDir: string | null;
    projectDirs: string[];
    openRecentProjectOnStartup: boolean;
    recentProjects: string[];
};

export type AssetLibrarySettings = {
    storagePath: string | null;
    autoCleanupEnabled: boolean;
    cleanupIntervalDays: number;
};

export type AgentProfile = {
    id: string;
    name: string;
    builtin: boolean;
    mode: 'assistant' | 'editor';
    systemPrompt: string;
    defaultModelId: string | null;
    lastUsedModelId: string | null;
    disableToolCalls: boolean;
    disabledTools: string[];
};

/** Fields persisted for built-in profiles; name/mode/prompt live in code. */
export type BuiltinAgentProfileOverride = {
    id: string;
    defaultModelId: string | null;
    lastUsedModelId: string | null;
    disableToolCalls: boolean;
    disabledTools: string[];
};

export type PersistedAgentProfile = BuiltinAgentProfileOverride | AgentProfile;

export const BUILTIN_AGENT_PROFILES: AgentProfile[] = [
    {
        id: 'assistant',
        name: 'Ask',
        builtin: true,
        mode: 'assistant',
        systemPrompt: '',
        defaultModelId: null,
        lastUsedModelId: null,
        disableToolCalls: false,
        disabledTools: [],
    },
    {
        id: 'editor',
        name: 'Write',
        builtin: true,
        mode: 'editor',
        systemPrompt: '',
        defaultModelId: null,
        lastUsedModelId: null,
        disableToolCalls: false,
        disabledTools: [],
    },
];

export type ModelDisplayMode = 'label' | 'alias' | 'both';
export type ProviderSettings = {
    configs: Provider[];
    modelDisplayMode: ModelDisplayMode;
    agentProfiles: AgentProfile[];
    reselectLastUsedModel: boolean;
    profileDefaultModelOverrides: boolean;
    enableLoadedModelsPolling: boolean;
    loadedModelsPollIntervalSec: number;
};

export type PersistedProviderSettings = Omit<
    ProviderSettings,
    'agentProfiles'
> & {
    agentProfiles: PersistedAgentProfile[];
};

export type EmbeddingSettings = {
    enabled: boolean;
    endpoint: string;
    model: string;
    dimension: number;
    chunkSize: number;
    chunkOverlap: number;
    autoIndexOnSave: boolean;
};

export type ContextSource = {
    entityType: string;
    entityId: string;
    label: string;
    score?: number;
};

export type StorageSettings = {
    encryptionMode: 'machine' | 'password';
    dataLocation: string;
    cacheSize: number;
};

export type SidebarConstraints = {
    enableCustomWidthCap: boolean;
    maxLeftWidth: number;
    maxRightWidth: number;
    leftWidth: number;
    rightWidth: number;
    enableAutoExpandLeft: boolean;
    leftPanelCollapsed: boolean;
    rightPanelCollapsed: boolean;
    enableAutoSwitchPanel: boolean;
};

export type AppearanceSettings = {
    theme: ThemeSettings;
    fontSize: number;
    fontFamily: string;
    lineHeight: number;
    sidebarConstraints: SidebarConstraints;
    editorWidthMode: 'full' | 'fixed';
    editorMaxWidth: number;
    previewWidth: number;
    previewPosition: 'left' | 'right';
    themeColors?: Record<string, string>;
};

export type Settings = {
    general: GeneralSettings;
    projects: ProjectSettings;
    assetLibrary: AssetLibrarySettings;
    providers: ProviderSettings;
    storage: StorageSettings;
    appearance: AppearanceSettings;
    embeddings: EmbeddingSettings;
};

export type PersistedSettings = Omit<Settings, 'providers'> & {
    providers: PersistedProviderSettings;
};
