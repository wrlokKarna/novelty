export type ProviderType =
    'lm-studio' | 'openai' | 'anthropic' | 'ollama' | 'custom';

export interface Model {
    id: string;
    label: string;
    alias?: string;
    labelType: boolean;
    favorite: boolean;
    enabled: boolean;
    active: boolean;
    supportsTools?: boolean;
}

export type ProviderKeepAliveMode = 'forever' | 'default' | 'custom';
export type ProviderContextLengthMode = 'default' | 'custom';

export type ProviderRuntimeSettings = {
    keepAlive: ProviderKeepAliveMode;
    keepAliveSeconds?: number;
    contextLength: ProviderContextLengthMode;
    contextLengthTokens?: number;
};

export type Provider = {
    id: string;
    label: string;
    url: {
        base: string;
        port?: number;
        endpoint: {
            type: ProviderType;
            value: string;
        };
    };
    api?: string;
    models: Model[];
    enabled: boolean;
    runtime?: ProviderRuntimeSettings;
};

export interface ProviderConf {
    showAlias: boolean;
    providers: Provider[];
}
