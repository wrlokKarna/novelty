import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    IconArchive,
    IconArrowBackUp,
    IconArrowDown,
    IconArrowUp,
    IconBook,
    IconBuildings,
    IconCheck,
    IconChevronDown,
    IconFiles,
    IconHistory,
    IconLoader2,
    IconMapPin2,
    IconMicrophone,
    IconPaperclip,
    //IconArrowRight,
    IconPlus,
    IconSend,
    IconSettings2,
    IconSwords,
    IconUsers,
    IconX,
} from '@tabler/icons-react';
import type {
    Item,
    Location,
    Project,
    StorySequence,
} from '../../shared/types';
import type {
    AssistantChatMessage,
    AssistantStep,
    ChatMessage,
    NewChatSession,
    ToolStep,
    UserChatMessage,
} from '../../shared/types/ai';
import type { MentionTarget } from '../../shared/types/ai/chat';
import type { Model, Provider } from '../../shared/types/ai/provider';
import type { Chapter } from '../../shared/types/project';
import type {
    Character,
    CompendiumCategory,
    LoreEntry,
    Organization,
} from '../../shared/types/project/compendium';
import type { StoryScene } from '../../shared/types/project/manuscript';
import {
    BUILTIN_AGENT_PROFILES,
    type AgentProfile,
} from '../../shared/types/project/settings';
import type { FieldDefinition } from '../../shared/types/project/templates';
import type { SettingsDialogActiveTab } from '../constants/layout_tabs';
import { getRPC } from '../contexts/RPCContext';
import { useSettings } from '../contexts/SettingsContext';
import SettingsDialog from '../dialogs/variants/SettingsDialog';
import {
    ANALYSIS_COMMANDS,
    COMMAND_MAP,
    EXTRACT_CATEGORY_MAP,
    EXTRACT_COMMANDS,
    SLASH_COMMANDS,
    typeLabels,
} from '../features/ai/constants/chatpanel_consts';
import { useAvailableTools } from '../hooks/useAvailableTools';
import { useSessions } from '../hooks/useSessions';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import {
    AIAbortError,
    chatCompletion,
    checkModelToolSupport,
    getLoadedModelsInProvider,
    getProviderApiUrl,
    getProviderRuntimeParams,
    loadModelInProvider,
    toApiMessages,
    unloadModelInProvider,
} from '../services/ai';
import {
    appendSystemPromptSection,
    buildBaseSystemPrompt,
    buildCreateEntryPrompt,
    buildExtractionPrompt,
    buildStructurePrompt,
    buildTitlePrompt,
} from '../services/chatPromptBuilder';
import { checkEmbeddingsAvailable } from '../services/context_engine_requests';
import { messagesDb, sessionsDb } from '../services/db';
import { parseAllEntryData, parseEntryData } from '../services/entryParser';
import type { ParsedEntry } from '../services/entryParser';
import { filesService } from '../services/files';
import { getTextSource } from '../services/textExtractor';
import type { ExtractionSource } from '../services/textExtractor';
import { getModelDisplayName } from '../utils/ai/helper';
import ContextChips from './ContextChips';
import FloatingSuggestions from './FloatingSuggestions';
import type { SuggestionGroup } from './FloatingSuggestions';
import MessageBubble from './MessageBubble';
import type { RichTextEditorHandle } from './RichTextEditor';
import SceneStructureReviewDialog from './SceneStructureReviewDialog';
import type { ReviewScene, ReviewSequence } from './SceneStructureReviewDialog';
import SessionListView from './SessionListView';
import SystemPromptToggle from './SystemPromptToggle';

function smartTruncate(text: string, maxLen = 50): string {
    const cleaned = text
        .replace(
            /^(hi|hello|hey|okay|ok|please|could you|can you|would you|i want|i need|thanks|thank you|hi there|hey there)[,\s!.]*/i,
            ''
        )
        .trim();
    if (cleaned.length <= maxLen) return cleaned;
    const truncated = cleaned.substring(0, maxLen + 1);
    const lastSpace = truncated.lastIndexOf(' ');
    if (lastSpace > 0) return truncated.substring(0, lastSpace) + '...';
    return cleaned.substring(0, maxLen) + '...';
}

type LoadedModelInfo = {
    providerId: string;
    modelId?: string;
    modelName: string;
    instanceId?: string;
    contextLength?: number;
};

type GlobalLastUsedModel = {
    providerId: string;
    modelId: string;
    modelName: string;
};

const GLOBAL_LAST_USED_MODEL_KEY = 'novelty:globalLastUsedModel';

function readGlobalLastUsedModel(): GlobalLastUsedModel | null {
    try {
        const raw = localStorage.getItem(GLOBAL_LAST_USED_MODEL_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<GlobalLastUsedModel>;
        if (!parsed.providerId || !parsed.modelId || !parsed.modelName) {
            return null;
        }
        return parsed as GlobalLastUsedModel;
    } catch {
        return null;
    }
}

interface ChatPanelProps {
    onToggleCollapse: () => void;
    sessionId?: string;
    onNewSession?: () => void;
    projectId?: string | null;
    project?: Project | null;
    chapters?: Chapter[];
    characters?: Character[];
    locations?: Location[];
    organizations?: Organization[];
    items?: Item[];
    loreEntries?: LoreEntry[];
    scenes?: StoryScene[];
    sequences?: StorySequence[];
    editorRef?: React.RefObject<RichTextEditorHandle | null>;
    onCreateCompendiumEntry?: (
        category: CompendiumCategory,
        name: string,
        templateData: Record<string, unknown>,
        existingId?: string
    ) => Promise<string | null>;
    onExtractEntities?: (
        entries: ParsedEntry[],
        source: ExtractionSource
    ) => void;
    onUpdateCompendium?: (
        entries: ParsedEntry[],
        source: ExtractionSource
    ) => void;
    activeTabId?: string | null;
    activeTabType?: string | null;
    style?: React.CSSProperties;
    resolvedTemplates?: Partial<Record<CompendiumCategory, FieldDefinition[]>>;
    onCreateScenesAndSequences?: (
        scenes: Partial<StoryScene>[],
        sequences: Partial<StorySequence & { sceneIndices: number[] }>[],
        mode: 'create' | 'merge' | 'replace',
        removedIds: string[]
    ) => void;
}

export default function ChatPanel({
    onToggleCollapse,
    onNewSession: _onNewSession,
    style,
    projectId,
    project,
    chapters = [],
    characters = [],
    locations = [],
    organizations = [],
    items = [],
    loreEntries = [],
    scenes = [],
    sequences = [],
    editorRef,
    onCreateCompendiumEntry,
    onExtractEntities,
    onUpdateCompendium,
    activeTabId,
    activeTabType,
    resolvedTemplates,
    onCreateScenesAndSequences,
}: ChatPanelProps) {
    const { settings, updateProviderConf, updateAgentProfile } = useSettings();
    const availableTools = useAvailableTools();

    const rpc = getRPC();
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [mode, setMode] = useState<'assistant' | 'editor'>('assistant');
    const [expandedMessages, setExpandedMessages] = useState<Set<string>>(
        new Set()
    );
    const [lastCopiedId, setLastCopiedId] = useState<string | null>(null);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const [showJumpToPrompt, setShowJumpToPrompt] = useState(false);
    const [showScrollBottom, setShowScrollBottom] = useState(false);
    const [activeView, setActiveView] = useState<
        'chat' | 'history' | 'archive'
    >('chat');
    const [showSettings, setShowSettings] = useState(false);
    const [settingsRoute, setSettingsRoute] = useState<
        | {
              tab: SettingsDialogActiveTab;
              section?: string;
              focus?: string;
              profileId?: string;
          }
        | undefined
    >(undefined);

    // Agent profile state
    const agentProfiles = useMemo<AgentProfile[]>(
        () =>
            settings?.providers?.agentProfiles?.length
                ? settings.providers.agentProfiles
                : BUILTIN_AGENT_PROFILES,
        [settings?.providers?.agentProfiles]
    );
    const [activeProfileId, setActiveProfileId] = useState<string>('assistant');
    const activeProfile = useMemo<AgentProfile>(
        () =>
            agentProfiles.find((p) => p.id === activeProfileId) ??
            agentProfiles[0] ??
            BUILTIN_AGENT_PROFILES[0],
        [agentProfiles, activeProfileId]
    );
    const [showProfileDropdown, setShowProfileDropdown] = useState(false);
    const [profileSearch, setProfileSearch] = useState('');
    const profileDropdownRef = useRef<HTMLDivElement>(null);
    const [showModelDropdown, setShowModelDropdown] = useState(false);
    const modelDropdownRef = useRef<HTMLDivElement>(null);
    const [isToolAvailable, setIsToolAvailable] = useState(false);
    const effectiveToolEnabled =
        isToolAvailable && !activeProfile.disableToolCalls;
    const allowedToolNames = useMemo(() => {
        if (!availableTools.length || !activeProfile.disabledTools.length) {
            return undefined;
        }
        return availableTools
            .map((t) => t.name)
            .filter((name) => !activeProfile.disabledTools.includes(name));
    }, [availableTools, activeProfile.disabledTools]);

    const enabledProviders = useMemo(() => {
        return (
            settings?.providers?.configs.filter(
                (provider) => provider.enabled
            ) ?? []
        );
    }, [settings?.providers?.configs]);

    const enabledModels = useMemo(() => {
        return enabledProviders.reduce<Record<string, Model[]>>(
            (acc, provider) => {
                acc[provider.id] = provider.models.filter(
                    (model) => model.enabled
                );
                return acc;
            },
            {}
        );
    }, [enabledProviders]);

    const [selectedModel, setSelectedModel] = useState<string>('');

    const profileModelSignatureRef = useRef<string>('');
    useEffect(() => {
        if (!settings) return;
        const profile = agentProfiles.find((p) => p.id === activeProfileId);
        if (!profile) return;

        const signature = [
            activeProfileId,
            settings.providers.reselectLastUsedModel,
            settings.providers.profileDefaultModelOverrides,
            profile.defaultModelId ?? '',
        ].join('|');
        if (profileModelSignatureRef.current === signature) return;
        profileModelSignatureRef.current = signature;

        const availableModelIds = enabledProviders.flatMap(
            (p) => enabledModels[p.id]?.map((m) => m.id) ?? []
        );
        const isAvailable = (id?: string | null) =>
            !!id && availableModelIds.includes(id);

        if (
            settings.providers.profileDefaultModelOverrides &&
            isAvailable(profile.defaultModelId)
        ) {
            setSelectedModel(profile.defaultModelId!);
        } else if (
            settings.providers.reselectLastUsedModel &&
            isAvailable(profile.lastUsedModelId)
        ) {
            setSelectedModel(profile.lastUsedModelId!);
        }
    }, [
        settings,
        agentProfiles,
        activeProfileId,
        enabledProviders,
        enabledModels,
    ]);

    useEffect(() => {
        if (!showProfileDropdown) return;
        const handlePointerDown = (e: MouseEvent) => {
            if (
                profileDropdownRef.current &&
                !profileDropdownRef.current.contains(e.target as Node)
            ) {
                setShowProfileDropdown(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setShowProfileDropdown(false);
        };
        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [showProfileDropdown]);

    useEffect(() => {
        if (!showModelDropdown) return;
        const handlePointerDown = (e: MouseEvent) => {
            if (
                modelDropdownRef.current &&
                !modelDropdownRef.current.contains(e.target as Node)
            ) {
                setShowModelDropdown(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setShowModelDropdown(false);
        };
        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [showModelDropdown]);

    // needs refactor
    const enabledModel = useMemo(() => {
        const matchedProvider = enabledProviders.find((p) =>
            p.models.some((m) => m.id === selectedModel)
        ) ?? {
            id: 'local',
            label: 'Local',
            url: {
                base: '',
                endpoint: { type: 'lm-studio', value: '/v1' },
            },
            models: [],
            enabled: true,
        };

        console.log('matchedProvider1', matchedProvider);
        return {
            provider: matchedProvider,
            activeModelId: selectedModel,
        };
    }, [selectedModel, enabledProviders]);
    //console.log('enabledModel', enabledModel);

    const getMessageModelLabel = (modelId?: string | null) => {
        if (!modelId) return undefined;
        const model = (settings?.providers?.configs ?? [])
            .flatMap((provider) => provider.models)
            .find((m) => m.id === modelId);
        if (!model) return modelId;
        return getModelDisplayName(
            model,
            settings?.providers?.modelDisplayMode ?? 'label'
        );
    };

    /*
    return {
        provider: enabledProviders.find((p) =>
            p.models.find((m) => m.id === selectedModel)
        ) ?? {
            id: 'local',
            label: 'Local',
                url: {
                    base: '',
                    endpoint: { type: 'lm-studio', value: '/v1' },
                },
                models: [],
                enabled: true,
            },
            activeModelId: selectedModel,
            };
            }, [selectedModel, enabledProviders, enabledModels]);
    console.log('enabledModel', enabledModel);
*/
    /*
    console.log(
        Object.entries(enabledModels).flatMap(([p, ms]) =>
            ms.filter((m) => m.enabled)
        ),
        enabledProviders.flatMap((provider) =>
            provider.models.filter((model) => model.enabled)
        ) ?? []
    );
    */

    const getPlaceholderText = () => {
        if (settings?.providers?.configs?.length === 0) {
            return 'Add a Provider';
        }
        if (enabledProviders.length === 0) {
            return 'Enable a Provider';
        }
        const hasAnyEnabledModels = Object.values(enabledModels).some(
            (models) => models.length > 0
        );
        if (!hasAnyEnabledModels) {
            return 'Enable Models';
        }
        return 'Select a Model';
    };

    // Model load/unload action state
    const [loadedModel, setLoadedModel] = useState<LoadedModelInfo | null>(
        null
    );
    const [isContextTooltipPinned, setIsContextTooltipPinned] = useState(false);
    const [isContextTooltipHovered, setIsContextTooltipHovered] =
        useState(false);
    const contextRingContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isContextTooltipPinned) return;
        const handleDismiss = (event: Event) => {
            if (
                event.type === 'keydown' &&
                (event as KeyboardEvent).key !== 'Escape'
            ) {
                return;
            }
            if (
                event.type === 'pointerdown' &&
                contextRingContainerRef.current?.contains(event.target as Node)
            ) {
                return;
            }
            setIsContextTooltipPinned(false);
        };
        document.addEventListener('pointerdown', handleDismiss);
        document.addEventListener('keydown', handleDismiss);
        return () => {
            document.removeEventListener('pointerdown', handleDismiss);
            document.removeEventListener('keydown', handleDismiss);
        };
    }, [isContextTooltipPinned]);
    const [loadingModelTarget, setLoadingModelTarget] =
        useState<LoadedModelInfo | null>(null);
    const [modelActionStatus, setModelActionStatus] = useState<string>('');
    const modelStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
        null
    );
    const [globalLastUsedModel, setGlobalLastUsedModel] =
        useState<GlobalLastUsedModel | null>(() => readGlobalLastUsedModel());

    const setTransientModelStatus = useCallback((status: string) => {
        setModelActionStatus(status);
        if (modelStatusTimerRef.current) {
            clearTimeout(modelStatusTimerRef.current);
            modelStatusTimerRef.current = null;
        }
        if (status) {
            modelStatusTimerRef.current = setTimeout(() => {
                setModelActionStatus('');
                modelStatusTimerRef.current = null;
            }, 3000);
        }
    }, []);

    useEffect(() => {
        return () => {
            if (modelStatusTimerRef.current) {
                clearTimeout(modelStatusTimerRef.current);
            }
        };
    }, []);

    const rememberGlobalLastUsedModel = useCallback(
        (info: GlobalLastUsedModel) => {
            setGlobalLastUsedModel(info);
            try {
                localStorage.setItem(
                    GLOBAL_LAST_USED_MODEL_KEY,
                    JSON.stringify(info)
                );
            } catch {
                /* ignore storage errors */
            }
        },
        []
    );

    const findModelTarget = useCallback(
        (modelId?: string | null) => {
            if (!modelId) return null;
            const provider = enabledProviders.find((p) =>
                enabledModels[p.id]?.some((m) => m.id === modelId)
            );
            const model = provider
                ? enabledModels[provider.id]?.find((m) => m.id === modelId)
                : undefined;
            if (!provider || !model) return null;
            return { provider, model };
        },
        [enabledProviders, enabledModels]
    );

    // Discover models already loaded in the provider (/api/ps or LM Studio /api/v1/models).
    const [isCheckingLoadedModels, setIsCheckingLoadedModels] = useState(false);
    const loadedModelsPollInFlightRef = useRef(false);
    const lastLoadedModelsCheckRef = useRef(0);
    const loadedModelRef = useRef<LoadedModelInfo | null>(loadedModel);
    loadedModelRef.current = loadedModel;

    const refreshLoadedModels = useCallback(async () => {
        if (
            loadedModelsPollInFlightRef.current ||
            loadingModelTarget ||
            (typeof document !== 'undefined' && document.hidden)
        ) {
            return;
        }
        loadedModelsPollInFlightRef.current = true;
        lastLoadedModelsCheckRef.current = Date.now();
        setIsCheckingLoadedModels(true);
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        try {
            const results = await Promise.race([
                Promise.all(
                    enabledProviders.map(async (provider) => ({
                        provider,
                        ...(await getLoadedModelsInProvider(provider)),
                    }))
                ),
                new Promise<null>((resolve) => {
                    timeoutId = setTimeout(() => resolve(null), 5000);
                }),
            ]);
            if (!results) return;
            const currentLoaded = loadedModelRef.current;
            const supportedResults = results.filter((r) => r.supported);
            const findLoadedMatch = (providerId: string, names: string[]) =>
                enabledModels[providerId]?.find((m) =>
                    names.some(
                        (name) =>
                            name === m.label ||
                            name === m.id ||
                            name.startsWith(`${m.label}:`)
                    )
                );

            const orderedResults = [
                ...supportedResults.filter(
                    (r) => r.provider.id === currentLoaded?.providerId
                ),
                ...supportedResults.filter(
                    (r) => r.provider.id !== currentLoaded?.providerId
                ),
            ];
            for (const {
                provider,
                names,
                instanceIds,
                contextLengths,
            } of orderedResults) {
                const match = findLoadedMatch(provider.id, names);
                if (match) {
                    const matchedName = names.find(
                        (name) =>
                            name === match.label ||
                            name === match.id ||
                            name.startsWith(`${match.label}:`)
                    );
                    const instanceId = matchedName
                        ? (instanceIds[matchedName] ?? instanceIds[match.label])
                        : instanceIds[match.label];
                    const contextLength =
                        (matchedName
                            ? contextLengths[matchedName]
                            : undefined) ??
                        contextLengths[match.label] ??
                        contextLengths[match.id] ??
                        (instanceId ? contextLengths[instanceId] : undefined);
                    const next: LoadedModelInfo = {
                        providerId: provider.id,
                        modelId: match.id,
                        modelName: match.label,
                        instanceId,
                        contextLength,
                    };
                    if (
                        currentLoaded?.providerId !== next.providerId ||
                        currentLoaded?.modelId !== next.modelId ||
                        currentLoaded?.instanceId !== next.instanceId ||
                        currentLoaded?.contextLength !== next.contextLength
                    ) {
                        setLoadedModel(next);
                    }
                    return;
                }
            }

            if (
                currentLoaded &&
                supportedResults.some(
                    (r) => r.provider.id === currentLoaded.providerId
                )
            ) {
                setLoadedModel(null);
            }
        } catch (error) {
            console.warn('[loaded models] check failed:', error);
        } finally {
            if (timeoutId) clearTimeout(timeoutId);
            loadedModelsPollInFlightRef.current = false;
            setIsCheckingLoadedModels(false);
        }
    }, [enabledProviders, enabledModels, loadingModelTarget]);

    useEffect(() => {
        void refreshLoadedModels();
    }, [refreshLoadedModels]);

    useEffect(() => {
        if (!settings?.providers.enableLoadedModelsPolling || !loadedModel) {
            return;
        }
        const intervalSec = Math.max(
            5,
            settings.providers.loadedModelsPollIntervalSec || 15
        );
        const timer = setInterval(() => {
            void refreshLoadedModels();
        }, intervalSec * 1000);
        return () => clearInterval(timer);
    }, [
        refreshLoadedModels,
        loadedModel,
        settings?.providers.enableLoadedModelsPolling,
        settings?.providers.loadedModelsPollIntervalSec,
    ]);

    const handleLoadedModelsFocusCheck = useCallback(() => {
        if (loadedModelRef.current) return;
        if (Date.now() - lastLoadedModelsCheckRef.current < 2000) return;
        void refreshLoadedModels();
    }, [refreshLoadedModels]);

    // Selecting a model does not load it; only refresh the tool-capability flag.
    useEffect(() => {
        const target = findModelTarget(selectedModel);
        if (!target) {
            setIsToolAvailable(false);
            return;
        }
        let cancelled = false;
        void checkModelToolSupport(
            getProviderApiUrl(target.provider),
            target.model.label
        ).then((supported) => {
            if (!cancelled) setIsToolAvailable(supported);
        });
        return () => {
            cancelled = true;
        };
    }, [selectedModel, findModelTarget]);

    const loadModel = useCallback(
        async (target: { provider: Provider; model: Model }) => {
            const label = target.model.label;
            setLoadingModelTarget({
                providerId: target.provider.id,
                modelId: target.model.id,
                modelName: label,
            });
            setTransientModelStatus('');
            try {
                const result = await loadModelInProvider(
                    target.provider,
                    label
                );
                if (!result.loaded) {
                    setIsToolAvailable(false);
                    setTransientModelStatus(`Failed to load ${label}`);
                    return false;
                }
                const toolSupported = await checkModelToolSupport(
                    getProviderApiUrl(target.provider),
                    label
                );
                setIsToolAvailable(toolSupported);
                setLoadedModel({
                    providerId: target.provider.id,
                    modelId: target.model.id,
                    modelName: label,
                    instanceId: result.instanceId,
                });
                return true;
            } catch (error) {
                console.error('Failed to load model:', error);
                setIsToolAvailable(false);
                setTransientModelStatus(`Failed to load ${label}`);
                return false;
            } finally {
                setLoadingModelTarget(null);
            }
        },
        [setTransientModelStatus]
    );

    const resolveReloadTarget = useCallback(() => {
        // Global toggle on: profile's last used model overrides.
        if (settings?.providers.reselectLastUsedModel) {
            const profileTarget = findModelTarget(
                activeProfile.lastUsedModelId
            );
            if (profileTarget) return profileTarget;
        }

        // Otherwise use the global last used model if it is still loaded.
        const globalMatchesLoaded =
            globalLastUsedModel &&
            loadedModel &&
            globalLastUsedModel.providerId === loadedModel.providerId &&
            (globalLastUsedModel.modelId === loadedModel.modelId ||
                globalLastUsedModel.modelName === loadedModel.modelName);
        if (globalMatchesLoaded) {
            const globalTarget = findModelTarget(globalLastUsedModel.modelId);
            if (globalTarget) return globalTarget;
        }

        // Fall back to the last model used in this session.
        const lastSessionModel = [...messages]
            .reverse()
            .find((m) => m.role === 'assistant' && m.model)?.model;
        const sessionTarget = findModelTarget(lastSessionModel);
        if (sessionTarget) return sessionTarget;

        return findModelTarget(selectedModel);
    }, [
        settings?.providers.reselectLastUsedModel,
        activeProfile.lastUsedModelId,
        globalLastUsedModel,
        loadedModel,
        messages,
        selectedModel,
        findModelTarget,
    ]);

    const handleLoadSelectedModel = () => {
        const target = findModelTarget(selectedModel);
        if (target) void loadModel(target);
    };

    const handleReloadLastUsedModel = () => {
        const target = resolveReloadTarget();
        if (!target) return;
        setSelectedModel(target.model.id);
        void loadModel(target);
    };

    const handleUnloadLoadedModel = async () => {
        if (!loadedModel) return;
        const provider = enabledProviders.find(
            (p) => p.id === loadedModel.providerId
        );
        if (!provider) return;
        setTransientModelStatus('');
        const ok = await unloadModelInProvider(
            provider,
            loadedModel.modelName,
            loadedModel.instanceId
        );
        if (ok) {
            setLoadedModel(null);
        } else {
            setTransientModelStatus(
                `Failed to unload ${loadedModel.modelName}`
            );
        }
    };

    // Slash command state
    const [showSlashPopup, setShowSlashPopup] = useState(false);
    const [slashSearchTerm, setSlashSearchTerm] = useState('');
    const slashTriggerPos = useRef<number | null>(null);

    // @-mention state
    const [showAtPopup, setShowAtPopup] = useState(false);
    const [atSearchTerm, setAtSearchTerm] = useState('');
    const [mentions, setMentions] = useState<MentionTarget[]>([]);
    const [fileAttachments, setFileAttachments] = useState<
        { path: string; label: string }[]
    >([]);
    const [customSystemPrompt, setCustomSystemPrompt] = useState(
        project?.systemPrompt || ''
    );
    const [pendingEntryData, setPendingEntryData] = useState<
        Record<string, ParsedEntry>
    >({});
    const [creatingEntryId, setCreatingEntryId] = useState<string | null>(null);
    const [slashCommandTargets, setSlashCommandTargets] = useState<
        Record<string, { category: CompendiumCategory; name: string }>
    >({});
    const [pendingStructureData, setPendingStructureData] = useState<
        Record<
            string,
            {
                scenes: StoryScene[];
                sequences: StorySequence & { sceneIndices: number[] }[];
                mode: 'create' | 'merge' | 'replace';
            }
        >
    >({});
    const [structureDialogOpen, setStructureDialogOpen] = useState(false);
    const [structureDialogData, setStructureDialogData] = useState<{
        msgId: string;
        scenes: ReviewScene[];
        sequences: ReviewSequence[];
        mode: 'create' | 'merge' | 'replace';
    } | null>(null);
    const [embeddingsAvailable, setEmbeddingsAvailable] = useState(false);

    useEffect(() => {
        checkEmbeddingsAvailable()
            .then(setEmbeddingsAvailable)
            .catch(() => setEmbeddingsAvailable(false));
    }, []);

    useEffect(() => {
        setCustomSystemPrompt(project?.systemPrompt ?? '');
    }, [project?.id, project?.systemPrompt]);

    const typeIcons: Record<MentionTarget['type'], React.ReactNode> = {
        chapter: <IconFiles size={14} />,
        character: <IconUsers size={14} />,
        location: <IconMapPin2 size={14} />,
        organization: <IconBuildings size={14} />,
        item: <IconSwords size={14} />,
        lore: <IconBook size={14} />,
        scene: <IconFiles size={14} />,
        sequence: <IconFiles size={14} />,
    };

    const messagesRef = useRef<HTMLDivElement>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const lastUserMsgRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const atTriggerPos = useRef<{ start: number; end: number } | null>(null);
    const streamedContentRef = useRef('');
    const streamedReasoningRef = useRef('');
    const streamedStepsRef = useRef<AssistantStep[]>([]);
    const streamStartRef = useRef(0);
    const rafIdRef = useRef<number | null>(null);
    const isStreamingRef = useRef(false);
    const abortControllerRef = useRef<AbortController | null>(null);
    const sessionLoadRequestRef = useRef(0);

    useEffect(() => {
        const ta = inputRef.current;
        if (ta) {
            ta.style.height = 'auto';
            ta.style.height = Math.min(ta.scrollHeight, 240) + 'px';
        }
    }, [input]);
    const prevMessagesLength = useRef(0);

    const {
        sessions,
        setSessions,
        //activeSessions,
        sortDescActiveSessions,
        archivedSessions,
        activeSessionId,
        setActiveSessionId,
        createSession,
        renameSession,
        archiveSession,
        unarchiveSession,
        deleteSession,
        updateSession,
    } = useSessions(projectId);
    const viewMode = settings?.general.chatViewMode ?? 'full';

    const scrollToBottom = useCallback(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    const prevStreamLenRef = useRef(0);
    const [voiceInterim, setVoiceInterim] = useState('');
    const voice = useSpeechRecognition(
        useCallback((text: string) => {
            setInput((prev) => prev + text);
        }, []),
        useCallback((text: string) => {
            setVoiceInterim(text);
        }, [])
    );

    useEffect(() => {
        const lenChanged = messages.length > prevMessagesLength.current;
        if (lenChanged) {
            scrollToBottom();
        }
        // Also scroll during streaming content updates
        if (isLoading && messages.length > 0) {
            const last = messages[messages.length - 1];
            if (last.role === 'assistant') {
                const currentLen = last.content[0].length;
                if (currentLen > prevStreamLenRef.current + 5) {
                    prevStreamLenRef.current = currentLen;
                    scrollToBottom();
                }
            }
        }
        prevMessagesLength.current = messages.length;
    }, [messages, isLoading, scrollToBottom]);

    const streamingUpdate = useCallback(
        (assistantId: string, content: string) => {
            setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last.role === 'assistant' && last.id === assistantId) {
                    updated[updated.length - 1] = {
                        ...last,
                        content: [content],
                    } as AssistantChatMessage;
                }
                return updated;
            });
        },
        []
    );

    const streamingUpdateReasoning = useCallback(
        (assistantId: string, reasoning: string) => {
            setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last.role === 'assistant' && last.id === assistantId) {
                    updated[updated.length - 1] = {
                        ...last,
                        reasoning,
                    } as AssistantChatMessage;
                }
                return updated;
            });
        },
        []
    );

    const streamingUpdateSteps = useCallback(
        (assistantId: string, steps: AssistantStep[]) => {
            setMessages((prev) => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                if (last.role === 'assistant' && last.id === assistantId) {
                    updated[updated.length - 1] = {
                        ...last,
                        steps,
                    } as AssistantChatMessage;
                }
                return updated;
            });
        },
        []
    );

    const streamingUpdateDuration = useCallback(
        (assistantId: string, durationMs: number) => {
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === assistantId && m.role === 'assistant'
                        ? { ...m, durationMs }
                        : m
                )
            );
        },
        []
    );

    const appendReasoningChunk = (chunk: string) => {
        streamedReasoningRef.current += chunk;
        const steps = streamedStepsRef.current;
        const last = steps[steps.length - 1];
        if (last && last.type === 'reasoning') {
            steps[steps.length - 1] = {
                type: 'reasoning',
                content: last.content + chunk,
            };
        } else {
            steps.push({ type: 'reasoning', content: chunk });
        }
    };

    const upsertToolStep = (step: ToolStep) => {
        const steps = streamedStepsRef.current;
        const index = steps.findIndex(
            (existing) => existing.type === 'tool' && existing.id === step.id
        );
        if (index >= 0) {
            steps[index] = step;
        } else {
            steps.push(step);
        }
    };

    let chatErrorMessages: string = '';
    let prevCompletionTokens: number;

    const updateMessageToken = useCallback(
        async (id: string, completionTokens: number) => {
            await messagesDb.update(id, {
                completionTokens,
            } as Partial<ChatMessage>);
            setMessages((prev) =>
                prev.map((s) => (s.id === id ? { ...s, completionTokens } : s))
            );
        },
        []
    );

    const handleSubmit = async (prompt?: string) => {
        const text = (prompt ?? input).trim();
        if (
            !text ||
            isLoading ||
            isCheckingLoadedModels ||
            isStreamingRef.current
        ) {
            return;
        }

        /*
        try {
            console.log(text);
            const result = await rpc.request['ai:process-prompt']({
                prompt: text,
                model: selectedModel,
            });
            console.log('handleSubmit result', result);
        } catch (err) {
            console.log('RPC Error:', err);
        }
        */

        let sessionId = activeSessionId;
        let sessionIsManuallyNamed: boolean;

        if (!sessionId) {
            const session = await createSession();
            sessionId = session.id;
            sessionIsManuallyNamed = session.isManuallyNamed;
            setActiveSessionId(sessionId);
        } else {
            const existing = sessions.find((s) => s.id === activeSessionId);
            sessionIsManuallyNamed = existing?.isManuallyNamed ?? true;
        }

        // Build system prompt with context
        let systemPromptMessage: { role: 'system'; content: string } | null =
            null;
        if (project) {
            const parsedMentions: MentionTarget[] = [];
            const mentionPattern = /@(\w+):([\w-]+)/g;
            let match;
            while ((match = mentionPattern.exec(text)) !== null) {
                const type = match[1] as MentionTarget['type'];
                const id = match[2];
                if (
                    [
                        'chapter',
                        'character',
                        'location',
                        'organization',
                        'item',
                        'lore',
                        'scene',
                        'sequence',
                    ].includes(type)
                ) {
                    const existing = mentions.find(
                        (m) => m.id === id && m.type === type
                    );
                    parsedMentions.push(
                        existing || { type, id, label: '', mode: 'brief' }
                    );
                }
            }

            const fileContents: string[] = [];
            for (const f of fileAttachments) {
                try {
                    const content = await filesService.readContent(f.path);
                    if (content != null)
                        fileContents.push(
                            `\n[Attached file: "${f.label}"]\n${content}`
                        );
                } catch {
                    /* skip */
                }
            }

            const chapterContextMode =
                settings?.general.chapterContextMode ?? 'brief';
            const maxContextTokens = settings?.general.maxContextTokens ?? 8000;

            const ctxResult = await buildBaseSystemPrompt({
                project,
                projectId: project.id,
                userMessage: text,
                currentChapterId:
                    activeTabType === 'chapter'
                        ? (activeTabId ?? undefined)
                        : undefined,
                embeddingsAvailable,
                embeddingsEnabled: !!settings?.embeddings?.enabled,
                mentions: parsedMentions,
                fileContents,
                customPrompt: customSystemPrompt || null,
                chapterContextMode,
                maxContextTokens,
                chapters,
                characters,
                locations,
                organizations,
                items,
                loreEntries,
                scenes,
                sequences,
                resolvedTemplates,
                supportsTools: enabledModel.provider.models.find(
                    (m) => m.id === enabledModel.activeModelId
                )?.supportsTools,
            });

            if (ctxResult.systemPrompt) {
                systemPromptMessage = {
                    role: 'system',
                    content: ctxResult.systemPrompt,
                };
            }
        }

        if (activeProfile.systemPrompt.trim()) {
            systemPromptMessage = {
                role: 'system',
                content: appendSystemPromptSection(
                    systemPromptMessage?.content,
                    activeProfile.systemPrompt
                ),
            };
        }

        // --- Slash command detection ---
        let slashTarget: { category: CompendiumCategory; name: string } | null =
            null;
        let displayText = text;
        let extractionSource: ExtractionSource | null = null;
        let isExtractCommand = false;
        let isUpdateCommand = false;

        const cmdMatch = text.match(/^\/(\w+)(?:\s+(.+))?/);
        const command = cmdMatch ? cmdMatch[1].toLowerCase() : '';
        const cmdArgs = cmdMatch?.[2]?.trim() ?? '';
        const isCreateCommand = COMMAND_MAP[command] !== undefined;

        let isAnalysisCommand = false;
        let analysisResult: {
            scenes: StoryScene[];
            sequences: StorySequence & { sceneIndices: number[] }[];
        } | null;
        let structureMode: 'create' | 'merge' | 'replace' = 'create';
        let analysisInput = '';
        let modificationContext: string | undefined;

        if (ANALYSIS_COMMANDS.has(command)) {
            isAnalysisCommand = true;
            displayText = 'Analyzing chapter structure...';

            const chapterContext = (() => {
                const chId = activeTabType === 'chapter' ? activeTabId : null;
                if (!chId) return null;
                const ch = chapters.find((c) => c.id === chId);
                if (!ch) return null;

                let summary: string;
                try {
                    const parsed = JSON.parse(ch.outline || '{}');
                    summary = parsed.summary || '';
                } catch {
                    summary = '';
                }

                const chapterScenes = scenes.filter(
                    (s) => s.chapterId === chId
                );
                const chapterSequences = sequences.filter(
                    (s) => s.chapterId === chId
                );

                return {
                    title: ch.title,
                    summary,
                    content: ch.content || '',
                    scenes: chapterScenes,
                    sequences: chapterSequences,
                };
            })();

            const userInput = cmdArgs;
            const parts: string[] = [];
            if (chapterContext) {
                parts.push(`Chapter: "${chapterContext.title}"`);
                if (chapterContext.summary)
                    parts.push(`Summary: ${chapterContext.summary}`);
                if (chapterContext.content)
                    parts.push(`Content:\n${chapterContext.content}`);
                if (chapterContext.sequences.length > 0) {
                    parts.push('\nExisting sequences:');
                    for (const seq of chapterContext.sequences) {
                        parts.push(
                            `  - "${seq.title}"${seq.summary ? `: ${seq.summary}` : ''}`
                        );
                    }
                }
                if (chapterContext.scenes.length > 0) {
                    parts.push('\nExisting scenes:');
                    for (const sc of chapterContext.scenes) {
                        parts.push(
                            `  - "${sc.title}"${sc.summary ? `: ${sc.summary}` : ''}`
                        );
                    }
                }
            }
            if (userInput) parts.push(`\nAdditional context: ${userInput}`);

            analysisInput = parts.join('\n');

            if (systemPromptMessage) {
                if (command === 'modifystructure') {
                    structureMode = 'merge';
                    const idParts: string[] = [];
                    if (chapterContext) {
                        idParts.push(`Chapter: "${chapterContext.title}"`);
                        if (chapterContext.summary)
                            idParts.push(`Summary: ${chapterContext.summary}`);
                        if (chapterContext.content)
                            idParts.push(`Content:\n${chapterContext.content}`);
                        if (chapterContext.sequences.length > 0) {
                            idParts.push('\nCurrent structure — Sequences:');
                            for (const seq of chapterContext.sequences) {
                                idParts.push(
                                    `  [Sequence: "${seq.title}" (id: ${seq.id})]\n    summary: ${seq.summary || '(none)'}`
                                );
                            }
                        }
                        if (chapterContext.scenes.length > 0) {
                            idParts.push('\nCurrent structure — Scenes:');
                            for (const sc of chapterContext.scenes) {
                                idParts.push(
                                    `  [Scene: "${sc.title}" (id: ${sc.id})]\n    summary: ${sc.summary || '(none)'}\n    sequence: ${sc.sequenceId || 'none (chapter-level)'}`
                                );
                            }
                        }
                    }
                    if (userInput)
                        idParts.push(
                            `\nWriter's modification request: ${userInput}`
                        );
                    modificationContext = idParts.join('\n');
                }
            }
        }

        if (ANALYSIS_COMMANDS.has(command) && systemPromptMessage) {
            const structurePrompt = buildStructurePrompt({
                command,
                analysisInput,
                modificationContext,
            });
            structureMode = structurePrompt.mode;
            systemPromptMessage.content = appendSystemPromptSection(
                systemPromptMessage.content,
                structurePrompt.prompt
            );
        }

        if (isCreateCommand || EXTRACT_COMMANDS.has(command)) {
            const category = COMMAND_MAP[command];

            if (EXTRACT_COMMANDS.has(command)) {
                isExtractCommand = command !== 'updatecompendium';
                isUpdateCommand = command === 'updatecompendium';
                const extractCategory = EXTRACT_CATEGORY_MAP[command] || null;
                const args = cmdArgs;

                // Parse @-mention chapter reference from args
                let mentionChapterId: string | null = null;
                const mentionMatch = args.match(/@chapter:([\w-]+)/);
                if (mentionMatch) mentionChapterId = mentionMatch[1];
                const cleanArgs = args.replace(/@chapter:[\w-]+/g, '').trim();

                displayText = isUpdateCommand
                    ? `Update compendium from text${cleanArgs ? `: ${cleanArgs}` : ''}`
                    : `Extract ${extractCategory ?? 'all entities'} from text${cleanArgs ? `: ${cleanArgs}` : ''}`;

                if (systemPromptMessage) {
                    const existingContext = isUpdateCommand
                        ? `\nExisting characters: ${characters.map((c) => `${c.name} (id:${c.id})`).join(', ')}\nExisting locations: ${locations.map((l) => `${l.name} (id:${l.id})`).join(', ')}\nExisting organizations: ${organizations.map((o) => `${o.name} (id:${o.id})`).join(', ')}\nExisting items: ${items.map((i) => `${i.name} (id:${i.id})`).join(', ')}\nExisting lore entries: ${loreEntries.map((le) => `${le.name} (id:${le.id})`).join(', ')}`
                        : '';
                    systemPromptMessage.content = appendSystemPromptSection(
                        systemPromptMessage.content,
                        buildExtractionPrompt({
                            category: extractCategory,
                            isUpdate: isUpdateCommand,
                            existingContext,
                        })
                    );
                }

                // Get text source for extraction
                try {
                    extractionSource = await getTextSource({
                        editorRef,
                        activeTabId: activeTabId ?? null,
                        activeTabType: activeTabType ?? null,
                        chapters,
                        mentionChapterId,
                    });
                } catch (e) {
                    console.error('Failed to get text source:', e);
                }

                if (extractionSource?.text) {
                    if (systemPromptMessage) {
                        systemPromptMessage.content += `\n\nText to analyze (${extractionSource.label}):\n\n${extractionSource.text}`;
                    }
                } else {
                    displayText =
                        'No text available for extraction. Open a chapter or select text first.';

                    // needs refactor
                    console.log('chatpanel 938: displaytext', displayText);
                    setIsLoading(false);
                    isStreamingRef.current = false;
                    return;
                }
            } else if (category) {
                const commaIdx = cmdArgs.indexOf(',');
                const cmdName =
                    commaIdx > 0
                        ? cmdArgs.substring(0, commaIdx).trim()
                        : cmdArgs.trim();
                const description =
                    commaIdx > 0 ? cmdArgs.substring(commaIdx + 1).trim() : '';

                slashTarget = { category, name: cmdName };
                displayText = `Create ${category}: ${cmdName}${description ? ` — "${description}"` : ''}`;

                if (systemPromptMessage) {
                    systemPromptMessage.content = appendSystemPromptSection(
                        systemPromptMessage.content,
                        buildCreateEntryPrompt({
                            category,
                            name: cmdName,
                            description,
                        })
                    );
                }
            }
        }

        const userMessage: UserChatMessage = {
            id: crypto.randomUUID(),
            sessionId,
            role: 'user',
            content: displayText,
            mode,
            timestamp: new Date().toISOString(),
        };

        const assistantId = crypto.randomUUID();

        const assistantMessage: AssistantChatMessage = {
            id: assistantId,
            sessionId,
            role: 'assistant',
            content: [''],
            completionTokens: 0,
            reasoning: '',
            steps: [],
            currentVariantIndex: 0,
            model: enabledModel.activeModelId || '',
            mode,
            timestamp: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, userMessage, assistantMessage]);
        setInput('');
        setMentions([]);
        setFileAttachments([]);
        setIsLoading(true);
        isStreamingRef.current = true;

        if (enabledModel.activeModelId) {
            if (activeProfile.lastUsedModelId !== enabledModel.activeModelId) {
                void updateAgentProfile(activeProfile.id, {
                    lastUsedModelId: enabledModel.activeModelId,
                });
            }
            const usedTarget = findModelTarget(enabledModel.activeModelId);
            if (usedTarget) {
                rememberGlobalLastUsedModel({
                    providerId: usedTarget.provider.id,
                    modelId: usedTarget.model.id,
                    modelName: usedTarget.model.label,
                });
            }
        }

        try {
            messagesDb.create({
                sessionId,
                id: userMessage.id,
                role: userMessage.role,
                content: userMessage.content,
                mode,
            });

            const touchedSession = await sessionsDb.update(
                sessionId,
                {} as Partial<NewChatSession>
            );
            if (touchedSession) {
                setSessions((prev) =>
                    prev.map((s) =>
                        s.id === sessionId
                            ? { ...s, updatedAt: touchedSession.updatedAt }
                            : s
                    )
                );
            }

            const provider = enabledModel.provider;

            const endpoint =
                getProviderApiUrl(provider) || 'http://localhost:1234/v1';

            streamedContentRef.current = '';
            streamedReasoningRef.current = '';
            streamedStepsRef.current = [];
            streamStartRef.current = Date.now();

            const abortController = new AbortController();
            abortControllerRef.current = abortController;

            const completionMaxTokens = isAnalysisCommand ? 16384 : undefined;

            const activeModel = enabledModel.provider.models.find(
                (m) => m.id === enabledModel.activeModelId
            );

            const result = await chatCompletion(
                endpoint,
                effectiveToolEnabled,
                {
                    enabledModel,
                    messages: [...messages, userMessage],
                    systemPrompt: systemPromptMessage?.content,
                    maxTokens: completionMaxTokens,
                    signal: abortController.signal,
                    chunkTimeoutMs: isAnalysisCommand ? 300_000 : 120_000,
                    supportsTools: activeModel?.supportsTools,
                    allowedToolNames,
                    onToolSupportDetermined: (modelId, isSupported) => {
                        if (!settings) return;
                        const providerIndex =
                            settings.providers.configs.findIndex(
                                (p) => p.id === enabledModel.provider.id
                            );
                        if (providerIndex !== -1) {
                            const providerConfig =
                                settings.providers.configs[providerIndex];
                            const updatedModels = providerConfig.models.map(
                                (m) =>
                                    m.id === modelId
                                        ? { ...m, supportsTools: isSupported }
                                        : m
                            );
                            updateProviderConf(providerIndex, {
                                ...providerConfig,
                                models: updatedModels,
                            });
                        }
                    },
                    onChunk: (chunk) => {
                        streamedContentRef.current += chunk;
                        if (rafIdRef.current === null) {
                            rafIdRef.current = requestAnimationFrame(() => {
                                rafIdRef.current = null;
                                streamingUpdate(
                                    assistantId,
                                    streamedContentRef.current
                                );
                            });
                        }
                    },
                    onReasoningChunk: (chunk) => {
                        appendReasoningChunk(chunk);
                        streamingUpdateReasoning(
                            assistantId,
                            streamedReasoningRef.current
                        );
                        streamingUpdateSteps(assistantId, [
                            ...streamedStepsRef.current,
                        ]);
                    },
                    onToolStep: (step) => {
                        upsertToolStep(step);
                        streamingUpdateSteps(assistantId, [
                            ...streamedStepsRef.current,
                        ]);
                    },
                }
            );

            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
            // Final state sync
            streamingUpdate(assistantId, result.content);
            streamingUpdateReasoning(assistantId, streamedReasoningRef.current);
            streamingUpdateSteps(assistantId, [...streamedStepsRef.current]);

            const durationMs = Date.now() - streamStartRef.current;
            streamingUpdateDuration(assistantId, durationMs);

            if (result.content) {
                messagesDb.create({
                    id: assistantId,
                    sessionId,
                    role: 'assistant',
                    content: [result.content],
                    mode,
                    model: enabledModel.activeModelId || '',
                    reasoning: streamedReasoningRef.current || undefined,
                    steps:
                        streamedStepsRef.current.length > 0
                            ? [...streamedStepsRef.current]
                            : undefined,
                    durationMs,
                });
            }

            if (result.usage) {
                const usage = await rpc.request['usage:log']({
                    id: crypto.randomUUID(),
                    sessionId: sessionId || null,
                    projectId: projectId || null,
                    promptTokens: result.usage.prompt_tokens,
                    completionTokens: result.usage.completion_tokens,
                    totalTokens: result.usage.total_tokens,
                    model: enabledModel.activeModelId || null,
                });
                if (usage.success && usage.data) {
                    console.log(usage.data.totalTokens);
                    prevCompletionTokens = usage.data.completionTokens;
                    updateSession(sessionId, usage.data.totalTokens);
                    updateMessageToken(
                        assistantId,
                        usage.data.completionTokens
                    );
                }
            }

            // Continuous auto-naming
            if (!sessionIsManuallyNamed) {
                let newTitle: string;
                const autoMethod =
                    settings?.general.autoNamingMethod ?? 'smart-truncation';

                if (autoMethod === 'ai-summarizer') {
                    try {
                        const completedAssistant: AssistantChatMessage = {
                            ...assistantMessage,
                            content: [result.content],
                        };
                        const recentApiMessages = toApiMessages(
                            [
                                ...messages,
                                userMessage,
                                completedAssistant,
                            ].slice(-4)
                        );
                        if (systemPromptMessage) {
                            recentApiMessages.unshift(systemPromptMessage);
                        }
                        const titleResult = await chatCompletion(
                            endpoint,
                            effectiveToolEnabled,
                            {
                                enabledModel,
                                messages: [...messages, userMessage],
                                systemPrompt: buildTitlePrompt(),
                                allowedToolNames,
                            }
                        );
                        newTitle = titleResult.content
                            .trim()
                            .replace(/^["']|["']$/g, '')
                            .substring(0, 60);
                        if (!newTitle) throw new Error('Empty title');
                    } catch {
                        // not newTitle generate error message or generate different title
                        newTitle = smartTruncate(text);
                    }
                } else {
                    newTitle = smartTruncate(text);
                }

                await sessionsDb.update(sessionId, {
                    title: newTitle,
                } as Partial<NewChatSession>);
                setSessions((prev) =>
                    prev.map((s) =>
                        s.id === sessionId ? { ...s, title: newTitle } : s
                    )
                );
            }

            // Scan for compendium entry data in the response
            if (isExtractCommand || isUpdateCommand) {
                const extracted = parseAllEntryData(result.content);
                if (extracted.length > 0) {
                    if (isUpdateCommand && onUpdateCompendium) {
                        onUpdateCompendium(extracted, extractionSource!);
                    } else if (onExtractEntities) {
                        onExtractEntities(extracted, extractionSource!);
                    }
                }
            } else if (isAnalysisCommand) {
                const structureMatch = (
                    Array.isArray(result.content)
                        ? result.content.join('')
                        : result.content
                ).match(/```structure-data\n([\s\S]*?)```/);
                if (structureMatch) {
                    try {
                        analysisResult = JSON.parse(structureMatch[1]);
                        if (analysisResult) {
                            const data: any = analysisResult;

                            // needs refactor
                            console.log(
                                'setPendingStructureData',
                                data,
                                pendingStructureData
                            );
                            setPendingStructureData((prev) => ({
                                ...prev,
                                [assistantId]: {
                                    scenes: data.scenes || [],
                                    sequences: (data.sequences || []).map(
                                        (
                                            seq: Partial<
                                                StorySequence & {
                                                    sceneIndices: number[];
                                                }
                                            >
                                        ) => ({
                                            ...seq,
                                            sceneIndices:
                                                seq.sceneIndices || [],
                                        })
                                    ),
                                    mode: structureMode,
                                },
                            }));
                        }
                    } catch (e) {
                        console.error('Failed to parse structure data:', e);
                    }
                }
            } else {
                const parsed = parseEntryData(result.content);
                if (parsed) {
                    setPendingEntryData((prev) => ({
                        ...prev,
                        [assistantId]: parsed,
                    }));
                    if (slashTarget) {
                        setSlashCommandTargets((prev) => ({
                            ...prev,
                            [assistantId]: slashTarget,
                        }));
                    }
                }
            }
        } catch (error) {
            console.error('Chat error:', error);
            streamingUpdateDuration(
                assistantId,
                Date.now() - streamStartRef.current
            );
            if (error instanceof AIAbortError) {
                streamingUpdate(assistantId, error.message);
                chatErrorMessages = error.message;
            } else {
                streamingUpdate(
                    assistantId,
                    // need to be handle outside of handleSubmit
                    'You halted this response'
                );
                chatErrorMessages = 'You halted this response';
            }
        } finally {
            abortControllerRef.current = null;
            isStreamingRef.current = false;
            setIsLoading(false);
        }
        console.log('e', chatErrorMessages);
        if (chatErrorMessages) {
            messagesDb.create({
                id: assistantId,
                sessionId,
                role: 'assistant',
                content: [chatErrorMessages],
                mode,
                model: enabledModel.activeModelId || '',
                reasoning: streamedReasoningRef.current || undefined,
                steps:
                    streamedStepsRef.current.length > 0
                        ? [...streamedStepsRef.current]
                        : undefined,
                //durationMs,
            });
            chatErrorMessages = '';
        }
    };

    const loadSessionMessages = async (sessionId: string) => {
        const requestId = ++sessionLoadRequestRef.current;
        try {
            const msgs = await messagesDb.list(sessionId);
            if (requestId !== sessionLoadRequestRef.current) return;

            const mapped: ChatMessage[] = (msgs || []).map((m) => {
                const timestamp =
                    typeof m.timestamp === 'string'
                        ? m.timestamp
                        : new Date(m.timestamp).toISOString();

                if (m.role === 'assistant') {
                    const assistant = m as AssistantChatMessage;
                    return {
                        ...assistant,
                        sessionId,
                        role: 'assistant' as const,
                        content: Array.isArray(assistant.content)
                            ? assistant.content
                            : [String((assistant as any).content ?? '')],
                        currentVariantIndex: assistant.currentVariantIndex ?? 0,
                        model: assistant.model ?? 'unknown',
                        mode: assistant.mode ?? 'assistant',
                        timestamp,
                    } as AssistantChatMessage;
                }

                const user = m as UserChatMessage;
                return {
                    ...user,
                    sessionId,
                    role: 'user' as const,
                    content:
                        typeof user.content === 'string'
                            ? user.content
                            : String((user as any).content ?? ''),
                    mode: user.mode ?? 'assistant',
                    timestamp,
                } as UserChatMessage;
            });

            setMessages(mapped);

            // Scan loaded messages for entry data
            const entryData: Record<string, ParsedEntry> = {};
            for (const msg of mapped) {
                if (msg.role === 'assistant') {
                    const content = msg.content[msg.currentVariantIndex];
                    if (content) {
                        const parsed = parseEntryData(content);
                        if (parsed) entryData[msg.id] = parsed;
                    }
                }
            }
            if (Object.keys(entryData).length > 0) {
                setPendingEntryData((prev) => ({ ...prev, ...entryData }));
            }
        } catch (e) {
            console.error('Failed to load session messages:', e);
        }
    };

    const handleSelectSession = (id: string) => {
        setActiveSessionId(id);
        loadSessionMessages(id);
        setActiveView('chat');
    };

    const handleNewSession = () => {
        setActiveSessionId(null);
        setMessages([]);
        setActiveView('chat');
    };

    const handleOpenSettingsProviders = () => {
        setSettingsRoute({
            tab: 'providers',
            section: 'add-provider',
            focus: 'provider-id',
        });
        setShowSettings(true);
    };

    const handleSelectProfile = (profile: AgentProfile) => {
        setActiveProfileId(profile.id);
        setMode(profile.mode);
        setShowProfileDropdown(false);
        setProfileSearch('');
    };

    const handleOpenAgentProfileSettings = () => {
        setSettingsRoute({
            tab: 'providers',
            section: 'agent-profiles',
            profileId: activeProfile.id,
        });
        setShowProfileDropdown(false);
        setShowSettings(true);
    };

    const handleProfileConfigure = (profileId: string) => {
        setSettingsRoute({
            tab: 'providers',
            section: 'agent-profiles',
            profileId,
        });
        setShowProfileDropdown(false);
        setShowSettings(true);
    };

    const handleDeleteSession = useCallback(
        async (id: string) => {
            const session = sessions.find((s) => s.id === id);
            if (!session) return;
            if (session.isArchived) {
                alert(
                    'This session is vaulted. You must unvault it before it can be deleted.'
                );
                return;
            }
            if (settings?.general.confirmBeforeDelete) {
                if (!confirm('Are you sure you want to delete this session?'))
                    return;
            }
            const wasActive = id === activeSessionId;
            await deleteSession(id);
            if (wasActive) {
                setActiveSessionId(null);
                setMessages([]);
                setActiveView('chat');
            }
        },
        [sessions, settings, deleteSession, activeSessionId]
    );

    const handleRename = useCallback(
        async (id: string, newTitle: string) => {
            await renameSession(id, newTitle);
        },
        [renameSession]
    );

    const handleRetry = async (messageId: string) => {
        if (isLoading || isCheckingLoadedModels || isStreamingRef.current) {
            return;
        }

        const msgIndex = messages.findIndex((m) => m.id === messageId);
        if (msgIndex === -1) return;

        const precedingMessages = messages.slice(0, msgIndex);

        setIsLoading(true);
        isStreamingRef.current = true;

        // Create a new variant slot for streaming
        const newVariantIndex = (() => {
            const msg = messages[msgIndex];
            if (msg.role === 'assistant') return msg.content.length;
            return 0;
        })();
        const previousContent =
            messages[msgIndex].role === 'assistant'
                ? messages[msgIndex].content
                : [];

        setMessages((prev) =>
            prev.map((m) =>
                m.id === messageId && m.role === 'assistant'
                    ? {
                          ...m,
                          content: [...m.content, ''],
                          currentVariantIndex: newVariantIndex,
                          reasoning: '',
                          steps: [],
                      }
                    : m
            )
        );

        try {
            const provider = enabledModel.provider;

            const endpoint =
                getProviderApiUrl(provider) || 'http://localhost:1234/v1';

            streamedContentRef.current = '';
            streamedReasoningRef.current = '';
            streamedStepsRef.current = [];
            streamStartRef.current = Date.now();

            const retryAbortController = new AbortController();
            abortControllerRef.current = retryAbortController;

            const retryUserMessage = [...precedingMessages]
                .reverse()
                .find((message) => message.role === 'user');
            const retryUserText =
                typeof retryUserMessage?.content === 'string'
                    ? retryUserMessage.content
                    : '';

            let retrySystemPrompt: string | undefined;
            if (project) {
                const retryContext = await buildBaseSystemPrompt({
                    project,
                    projectId: project.id,
                    userMessage: retryUserText,
                    currentChapterId:
                        activeTabType === 'chapter'
                            ? (activeTabId ?? undefined)
                            : undefined,
                    embeddingsAvailable,
                    embeddingsEnabled: !!settings?.embeddings?.enabled,
                    mentions: [],
                    fileContents: [],
                    customPrompt: customSystemPrompt || null,
                    chapterContextMode:
                        settings?.general.chapterContextMode ?? 'brief',
                    maxContextTokens:
                        settings?.general.maxContextTokens ?? 8000,
                    chapters,
                    characters,
                    locations,
                    organizations,
                    items,
                    loreEntries,
                    scenes,
                    sequences,
                    resolvedTemplates,
                });
                retrySystemPrompt = retryContext.systemPrompt ?? undefined;
            } else {
                retrySystemPrompt = customSystemPrompt || undefined;
            }

            if (activeProfile.systemPrompt.trim()) {
                retrySystemPrompt = appendSystemPromptSection(
                    retrySystemPrompt,
                    activeProfile.systemPrompt
                );
            }

            if (enabledModel.activeModelId) {
                if (
                    activeProfile.lastUsedModelId !== enabledModel.activeModelId
                ) {
                    void updateAgentProfile(activeProfile.id, {
                        lastUsedModelId: enabledModel.activeModelId,
                    });
                }
                const usedTarget = findModelTarget(enabledModel.activeModelId);
                if (usedTarget) {
                    rememberGlobalLastUsedModel({
                        providerId: usedTarget.provider.id,
                        modelId: usedTarget.model.id,
                        modelName: usedTarget.model.label,
                    });
                }
            }

            const result = await chatCompletion(
                endpoint,
                effectiveToolEnabled,
                {
                    enabledModel,
                    messages: precedingMessages,
                    systemPrompt: retrySystemPrompt,
                    allowedToolNames,
                    signal: retryAbortController.signal,
                    onChunk: (chunk) => {
                        streamedContentRef.current += chunk;
                        if (rafIdRef.current === null) {
                            rafIdRef.current = requestAnimationFrame(() => {
                                rafIdRef.current = null;
                                const content = streamedContentRef.current;
                                setMessages((prev) =>
                                    prev.map((m) =>
                                        m.id === messageId &&
                                        m.role === 'assistant'
                                            ? {
                                                  ...m,
                                                  content: [
                                                      ...m.content.slice(
                                                          0,
                                                          newVariantIndex
                                                      ),
                                                      content,
                                                  ],
                                              }
                                            : m
                                    )
                                );
                            });
                        }
                    },
                    onReasoningChunk: (chunk) => {
                        appendReasoningChunk(chunk);
                        setMessages((prev) =>
                            prev.map((m) =>
                                m.id === messageId && m.role === 'assistant'
                                    ? {
                                          ...m,
                                          reasoning:
                                              streamedReasoningRef.current,
                                          steps: [...streamedStepsRef.current],
                                      }
                                    : m
                            )
                        );
                    },
                    onToolStep: (step) => {
                        upsertToolStep(step);
                        setMessages((prev) =>
                            prev.map((m) =>
                                m.id === messageId && m.role === 'assistant'
                                    ? {
                                          ...m,
                                          steps: [...streamedStepsRef.current],
                                      }
                                    : m
                            )
                        );
                    },
                }
            );

            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }

            setMessages((prev) =>
                prev.map((m) =>
                    m.id === messageId && m.role === 'assistant'
                        ? {
                              ...m,
                              content: [
                                  ...m.content.slice(0, newVariantIndex),
                                  result.content,
                              ],
                              reasoning:
                                  streamedReasoningRef.current || undefined,
                              steps: [...streamedStepsRef.current],
                              durationMs: Date.now() - streamStartRef.current,
                          }
                        : m
                )
            );

            const retryDurationMs = Date.now() - streamStartRef.current;

            /*

            const getTokens = await messagesDb.list(
                activeSessionId ? activeSessionId : ''
            );
            getTokens.map(async (msg) => {
                console.log('pre', prevCompletionTokens);
                if (msg.id === messageId) {
                    if (result.usage) {
                        const usage = await rpc.request['usage:log']({
                            id: messageId,
                            sessionId: activeSessionId || null,
                            projectId: projectId || null,
                            promptTokens: result.usage.prompt_tokens,
                            completionTokens: result.usage.completion_tokens,
                            totalTokens: result.usage.total_tokens,
                            model: enabledModel.activeModelId || null,
                        });
                        if (usage.success && usage.data) {
                            if (activeSessionId) {
                                updateSession(
                                    activeSessionId,
                                    usage.data.totalTokens
                                );

                                updateMessageToken(
                                    activeSessionId,
                                    usage.data.completionTokens +
                                );
                            }
                        }
                    }
                }
            });
            */
            messagesDb.update({
                id: messageId,
                data: {
                    content: [...previousContent, result.content],
                    reasoning: streamedReasoningRef.current || undefined,
                    steps:
                        streamedStepsRef.current.length > 0
                            ? [...streamedStepsRef.current]
                            : undefined,
                    durationMs: retryDurationMs,
                },
            });

            // Scan for compendium entry data in the retried response
            const parsed = parseEntryData(result.content);
            if (parsed) {
                setPendingEntryData((prev) => ({
                    ...prev,
                    [messageId]: parsed,
                }));
            }

            // Scan for structure data in the retried response
            const structureMatch = (
                Array.isArray(result.content)
                    ? result.content.join('')
                    : result.content
            ).match(/```structure-data\n([\s\S]*?)```/);
            if (structureMatch) {
                try {
                    const structureResult = JSON.parse(structureMatch[1]);
                    if (structureResult) {
                        setPendingStructureData((prev) => ({
                            ...prev,
                            [messageId]: {
                                scenes: structureResult.scenes || [],
                                sequences: (
                                    structureResult.sequences || []
                                ).map(
                                    (
                                        seq: Partial<
                                            StorySequence & {
                                                sceneIndices: number[];
                                            }
                                        >
                                    ) => ({
                                        ...seq,
                                        sceneIndices: seq.sceneIndices || [],
                                    })
                                ),
                                mode: 'create' as const,
                            },
                        }));
                    }
                } catch (e) {
                    console.error(
                        'Failed to parse structure data on retry:',
                        e
                    );
                }
            }
        } catch (error) {
            console.error('Retry error:', error);
            const errorMsg =
                error instanceof AIAbortError
                    ? error.message
                    : 'Error: Request failed';
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === messageId && m.role === 'assistant'
                        ? {
                              ...m,
                              content: [
                                  ...m.content.slice(0, newVariantIndex),
                                  errorMsg,
                              ],
                              reasoning:
                                  streamedReasoningRef.current || undefined,
                              steps: [...streamedStepsRef.current],
                              durationMs: Date.now() - streamStartRef.current,
                          }
                        : m
                )
            );
            messagesDb.update({
                id: messageId,
                data: {
                    content: [...previousContent, errorMsg],
                    reasoning: streamedReasoningRef.current || undefined,
                    steps:
                        streamedStepsRef.current.length > 0
                            ? [...streamedStepsRef.current]
                            : undefined,
                    durationMs: Date.now() - streamStartRef.current,
                },
            });
        } finally {
            abortControllerRef.current = null;
            isStreamingRef.current = false;
            setIsLoading(false);
        }
    };

    const handleCopy = (messageId: string) => {
        const msg = messages.find((m) => m.id === messageId);
        console.log('messages', messages);
        if (!msg) return;

        const text =
            msg.role === 'assistant'
                ? msg.content[msg.currentVariantIndex]
                : msg.content;

        navigator.clipboard.writeText(text).then(() => {
            setLastCopiedId(messageId);
            setTimeout(() => setLastCopiedId(null), 1500);
        });
    };

    const handleVariantChange = (messageId: string, variantIndex: number) => {
        setMessages((prev) =>
            prev.map((m) =>
                m.id === messageId && m.role === 'assistant'
                    ? { ...m, currentVariantIndex: variantIndex }
                    : m
            )
        );
    };

    const handleUndo = (messageId: string) => {
        const index = messages.findIndex((m) => m.id === messageId);
        if (index === -1) return;
        const msg = messages[index];
        if (msg.role !== 'user') return;

        setInput(msg.content);
        setMessages((prev) => prev.slice(0, index));
        setTimeout(() => inputRef.current?.focus(), 0);
    };

    const handleRemove = (messageId: string) => {
        const index = messages.findIndex((m) => m.id === messageId);
        if (index === -1) return;
        setMessages((prev) => prev.slice(0, index));
    };

    const handleSlashSelect = useCallback(
        (command: string) => {
            if (slashTriggerPos.current !== null) {
                const before = input.slice(0, slashTriggerPos.current - 1);
                setInput(`${before}${command} `);
            } else {
                setInput(`${command} `);
            }
            setShowSlashPopup(false);
            slashTriggerPos.current = null;
            setSlashSearchTerm('');
            setTimeout(() => inputRef.current?.focus(), 0);
        },
        [input]
    );

    const handleAtSelect = useCallback(
        (target: MentionTarget) => {
            if (!atTriggerPos.current) return;

            // Insert @Type:id into input text at the trigger position
            const before = input.slice(0, atTriggerPos.current.start - 1);
            const after = input.slice(atTriggerPos.current.end);
            const tag = `@${target.type}:${target.id}`;
            const newInput = `${before}${tag} ${after}`;
            setInput(newInput);

            // Add to mentions list
            setMentions((prev) => {
                if (
                    prev.some(
                        (m) => m.id === target.id && m.type === target.type
                    )
                )
                    return prev;
                return [...prev, { ...target, mode: 'brief' }];
            });

            setShowAtPopup(false);
            atTriggerPos.current = null;
            setAtSearchTerm('');

            // Focus back on input
            setTimeout(() => inputRef.current?.focus(), 0);
        },
        [input]
    );

    const handleSuggestionsSelect = useCallback(
        (id: string) => {
            if (showSlashPopup) {
                handleSlashSelect(id);
            } else if (showAtPopup) {
                const target = JSON.parse(id) as MentionTarget;
                handleAtSelect(target);
            }
        },
        [showSlashPopup, showAtPopup, handleSlashSelect, handleAtSelect]
    );

    const handleSuggestionsClose = useCallback(() => {
        setShowSlashPopup(false);
        setShowAtPopup(false);
        slashTriggerPos.current = null;
        atTriggerPos.current = null;
    }, []);

    const suggestionGroups = useMemo((): SuggestionGroup[] => {
        if (showSlashPopup) {
            const activeChapterId =
                activeTabType === 'chapter' ? activeTabId : null;
            const activeChapter = activeChapterId
                ? chapters.find((c) => c.id === activeChapterId)
                : null;
            const hasContent = !!activeChapter?.content?.trim();
            const hasStructure = !!(
                activeChapterId &&
                (scenes.some((s) => s.chapterId === activeChapterId) ||
                    sequences.some((s) => s.chapterId === activeChapterId))
            );

            const filtered = SLASH_COMMANDS.filter((cmd) => {
                if (
                    slashSearchTerm &&
                    !cmd.command
                        .toLowerCase()
                        .startsWith(`/${slashSearchTerm.toLowerCase()}`)
                )
                    return false;
                if (
                    'requiresChapter' in cmd &&
                    cmd.requiresChapter &&
                    activeTabType !== 'chapter'
                )
                    return false;
                if ('chapterState' in cmd) {
                    const state = cmd.chapterState;
                    if (state === 'empty' && (hasContent || hasStructure))
                        return false;
                    if (state === 'hasText' && !hasContent) return false;
                    if (state === 'hasStructure' && !hasStructure) return false;
                }
                return true;
            });
            return [
                {
                    items: filtered.map((cmd) => ({
                        id: cmd.command,
                        primary: (
                            <span className={`fs-type-${cmd.type}`}>
                                {cmd.command}
                            </span>
                        ),
                        secondary: cmd.description,
                    })),
                },
            ];
        }

        if (showAtPopup) {
            const each = <T extends { id: string; name: string }>(
                list: T[],
                type: MentionTarget['type'],
                opts?: { metadata?: string }
            ): SuggestionGroup | null => {
                const items = list
                    .filter(
                        (i) =>
                            !atSearchTerm ||
                            i.name
                                .toLowerCase()
                                .includes(atSearchTerm.toLowerCase())
                    )
                    .map((i) => ({
                        id: JSON.stringify({ type, id: i.id, label: i.name }),
                        primary: i.name,
                        ...(opts?.metadata ? { metadata: opts.metadata } : {}),
                    }));
                return items.length > 0
                    ? { label: typeLabels[type], icon: typeIcons[type], items }
                    : null;
            };

            return [
                each(
                    chapters.map((c) => ({ id: c.id, name: c.title })),
                    'chapter' as const,
                    { metadata: 'Brief' }
                ),
                each(characters, 'character' as const),
                each(locations, 'location' as const),
                each(organizations, 'organization' as const),
                each(items, 'item' as const),
                each(loreEntries, 'lore' as const),
            ].filter(Boolean) as SuggestionGroup[];
        }

        return [];
    }, [
        showSlashPopup,
        showAtPopup,
        slashSearchTerm,
        atSearchTerm,
        chapters,
        characters,
        locations,
        organizations,
        items,
        loreEntries,
        scenes,
        sequences,
        activeTabType,
        activeTabId,
    ]);

    const handleAttachFile = async () => {
        try {
            const path = await rpc.request['dialog:open-file']({
                title: 'Attach File',
                filters: [{ name: 'All Files', extensions: ['*'] }],
            });
            if (path) {
                const label = path.split(/[/\\]/).pop() || path;
                setFileAttachments((prev) => [...prev, { path, label }]);
            }
        } catch (e) {
            console.error('Failed to attach file:', e);
        }
    };

    const handleRemoveMention = (id: string) => {
        setMentions((prev) => prev.filter((m) => m.id !== id));
    };

    const handleRemoveFile = (index: number) => {
        setFileAttachments((prev) => prev.filter((_, i) => i !== index));
    };

    const handleToggleMentionMode = (id: string) => {
        setMentions((prev) =>
            prev.map((m) =>
                m.id === id
                    ? {
                          ...m,
                          mode:
                              m.mode === 'full'
                                  ? ('brief' as const)
                                  : ('full' as const),
                      }
                    : m
            )
        );
    };

    const handlePromptChange = (prompt: string) => {
        setCustomSystemPrompt(prompt);
    };

    const handleApply = (content: string) => {
        if (!editorRef?.current) return;
        // Detect if the response started with a slash command to determine insertion behavior
        const trimmed = content.trim();
        if (trimmed.startsWith('/rewrite') || trimmed.startsWith('/tone:')) {
            editorRef.current.replaceSelection(
                trimmed.replace(/^\/\w+\\:?\S*\s*/, '') // (/^\/\w+:?\S*\s*/, '') /cmd or /cmd:val
            );
        } else {
            editorRef.current.insertContent(trimmed);
        }
    };

    const handleExpand = (messageId: string) => {
        setExpandedMessages((prev) => {
            const next = new Set(prev);
            next.add(messageId);
            return next;
        });
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        const showAnyPopup = showSlashPopup || showAtPopup;

        if (showAnyPopup) {
            if (e.key === 'Escape') {
                e.preventDefault();
                setShowSlashPopup(false);
                setShowAtPopup(false);
                slashTriggerPos.current = null;
                atTriggerPos.current = null;
                return;
            }
            if (
                e.key === 'ArrowDown' ||
                e.key === 'ArrowUp' ||
                e.key === 'Enter'
            ) {
                e.preventDefault();
                return;
            }
        }

        if (e.key === '/' && !showAnyPopup) {
            const textarea = e.currentTarget as HTMLTextAreaElement;
            const pos = textarea.selectionStart;
            if (pos === 0 || /\s/.test(input[pos - 1])) {
                setSlashSearchTerm('');
                setShowSlashPopup(true);
                slashTriggerPos.current = pos + 1;
            }
        }

        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
            return;
        }

        if (e.key === '@' && !showAnyPopup) {
            const textarea = e.currentTarget as HTMLTextAreaElement;
            const pos = textarea.selectionStart;
            if (pos === 0 || /\s/.test(input[pos - 1])) {
                setAtSearchTerm('');
                setShowAtPopup(true);
                atTriggerPos.current = { start: pos + 1, end: pos + 1 };
            }
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        setInput(value);

        // If / popup is open, update search term
        if (showSlashPopup && slashTriggerPos.current !== null) {
            const slashText = value.slice(slashTriggerPos.current);
            const spaceIdx = slashText.search(/[\s\n]/);
            const term =
                spaceIdx >= 0 ? slashText.slice(0, spaceIdx) : slashText;
            setSlashSearchTerm(term);

            // Close if no / context remains
            if (slashTriggerPos.current > value.length) {
                setShowSlashPopup(false);
                slashTriggerPos.current = null;
            }
        }

        // If @ popup is open, update search term
        if (showAtPopup && atTriggerPos.current) {
            const atText = value.slice(atTriggerPos.current.start);
            const spaceIdx = atText.search(/[\s\n]/);
            const term = spaceIdx >= 0 ? atText.slice(0, spaceIdx) : atText;
            setAtSearchTerm(term);

            // Close if no @ context remains
            if (
                !value.includes('@') ||
                atTriggerPos.current.start > value.length
            ) {
                setShowAtPopup(false);
                atTriggerPos.current = null;
            }
        }
    };

    // Determine the start of the active message pair (last user-assistant exchange)
    const activeStart = useMemo(() => {
        if (messages.length === 0) return 0;
        let lastUserIdx = -1;
        let lastAssistantIdx = -1;
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === 'user' && lastUserIdx === -1)
                lastUserIdx = i;
            if (messages[i].role === 'assistant' && lastAssistantIdx === -1)
                lastAssistantIdx = i;
            if (lastUserIdx !== -1 && lastAssistantIdx !== -1) break;
        }
        const activeStart = Math.min(
            lastUserIdx !== -1 ? lastUserIdx : Infinity,
            lastAssistantIdx !== -1 ? lastAssistantIdx : Infinity
        );
        return activeStart === Infinity ? 0 : activeStart;
    }, [messages]);

    // IntersectionObserver for Jump-to-Prompt
    useEffect(() => {
        const target = lastUserMsgRef.current;
        const root = messagesRef.current;
        if (!target || !root) return;

        const observer = new IntersectionObserver(
            ([entry]) => setShowJumpToPrompt(!entry.isIntersecting),
            { root, threshold: 0 }
        );
        observer.observe(target);
        return () => observer.disconnect();
    }, [messages]);

    // Scroll handlers for floating buttons
    const handleScroll = useCallback(() => {
        const el = messagesRef.current;
        if (!el) return;

        const { scrollTop, scrollHeight, clientHeight } = el;
        setShowScrollTop(scrollTop > 300);

        const isAtBottom = scrollHeight - scrollTop - clientHeight < 100;
        setShowScrollBottom(!isAtBottom || (isLoading && !isAtBottom));
    }, [isLoading]);

    useEffect(() => {
        const el = messagesRef.current;
        if (!el) return;
        el.addEventListener('scroll', handleScroll, { passive: true });
        return () => el.removeEventListener('scroll', handleScroll);
    }, [handleScroll]);

    const jumpToPrompt = () => {
        if (lastUserMsgRef.current) {
            lastUserMsgRef.current.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
            });
        }
    };

    const scrollToTop = () => {
        messagesRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const selectedTarget = findModelTarget(selectedModel);
    const loadedTargetMatchesSelected =
        !!selectedTarget &&
        !!loadedModel &&
        loadedModel.providerId === selectedTarget.provider.id &&
        (loadedModel.modelId === selectedTarget.model.id ||
            loadedModel.modelName === selectedTarget.model.label);
    const reloadTarget = resolveReloadTarget();
    const reloadMatchesLoaded =
        !!reloadTarget &&
        !!loadedModel &&
        loadedModel.providerId === reloadTarget.provider.id &&
        (loadedModel.modelId === reloadTarget.model.id ||
            loadedModel.modelName === reloadTarget.model.label);
    const reloadSameAsSelected =
        !!reloadTarget &&
        !!selectedTarget &&
        reloadTarget.provider.id === selectedTarget.provider.id &&
        reloadTarget.model.id === selectedTarget.model.id;
    const showLoadSelected = !!selectedTarget && !loadedTargetMatchesSelected;
    const showUnload = !!loadedModel;
    const showReload =
        !!reloadTarget && !reloadMatchesLoaded && !reloadSameAsSelected;
    const modelStatusText = modelActionStatus;
    const showModelActions = showLoadSelected || showReload;
    const selectedTargetIsLoading =
        !!selectedTarget &&
        !!loadingModelTarget &&
        loadingModelTarget.providerId === selectedTarget.provider.id &&
        (loadingModelTarget.modelId === selectedTarget.model.id ||
            loadingModelTarget.modelName === selectedTarget.model.label);
    const selectedModelLabel = selectedTarget
        ? `${selectedTarget.provider.label} / ${getModelDisplayName(
              selectedTarget.model,
              settings?.providers?.modelDisplayMode ?? 'label'
          )}`
        : '';
    const modelPickerDisabled =
        settings?.providers?.configs?.length === 0 ||
        enabledProviders.length === 0 ||
        !Object.values(enabledModels).some((models) => models.length > 0);

    const activeSession = sortDescActiveSessions.find(
        (s) => s.id === activeSessionId
    );
    const loadedProvider = loadedModel
        ? settings?.providers?.configs.find(
              (p) => p.id === loadedModel.providerId
          )
        : undefined;
    const modelContextTokens =
        loadedModel?.contextLength ??
        (loadedProvider
            ? getProviderRuntimeParams(loadedProvider).contextLength
            : undefined) ??
        settings?.general.maxContextTokens ??
        8000;
    const sessionContextTokens = activeSession?.totalTokens ?? 0;
    const contextPct =
        modelContextTokens > 0
            ? Math.round((sessionContextTokens / modelContextTokens) * 100)
            : 0;
    const contextRingPct = Math.min(Math.max(contextPct, 0), 100);
    const contextRingColor =
        contextPct > 95
            ? '#f43f5e'
            : contextPct > 80
              ? '#f97316'
              : contextPct > 50
                ? '#eab308'
                : '#10b981';
    const contextRingCircumference = 2 * Math.PI * 7.5;
    const showContextRing =
        activeView === 'chat' && !!activeSession && modelContextTokens > 0;
    const showContextTooltip =
        showContextRing && (isContextTooltipPinned || isContextTooltipHovered);
    const contextTooltipText = `${contextPct}% · ${sessionContextTokens.toLocaleString()} / ${modelContextTokens.toLocaleString()}`;

    return (
        <div className="chat-panel" style={style}>
            <div className="chat-panel-header">
                <div className="chat-panel-header-tabs">
                    <button
                        className={activeView === 'chat' ? 'active' : ''}
                        onClick={() => setActiveView('chat')}
                    >
                        Active Chat
                    </button>
                    <button
                        className={activeView === 'history' ? 'active' : ''}
                        onClick={() => setActiveView('history')}
                    >
                        <IconHistory size={14} />
                        History
                    </button>
                    <button
                        className={activeView === 'archive' ? 'active' : ''}
                        onClick={() => setActiveView('archive')}
                    >
                        <IconArchive size={14} />
                        Vault
                    </button>
                    {showContextRing && (
                        <div
                            ref={contextRingContainerRef}
                            className="chat-context-ring-container"
                            onMouseEnter={() =>
                                setIsContextTooltipHovered(true)
                            }
                            onMouseLeave={() =>
                                setIsContextTooltipHovered(false)
                            }
                        >
                            <button
                                type="button"
                                className="chat-context-ring"
                                aria-label={`Context usage: ${contextPct}% (${sessionContextTokens.toLocaleString()} / ${modelContextTokens.toLocaleString()} tokens)`}
                                aria-expanded={showContextTooltip}
                                onClick={() =>
                                    setIsContextTooltipPinned((prev) => !prev)
                                }
                            >
                                <svg
                                    width="20"
                                    height="20"
                                    viewBox="0 0 20 20"
                                    aria-hidden="true"
                                >
                                    <circle
                                        className="chat-context-ring-track"
                                        cx="10"
                                        cy="10"
                                        r="7.5"
                                        fill="none"
                                        strokeWidth="2.5"
                                    />
                                    <circle
                                        className="chat-context-ring-fill"
                                        cx="10"
                                        cy="10"
                                        r="7.5"
                                        fill="none"
                                        strokeWidth="2.5"
                                        strokeLinecap="round"
                                        stroke={contextRingColor}
                                        strokeDasharray={
                                            contextRingCircumference
                                        }
                                        strokeDashoffset={
                                            contextRingCircumference *
                                            (1 - contextRingPct / 100)
                                        }
                                        transform="rotate(-90 10 10)"
                                    />
                                </svg>
                            </button>
                            {showContextTooltip && (
                                <div
                                    className={`chat-context-ring-tooltip${isContextTooltipPinned ? ' pinned' : ''}`}
                                    role="tooltip"
                                >
                                    {contextTooltipText}
                                </div>
                            )}
                        </div>
                    )}
                </div>
                <div className="chat-panel-header-actions">
                    {activeView === 'chat' && project && (
                        <SystemPromptToggle
                            project={project}
                            onPromptChange={handlePromptChange}
                        />
                    )}
                    {activeView === 'chat' && (
                        <button onClick={handleNewSession} title="New session">
                            <IconPlus size={16} />
                        </button>
                    )}
                    <button
                        onClick={handleOpenSettingsProviders}
                        title="Settings"
                    >
                        <IconSettings2 size={16} />
                    </button>
                    <button onClick={onToggleCollapse}>
                        <IconX size={16} />
                    </button>
                </div>
            </div>

            <div className="chat-panel-body">
                {activeView === 'chat' && (
                    <div className="chat-panel-messages" ref={messagesRef}>
                        {messages.length === 0 && (
                            <div className="chat-welcome">
                                <p>Ask me anything about your story...</p>
                                <p className="chat-hint">
                                    Try: "Describe the main character's
                                    appearance" or "What's the timeline of
                                    events?"
                                </p>
                            </div>
                        )}
                        {messages.map((msg, i) => {
                            const isLastUser =
                                msg.role === 'user' &&
                                !messages
                                    .slice(i + 1)
                                    .some((m) => m.role === 'user');
                            const isOld =
                                i < activeStart && viewMode !== 'full';
                            const entryData =
                                msg.role === 'assistant'
                                    ? pendingEntryData[msg.id]
                                    : undefined;
                            const slashOverride =
                                msg.role === 'assistant'
                                    ? slashCommandTargets[msg.id]
                                    : undefined;
                            const effectiveCategory =
                                slashOverride?.category || entryData?.category;
                            const effectiveName =
                                slashOverride?.name || entryData?.name;
                            const isUpdate = Boolean(entryData?.existingId);
                            const createEntryBtn =
                                entryData &&
                                effectiveCategory &&
                                effectiveName &&
                                onCreateCompendiumEntry ? (
                                    <button
                                        className="message-action-btn create-entry-btn"
                                        onClick={async () => {
                                            setCreatingEntryId(msg.id);
                                            try {
                                                await onCreateCompendiumEntry(
                                                    effectiveCategory!,
                                                    effectiveName!,
                                                    entryData.templateData,
                                                    entryData.existingId
                                                );
                                                setPendingEntryData((prev) => {
                                                    const copy = { ...prev };
                                                    delete copy[msg.id];
                                                    return copy;
                                                });
                                            } finally {
                                                setCreatingEntryId(null);
                                            }
                                        }}
                                        disabled={creatingEntryId === msg.id}
                                        title={
                                            isUpdate
                                                ? `Update ${effectiveCategory} entry`
                                                : `Create ${effectiveCategory} entry`
                                        }
                                    >
                                        {creatingEntryId === msg.id ? (
                                            <IconLoader2
                                                size={14}
                                                className="spin"
                                            />
                                        ) : (
                                            <IconBook size={14} />
                                        )}
                                        <span
                                            style={{
                                                fontSize: '11px',
                                                marginLeft: '2px',
                                            }}
                                        >
                                            {isUpdate
                                                ? `update ${effectiveCategory}`
                                                : effectiveCategory}
                                        </span>
                                    </button>
                                ) : undefined;
                            const structureData =
                                msg.role === 'assistant'
                                    ? pendingStructureData[msg.id]
                                    : undefined;
                            const createStructureBtn =
                                structureData &&
                                (structureData.scenes.length > 0 ||
                                    structureData.sequences.length > 0) &&
                                onCreateScenesAndSequences ? (
                                    <button
                                        className="message-action-btn create-entry-btn"
                                        onClick={() => {
                                            const reviewScenes: ReviewScene[] =
                                                structureData.scenes.map(
                                                    (s: StoryScene) => ({
                                                        title: s.title || '',
                                                        summary:
                                                            s.summary || '',
                                                        setting:
                                                            s.setting || '',
                                                        charactersPresent:
                                                            Array.isArray(
                                                                s.charactersPresent
                                                            )
                                                                ? s.charactersPresent
                                                                : typeof s.charactersPresent ===
                                                                        'string' &&
                                                                    s.charactersPresent
                                                                  ? JSON.parse(
                                                                        s.charactersPresent
                                                                    )
                                                                  : [],
                                                        keyEvents:
                                                            Array.isArray(
                                                                s.keyEvents
                                                            )
                                                                ? s.keyEvents
                                                                : typeof s.keyEvents ===
                                                                        'string' &&
                                                                    s.keyEvents
                                                                  ? JSON.parse(
                                                                        s.keyEvents
                                                                    )
                                                                  : [],
                                                        conflict:
                                                            s.conflict || '',
                                                        duration:
                                                            s.duration || '',
                                                        included: true,
                                                        id: s.id || undefined,
                                                    })
                                                );
                                            const reviewSequences: ReviewSequence[] =
                                                structureData.sequences.map(
                                                    (
                                                        s: Partial<
                                                            StorySequence & {
                                                                sceneIndices: number[];
                                                            }
                                                        >
                                                    ) => ({
                                                        title: s.title || '',
                                                        summary:
                                                            s.summary || '',
                                                        sceneIndices:
                                                            s.sceneIndices ||
                                                            [],
                                                        included: true,
                                                        id: s.id || undefined,
                                                    })
                                                );
                                            const mode =
                                                structureData.mode || 'create';

                                            // Compute diff for merge mode
                                            if (mode === 'merge') {
                                                const chapterId =
                                                    activeTabType === 'chapter'
                                                        ? activeTabId
                                                        : null;
                                                const existingScenes = chapterId
                                                    ? scenes.filter(
                                                          (s) =>
                                                              s.chapterId ===
                                                              chapterId
                                                      )
                                                    : [];
                                                const existingSequences =
                                                    chapterId
                                                        ? sequences.filter(
                                                              (s) =>
                                                                  s.chapterId ===
                                                                  chapterId
                                                          )
                                                        : [];

                                                // Mark existing scenes/sequences with their IDs
                                                for (const rs of reviewScenes) {
                                                    const match =
                                                        existingScenes.find(
                                                            (es) =>
                                                                es.title ===
                                                                rs.title
                                                        );
                                                    if (match) {
                                                        rs.id = match.id;
                                                        const fieldsChanged =
                                                            rs.summary !==
                                                                (match.summary ||
                                                                    '') ||
                                                            rs.setting !==
                                                                (match.setting ||
                                                                    '') ||
                                                            rs.conflict !==
                                                                (match.conflict ||
                                                                    '') ||
                                                            rs.duration !==
                                                                (match.duration ||
                                                                    '');
                                                        rs.diffStatus =
                                                            fieldsChanged
                                                                ? 'modified'
                                                                : 'unchanged';
                                                    } else {
                                                        rs.diffStatus = 'new';
                                                    }
                                                }
                                                for (const rseq of reviewSequences) {
                                                    const match =
                                                        existingSequences.find(
                                                            (es) =>
                                                                es.title ===
                                                                rseq.title
                                                        );
                                                    if (match) {
                                                        rseq.id = match.id;
                                                        const fieldsChanged =
                                                            rseq.summary !==
                                                            (match.summary ||
                                                                '');
                                                        rseq.diffStatus =
                                                            fieldsChanged
                                                                ? 'modified'
                                                                : 'unchanged';
                                                    } else {
                                                        rseq.diffStatus = 'new';
                                                    }
                                                }

                                                // Add removed items (existing not in AI output)
                                                const outputSceneTitles =
                                                    new Set(
                                                        reviewScenes.map(
                                                            (s) => s.title
                                                        )
                                                    );
                                                const outputSeqTitles = new Set(
                                                    reviewSequences.map(
                                                        (s) => s.title
                                                    )
                                                );
                                                for (const es of existingScenes) {
                                                    if (
                                                        !outputSceneTitles.has(
                                                            es.title
                                                        )
                                                    ) {
                                                        reviewScenes.push({
                                                            title: es.title,
                                                            summary:
                                                                es.summary ||
                                                                '',
                                                            setting:
                                                                es.setting ||
                                                                '',
                                                            charactersPresent:
                                                                es.charactersPresent
                                                                    ? JSON.parse(
                                                                          es.charactersPresent ||
                                                                              '[]'
                                                                      )
                                                                    : [],
                                                            keyEvents:
                                                                es.keyEvents
                                                                    ? JSON.parse(
                                                                          es.keyEvents ||
                                                                              '[]'
                                                                      )
                                                                    : [],
                                                            conflict:
                                                                es.conflict ||
                                                                '',
                                                            duration:
                                                                es.duration ||
                                                                '',
                                                            included: false,
                                                            id: es.id,
                                                            diffStatus:
                                                                'removed',
                                                        });
                                                    }
                                                }
                                                for (const es of existingSequences) {
                                                    if (
                                                        !outputSeqTitles.has(
                                                            es.title
                                                        )
                                                    ) {
                                                        reviewSequences.push({
                                                            title: es.title,
                                                            summary:
                                                                es.summary ||
                                                                '',
                                                            sceneIndices: [],
                                                            included: false,
                                                            id: es.id,
                                                            diffStatus:
                                                                'removed',
                                                        });
                                                    }
                                                }
                                            }

                                            setStructureDialogData({
                                                msgId: msg.id,
                                                scenes: reviewScenes,
                                                sequences: reviewSequences,
                                                mode,
                                            });
                                            setStructureDialogOpen(true);
                                        }}
                                        title="Review & add scenes & sequences"
                                    >
                                        <IconSwords size={14} />
                                        <span
                                            style={{
                                                fontSize: '11px',
                                                marginLeft: '2px',
                                            }}
                                        >
                                            Add Structure
                                        </span>
                                    </button>
                                ) : undefined;
                            return (
                                // needs refactor
                                <MessageBubble
                                    key={msg.id}
                                    ref={
                                        isLastUser ? lastUserMsgRef : undefined
                                    }
                                    message={msg}
                                    modelDisplayText={
                                        msg.role === 'assistant'
                                            ? getMessageModelLabel(
                                                  (msg as AssistantChatMessage)
                                                      .model
                                              )
                                            : undefined
                                    }
                                    justCopiedId={lastCopiedId}
                                    viewMode={viewMode}
                                    isOld={isOld}
                                    isExpanded={expandedMessages.has(msg.id)}
                                    isStreaming={
                                        isLoading && i === messages.length - 1
                                    }
                                    onCopy={handleCopy}
                                    onRetry={handleRetry}
                                    onUndo={handleUndo}
                                    onRemove={handleRemove}
                                    onVariantChange={handleVariantChange}
                                    onExpand={handleExpand}
                                    createEntryButton={createEntryBtn}
                                    createStructureButton={createStructureBtn}
                                />
                            );
                        })}
                        {!isLoading &&
                            mode === 'editor' &&
                            (() => {
                                if (messages.length < 2) return null;
                                const last = messages[messages.length - 1];
                                const prev = messages[messages.length - 2];
                                if (
                                    last.role !== 'assistant' ||
                                    prev.role !== 'user'
                                )
                                    return null;
                                return (
                                    <div className="editor-apply-bar">
                                        <button
                                            className="editor-apply-btn"
                                            onClick={() =>
                                                handleApply(
                                                    last.content[
                                                        last.currentVariantIndex
                                                    ]
                                                )
                                            }
                                        >
                                            Apply to editor
                                        </button>
                                        <button
                                            className="editor-discard-btn"
                                            onClick={() =>
                                                setMessages((prev) =>
                                                    prev.slice(0, -1)
                                                )
                                            }
                                        >
                                            Discard
                                        </button>
                                    </div>
                                );
                            })()}
                        <div ref={messagesEndRef} />
                        <div className="scroll-nav-buttons">
                            {showScrollTop && (
                                <button
                                    className="scroll-nav-btn"
                                    onClick={scrollToTop}
                                    title="Scroll to top"
                                >
                                    <IconArrowUp size={16} />
                                </button>
                            )}
                            {showJumpToPrompt && (
                                <button
                                    className="scroll-nav-btn"
                                    onClick={jumpToPrompt}
                                    title="Jump to prompt"
                                >
                                    <IconArrowBackUp size={16} />
                                </button>
                            )}
                            {showScrollBottom && (
                                <button
                                    className="scroll-nav-btn"
                                    onClick={scrollToBottom}
                                    title="Scroll to bottom"
                                >
                                    <IconArrowDown size={16} />
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {activeView === 'history' && (
                    <SessionListView
                        sessions={sortDescActiveSessions}
                        type="history"
                        activeSessionId={activeSessionId}
                        onSelect={handleSelectSession}
                        onAction={archiveSession}
                        onDelete={handleDeleteSession}
                        onRename={handleRename}
                    />
                )}

                {activeView === 'archive' && (
                    <SessionListView
                        sessions={archivedSessions}
                        type="archive"
                        activeSessionId={activeSessionId}
                        onSelect={handleSelectSession}
                        onAction={unarchiveSession}
                        onDelete={handleDeleteSession}
                    />
                )}
            </div>

            {activeView === 'chat' && (
                <div className="chat-panel-input">
                    <ContextChips
                        mentions={mentions}
                        fileLabels={fileAttachments.map((f) => f.label)}
                        onRemoveMention={handleRemoveMention}
                        onRemoveFile={handleRemoveFile}
                        onToggleMentionMode={handleToggleMentionMode}
                    />
                    {showModelActions && (
                        <div className="model-actions">
                            <div className="model-actions-buttons">
                                {showLoadSelected && (
                                    <button
                                        type="button"
                                        className="model-action-btn"
                                        onClick={handleLoadSelectedModel}
                                        disabled={
                                            isLoading || isCheckingLoadedModels
                                        }
                                        title="Load the selected model into the provider"
                                    >
                                        Load Selected Model
                                    </button>
                                )}
                                {showReload && (
                                    <button
                                        type="button"
                                        className="model-action-btn"
                                        onClick={handleReloadLastUsedModel}
                                        disabled={
                                            isLoading || isCheckingLoadedModels
                                        }
                                        title="Select and load the last used model"
                                    >
                                        Reload Last Used Model
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                    {mode === 'editor' && (
                        <div className="editor-actions">
                            <button
                                className="editor-action-btn"
                                onClick={() => setInput('/continue ')}
                                title="Continue writing from cursor"
                            >
                                Continue
                            </button>
                            <button
                                className="editor-action-btn"
                                onClick={() => setInput('/rewrite ')}
                                title="Rewrite selected text"
                            >
                                Rewrite
                            </button>
                            <button
                                className="editor-action-btn"
                                onClick={() => setInput('/expand ')}
                                title="Expand on selected text"
                            >
                                Expand
                            </button>
                            <button
                                className="editor-action-btn"
                                onClick={() => setInput('/summarize ')}
                                title="Summarize"
                            >
                                Summarize
                            </button>
                            <select
                                className="editor-action-select"
                                onChange={(e) => {
                                    if (e.target.value) {
                                        setInput(`/tone:${e.target.value} `);
                                        e.target.value = '';
                                    }
                                }}
                                defaultValue=""
                            >
                                <option value="" disabled>
                                    Change Tone...
                                </option>
                                <option value="formal">Formal</option>
                                <option value="casual">Casual</option>
                                <option value="poetic">Poetic</option>
                                <option value="dramatic">Dramatic</option>
                                <option value="humorous">Humorous</option>
                                <option value="dark">Dark</option>
                                <option value="whimsical">Whimsical</option>
                            </select>
                        </div>
                    )}
                    {voice.isListening && (
                        <div className="voice-indicator">
                            <span className="voice-dot" />
                            <span className="voice-label">
                                {voiceInterim
                                    ? `"${voiceInterim}"`
                                    : 'Listening...'}
                            </span>
                        </div>
                    )}
                    <div className="chat-input-wrapper">
                        <FloatingSuggestions
                            isOpen={showSlashPopup || showAtPopup}
                            groups={suggestionGroups}
                            onSelect={handleSuggestionsSelect}
                            onClose={handleSuggestionsClose}
                        />
                        <textarea
                            ref={inputRef}
                            value={input}
                            onChange={handleInputChange}
                            onKeyDown={handleKeyDown}
                            onFocus={handleLoadedModelsFocusCheck}
                            placeholder={
                                mode === 'editor'
                                    ? 'Describe what to write, or use /continue, /rewrite...'
                                    : 'Ask anything... @ to mention'
                            }
                        />
                    </div>
                    <div className="chat-panel-footer">
                        <div className="chat-panel-footer-left">
                            <button
                                title="Attach file"
                                onClick={handleAttachFile}
                            >
                                <IconPaperclip size={16} />
                            </button>

                            <div
                                className="agentProfileDropdown"
                                ref={profileDropdownRef}
                            >
                                <button
                                    type="button"
                                    className="agent-profile-trigger"
                                    onClick={() =>
                                        setShowProfileDropdown((v) => !v)
                                    }
                                    title="Select agent profile"
                                >
                                    <span>{activeProfile.name}</span>
                                    <IconChevronDown size={14} />
                                </button>
                                {showProfileDropdown &&
                                    (() => {
                                        const showSearch =
                                            agentProfiles.length > 6;
                                        const scrollable =
                                            agentProfiles.length > 6;
                                        const matches = (p: AgentProfile) =>
                                            !profileSearch ||
                                            p.name
                                                .toLowerCase()
                                                .includes(
                                                    profileSearch.toLowerCase()
                                                );
                                        const builtins = agentProfiles
                                            .filter((p) => p.builtin)
                                            .filter(matches);
                                        const customs = agentProfiles
                                            .filter((p) => !p.builtin)
                                            .filter(matches);
                                        const renderProfile = (
                                            p: AgentProfile
                                        ) => {
                                            const enabledTools =
                                                p.disableToolCalls
                                                    ? 0
                                                    : availableTools.filter(
                                                          (t) =>
                                                              !p.disabledTools.includes(
                                                                  t.name
                                                              )
                                                      ).length;
                                            return (
                                                <div
                                                    key={p.id}
                                                    className={`agent-profile-item${p.id === activeProfileId ? ' active' : ''}`}
                                                >
                                                    <button
                                                        type="button"
                                                        className="agent-profile-item-select"
                                                        onClick={() =>
                                                            handleSelectProfile(
                                                                p
                                                            )
                                                        }
                                                    >
                                                        <span className="agent-profile-item-name">
                                                            {p.id ===
                                                                activeProfileId && (
                                                                <IconCheck
                                                                    size={13}
                                                                />
                                                            )}
                                                            {p.name}
                                                        </span>
                                                        <span className="agent-profile-item-meta">
                                                            {p.disableToolCalls
                                                                ? 'Tools disabled'
                                                                : `${enabledTools}/${availableTools.length} tools`}
                                                        </span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="agent-profile-item-configure"
                                                        title={`Configure ${p.name}`}
                                                        onClick={() =>
                                                            handleProfileConfigure(
                                                                p.id
                                                            )
                                                        }
                                                    >
                                                        <IconSettings2
                                                            size={13}
                                                        />
                                                    </button>
                                                </div>
                                            );
                                        };
                                        return (
                                            <div className="agent-profile-menu">
                                                {showSearch && (
                                                    <input
                                                        className="agent-profile-search"
                                                        placeholder="Search Profiles"
                                                        value={profileSearch}
                                                        onChange={(e) =>
                                                            setProfileSearch(
                                                                e.target.value
                                                            )
                                                        }
                                                        autoFocus
                                                    />
                                                )}
                                                <div
                                                    className={`agent-profile-list${scrollable ? ' scrollable' : ''}`}
                                                >
                                                    {builtins.length > 0 && (
                                                        <div className="agent-profile-group">
                                                            <div className="agent-profile-group-label">
                                                                Built-in
                                                                Profiles
                                                            </div>
                                                            {builtins.map(
                                                                renderProfile
                                                            )}
                                                        </div>
                                                    )}
                                                    {customs.length > 0 && (
                                                        <div className="agent-profile-group">
                                                            <div className="agent-profile-group-label">
                                                                Custom Profiles
                                                            </div>
                                                            {customs.map(
                                                                renderProfile
                                                            )}
                                                        </div>
                                                    )}
                                                    {builtins.length === 0 &&
                                                        customs.length ===
                                                            0 && (
                                                            <div className="agent-profile-empty">
                                                                No profiles
                                                                found
                                                            </div>
                                                        )}
                                                </div>
                                                <button
                                                    type="button"
                                                    className="agent-profile-configure"
                                                    onClick={
                                                        handleOpenAgentProfileSettings
                                                    }
                                                >
                                                    <IconSettings2 size={14} />
                                                    Configure
                                                </button>
                                            </div>
                                        );
                                    })()}
                            </div>

                            <div
                                className="model-select-dropdown"
                                ref={modelDropdownRef}
                            >
                                <button
                                    type="button"
                                    className="model-select-trigger"
                                    onClick={() =>
                                        !modelPickerDisabled &&
                                        setShowModelDropdown((v) => !v)
                                    }
                                    disabled={modelPickerDisabled}
                                    aria-haspopup="listbox"
                                    aria-expanded={showModelDropdown}
                                    title="Select a model"
                                >
                                    <span className="model-select-trigger-label">
                                        {selectedModelLabel ||
                                            getPlaceholderText()}
                                    </span>
                                    {(selectedTargetIsLoading ||
                                        loadedTargetMatchesSelected) && (
                                        <span
                                            className={`model-select-dot ${
                                                selectedTargetIsLoading
                                                    ? 'loading'
                                                    : 'loaded'
                                            }`}
                                            title={
                                                selectedTargetIsLoading
                                                    ? 'Loading model…'
                                                    : 'Model loaded'
                                            }
                                            aria-label={
                                                selectedTargetIsLoading
                                                    ? 'Loading model'
                                                    : 'Model loaded'
                                            }
                                        />
                                    )}
                                    <IconChevronDown size={14} />
                                </button>
                                {showModelDropdown && (
                                    <div className="model-select-panel">
                                        <div className="model-select-options">
                                            {enabledProviders.map(
                                                (provider) => {
                                                    const models =
                                                        enabledModels[
                                                            provider.id
                                                        ] || [];
                                                    if (models.length === 0)
                                                        return null;
                                                    return (
                                                        <div
                                                            key={provider.id}
                                                            className="model-select-group"
                                                        >
                                                            <div className="model-select-group-label">
                                                                {provider.label}
                                                            </div>
                                                            {models.map(
                                                                (model) => {
                                                                    const label =
                                                                        getModelDisplayName(
                                                                            model,
                                                                            settings
                                                                                ?.providers
                                                                                ?.modelDisplayMode ??
                                                                                'label'
                                                                        );
                                                                    const isSelected =
                                                                        model.id ===
                                                                        selectedModel;
                                                                    const isLoaded =
                                                                        loadedModel?.providerId ===
                                                                            provider.id &&
                                                                        (loadedModel?.modelId ===
                                                                            model.id ||
                                                                            loadedModel?.modelName ===
                                                                                model.label);
                                                                    const isLoadingThis =
                                                                        loadingModelTarget?.providerId ===
                                                                            provider.id &&
                                                                        (loadingModelTarget?.modelId ===
                                                                            model.id ||
                                                                            loadingModelTarget?.modelName ===
                                                                                model.label);
                                                                    return (
                                                                        <button
                                                                            key={
                                                                                model.id
                                                                            }
                                                                            type="button"
                                                                            className={`model-select-option${isSelected ? ' selected' : ''}${isLoaded ? ' loaded' : ''}${isLoadingThis ? ' loading' : ''}`}
                                                                            onClick={() => {
                                                                                setSelectedModel(
                                                                                    model.id
                                                                                );
                                                                                setShowModelDropdown(
                                                                                    false
                                                                                );
                                                                            }}
                                                                            title={
                                                                                label
                                                                            }
                                                                        >
                                                                            <span className="model-select-option-label">
                                                                                {
                                                                                    label
                                                                                }
                                                                            </span>
                                                                            {(isLoadingThis ||
                                                                                isLoaded) && (
                                                                                <span
                                                                                    className={`model-select-dot ${
                                                                                        isLoadingThis
                                                                                            ? 'loading'
                                                                                            : 'loaded'
                                                                                    }`}
                                                                                    title={
                                                                                        isLoadingThis
                                                                                            ? 'Loading model…'
                                                                                            : 'Model loaded'
                                                                                    }
                                                                                    aria-label={
                                                                                        isLoadingThis
                                                                                            ? 'Loading model'
                                                                                            : 'Model loaded'
                                                                                    }
                                                                                />
                                                                            )}
                                                                        </button>
                                                                    );
                                                                }
                                                            )}
                                                        </div>
                                                    );
                                                }
                                            )}
                                        </div>
                                        {(modelStatusText || showUnload) && (
                                            <div className="model-select-footer">
                                                {modelStatusText && (
                                                    <span className="model-select-status-error">
                                                        {modelStatusText}
                                                    </span>
                                                )}
                                                {showUnload && (
                                                    <button
                                                        type="button"
                                                        className="model-action-btn model-select-unload"
                                                        onClick={() =>
                                                            void handleUnloadLoadedModel()
                                                        }
                                                        disabled={
                                                            isLoading ||
                                                            isCheckingLoadedModels
                                                        }
                                                        title="Unload the loaded model from the provider"
                                                    >
                                                        Unload Loaded Model
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="chat-panel-footer-right">
                            <button
                                title={
                                    voice.isListening
                                        ? 'Stop recording'
                                        : 'Voice input'
                                }
                                onClick={voice.toggle}
                                className={
                                    voice.isListening ? 'voice-active' : ''
                                }
                                disabled={!voice.isSupported}
                            >
                                <IconMicrophone size={16} />
                            </button>
                            <button
                                onClick={() => handleSubmit()}
                                disabled={
                                    !input.trim() ||
                                    isLoading ||
                                    isCheckingLoadedModels ||
                                    selectedModel === 'Select a Model'
                                }
                                title={
                                    selectedModel === 'Select a Model' ||
                                    selectedModel === 'Enable a Provider'
                                        ? getPlaceholderText()
                                        : 'Send'
                                }
                            >
                                <IconSend size={16} />
                            </button>
                            {isLoading && (
                                <button
                                    onClick={() => {
                                        abortControllerRef.current?.abort();
                                        abortControllerRef.current = null;
                                    }}
                                    title="Cancel response"
                                    className="cancel-stream-btn"
                                >
                                    <IconX size={16} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {showSettings && (
                <SettingsDialog
                    open={showSettings}
                    onClose={() => setShowSettings(false)}
                    defaultRoute={settingsRoute}
                />
            )}

            {structureDialogOpen && structureDialogData && (
                <SceneStructureReviewDialog
                    open={structureDialogOpen}
                    onClose={() => {
                        setStructureDialogOpen(false);
                        setStructureDialogData(null);
                    }}
                    initialScenes={structureDialogData.scenes}
                    initialSequences={structureDialogData.sequences}
                    mode={structureDialogData.mode}
                    onConfirm={async (confirmedScenes, confirmedSequences) => {
                        const msgId = structureDialogData.msgId;
                        setStructureDialogOpen(false);
                        setStructureDialogData(null);
                        try {
                            if (onCreateScenesAndSequences) {
                                const mode =
                                    structureDialogData.mode || 'create';
                                const removedIds =
                                    mode === 'merge'
                                        ? confirmedScenes
                                              .filter(
                                                  (s) =>
                                                      s.diffStatus === 'removed'
                                              )
                                              .map((s) => s.id!)
                                              .filter(Boolean)
                                              .concat(
                                                  confirmedSequences
                                                      .filter(
                                                          (s) =>
                                                              s.diffStatus ===
                                                              'removed'
                                                      )
                                                      .map((s) => s.id!)
                                                      .filter(Boolean)
                                              )
                                        : mode === 'replace'
                                          ? (() => {
                                                const chId =
                                                    activeTabType === 'chapter'
                                                        ? activeTabId
                                                        : null;
                                                if (!chId) return [];
                                                return scenes
                                                    .filter(
                                                        (s) =>
                                                            s.chapterId === chId
                                                    )
                                                    .map((s) => s.id)
                                                    .concat(
                                                        sequences
                                                            .filter(
                                                                (s) =>
                                                                    s.chapterId ===
                                                                    chId
                                                            )
                                                            .map((s) => s.id)
                                                    );
                                            })()
                                          : [];

                                // For merge: only create/update included items
                                const scenesToCreate = confirmedScenes
                                    .filter((s) => s.included)
                                    .map((s) => ({
                                        id: s.id || undefined,
                                        title: s.title,
                                        summary: s.summary || null,
                                        setting: s.setting || null,
                                        charactersPresent:
                                            s.charactersPresent.length > 0
                                                ? JSON.stringify(
                                                      s.charactersPresent
                                                  )
                                                : null,
                                        keyEvents:
                                            s.keyEvents.length > 0
                                                ? JSON.stringify(s.keyEvents)
                                                : null,
                                        conflict: s.conflict || null,
                                        duration: s.duration || null,
                                    }));
                                const seqsToCreate = confirmedSequences
                                    .filter((s) => s.included)
                                    .map((s) => ({
                                        id: s.id || undefined,
                                        title: s.title,
                                        summary: s.summary || null,
                                        sceneIndices: s.sceneIndices,
                                    }));

                                await onCreateScenesAndSequences(
                                    scenesToCreate,
                                    seqsToCreate,
                                    mode,
                                    removedIds
                                );
                                setPendingStructureData((prev) => {
                                    const copy = { ...prev };
                                    delete copy[msgId];
                                    return copy;
                                });
                            }
                        } catch (err) {
                            console.error('Failed to create structure:', err);
                        }
                    }}
                />
            )}
        </div>
    );
}
