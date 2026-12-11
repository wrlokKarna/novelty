import type {
    BuiltInThemeMeta,
    ThemeActive,
    ThemeDefinition,
    ThemesBuiltIn,
} from '@/shared/types/project/settings/appearance/theme';

//'@/shared/types/utils/contexts/theme';

export const BUILT_IN_THEMES: Record<ThemesBuiltIn, BuiltInThemeMeta> = {
    'midnight-amber': {
        id: 'midnight-amber',
        name: 'Midnight Amber',
        isBuiltIn: true,
        supportedModes: 'both',
        defaultShape: 'rounded',
        defaultDensity: 'comfortable',
    },
    'sapphire-slate': {
        id: 'sapphire-slate',
        name: 'Sapphire Slate',
        isBuiltIn: true,
        supportedModes: 'both',
        defaultShape: 'rounded',
        defaultDensity: 'comfortable',
    },
    'midnight-gold': {
        id: 'midnight-gold',
        name: 'Midnight Gold',
        isBuiltIn: true,
        supportedModes: 'dark',
        defaultShape: 'pill',
        defaultDensity: 'comfortable',
    },
    'emerald-noir': {
        id: 'emerald-noir',
        name: 'Emerald Noir',
        isBuiltIn: true,
        supportedModes: 'dark',
        defaultShape: 'sharp',
        defaultDensity: 'compact',
    },
    'crimson-dusk': {
        id: 'crimson-dusk',
        name: 'Crimson Dusk',
        isBuiltIn: true,
        supportedModes: 'both',
        defaultShape: 'pill',
        defaultDensity: 'spacious',
    },
    'legacy-blue': {
        id: 'legacy-blue',
        name: 'Classic Dark',
        isBuiltIn: true,
        supportedModes: 'dark',
        defaultShape: 'rounded',
        defaultDensity: 'comfortable',
    },
};

export function getThemeMetadata(
    themeId: ThemeActive,
    customThemes?: Record<string, ThemeDefinition>
): BuiltInThemeMeta | ThemeDefinition {
    // Backward compat: "default" was renamed to "midnight-amber".
    const resolvedId = themeId === 'default' ? 'midnight-amber' : themeId;

    if (resolvedId in BUILT_IN_THEMES) {
        return BUILT_IN_THEMES[resolvedId as ThemesBuiltIn];
    }
    if (customThemes && customThemes[resolvedId]) {
        return customThemes[resolvedId];
    }
    return BUILT_IN_THEMES['midnight-amber'];
}
