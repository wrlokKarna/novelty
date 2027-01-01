import type {
    ApiMessage,
    ChatMessage,
    ToolCall,
    ToolStep,
    UserChatMessage,
} from '../../../shared/types/ai';
import type { Model, Provider } from '../../../shared/types/ai/provider';
import { getRPC } from '../../contexts/RPCContext';

export function toApiMessages(messages: ChatMessage[]): ApiMessage[] {
    return messages.map((m) => ({
        role: m.role,
        content:
            m.role === 'assistant'
                ? m.content[m.currentVariantIndex]
                : m.content,
    }));
}

export interface LLMTool {
    type: string;
    function: {
        name: string;
        description: string | undefined;
        parameters: {
            [x: string]: unknown;
            type: 'object';
            properties?: Record<string, object> | undefined;
            required?: string[] | undefined;
        };
    };
}

export interface ChatCompletionRequest {
    model: string;
    messages: ApiMessage[];
    temperature?: number;
    max_tokens?: number;
    stream?: boolean;
    tools?: LLMTool[];
    stream_options?: boolean | { include_usage?: boolean };
    keep_alive?: number;
    options?: { num_ctx?: number };
}

export interface ChatCompletionResponse {
    id: string;
    object: string;
    created: number;
    model: string;
    choices: {
        index: number;
        message: {
            role: string;
            content: string | null;
            reasoning_content?: string;
            reasoning?: string;
            tool_calls?: ToolCall[];
        };
        finish_reason: string;
    }[];
    usage?: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    };
}

export interface AICompletionOptions {
    enabledModel: {
        provider: Provider;
        activeModelId?: string;
    };
    messages: ChatMessage[];
    systemPrompt?: string;
    temperature?: number;
    maxTokens?: number;
    onChunk?: (chunk: string) => void;
    onReasoningChunk?: (chunk: string) => void;
    onToolStep?: (step: ToolStep) => void;
    signal?: AbortSignal;
    connectTimeoutMs?: number;
    chunkTimeoutMs?: number;
    supportsTools?: boolean;
    onToolSupportDetermined?: (modelId: string, supports: boolean) => void;
    maxToolRounds?: number;
    allowedToolNames?: string[];
}

export interface ChatCompletionResult {
    content: string;
    reasoning_content?: string;
    usage: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    } | null;
}

interface RoundResult {
    content: string;
    reasoning: string;
    toolCalls: ToolCall[];
    usage: ChatCompletionResult['usage'];
}

export class AIAbortError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AIAbortError';
    }
}

function withTimeout<T>(
    promise: Promise<T>,
    ms: number,
    timeoutController: AbortController,
    signal?: AbortSignal,
    label = 'Request'
): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        let settled = false;

        const finishReject = (err: unknown) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener('abort', onExternalAbort);
            reject(err);
        };

        const finishResolve = (result: T) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener('abort', onExternalAbort);
            resolve(result);
        };

        const onExternalAbort = () => {
            const reason =
                signal?.reason ?? new DOMException('Aborted', 'AbortError');
            if (!timeoutController.signal.aborted) {
                timeoutController.abort(reason);
            }
            finishReject(new AIAbortError('You halted this response'));
        };

        const timer = setTimeout(() => {
            if (!timeoutController.signal.aborted) {
                timeoutController.abort(
                    new DOMException(
                        `Timed out after ${Math.round(ms / 1000)}s`,
                        'TimeoutError'
                    )
                );
            }
            finishReject(
                new AIAbortError(
                    `${label} timed out after ${Math.round(ms / 1000)}s`
                )
            );
        }, ms);

        if (signal) {
            if (signal.aborted) {
                onExternalAbort();
                return;
            }
            signal.addEventListener('abort', onExternalAbort, { once: true });
        }

        promise.then(finishResolve, (err) => {
            if (err instanceof AIAbortError) {
                finishReject(err);
            } else if (timeoutController.signal.aborted && !signal?.aborted) {
                finishReject(
                    new AIAbortError(
                        `${label} timed out after ${Math.round(ms / 1000)}s`
                    )
                );
            } else {
                finishReject(err);
            }
        });
    });
}

export async function chatCompletion(
    url: string,
    toolSupported: boolean,
    options: AICompletionOptions
): Promise<ChatCompletionResult> {
    const { messages, systemPrompt, signal } = options;

    const activeModel = options.enabledModel.provider.models.find(
        (m) => m.id === options.enabledModel.activeModelId
    );
    const modelLabel = activeModel?.label || 'local-model';

    console.log('ai.ts', modelLabel);
    /*
        let toolsSupported: boolean =
            options.supportsTools ?? activeModel?.supportsTools ?? false;
        if (
            options.supportsTools === undefined &&
            activeModel?.supportsTools === undefined
        ) {
            const cacheKey = `${url}:${modelLabel}`;
            if (toolSupportCache.has(cacheKey)) {
                toolsSupported = toolSupportCache.get(cacheKey)!;
            } else {
                toolsSupported = await checkModelToolSupport(url, modelLabel);
                toolSupportCache.set(cacheKey, toolsSupported);
                if (activeModel) {
                    options.onToolSupportDetermined?.(
                        activeModel.id,
                        toolsSupported
                    );
                }
            }
        }
    */
    const apiMessages = toApiMessages(messages);
    if (systemPrompt) {
        apiMessages.unshift({ role: 'system', content: systemPrompt });
    }

    //const tools = toolSupported ? await getCachedTools() : undefined;

    /*
    console.log(
        '[ai.ts] tools available:',
        tools && tools.length > 0
            ? tools.map((tool) => tool.function.name)
            : 'none'
    );
    */

    const controller = new AbortController();
    if (signal) {
        if (signal.aborted) {
            throw new AIAbortError('Request was aborted');
        }
        signal.addEventListener('abort', () => controller.abort(), {
            once: true,
        });
    }

    return runAgenticLoop(
        url,
        toolSupported,
        options,
        apiMessages,
        controller.signal
    );
}

interface StreamingCompletionHandlers {
    onChunk?: (chunk: string) => void;
    onReasoningChunk?: (chunk: string) => void;
    chunkTimeoutMs?: number;
}

async function readStreamingCompletion(
    response: Response,
    handlers: StreamingCompletionHandlers
): Promise<RoundResult> {
    const { onChunk, onReasoningChunk, chunkTimeoutMs = 120_000 } = handlers;

    if (!response.body) {
        return readJsonCompletion(response);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let lineBuffer = '';
    let content = '';
    let reasoning = '';
    let usage: ChatCompletionResult['usage'] = null;
    const streamedToolCalls: Record<
        number,
        {
            id?: string;
            type: string;
            function: { name: string; arguments: string };
        }
    > = {};

    const handleLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) return;

        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') return;

        let parsed: {
            usage?: {
                prompt_tokens?: number;
                completion_tokens?: number;
                total_tokens?: number;
            };
            choices?: {
                delta?: {
                    content?: string;
                    reasoning_content?: string;
                    reasoning?: string;
                    tool_calls?: {
                        index?: number;
                        id?: string;
                        type?: string;
                        function?: { name?: string; arguments?: string };
                    }[];
                };
            }[];
        };
        try {
            parsed = JSON.parse(data);
        } catch {
            return;
        }

        if (parsed.usage) {
            usage = {
                prompt_tokens: parsed.usage.prompt_tokens ?? 0,
                completion_tokens: parsed.usage.completion_tokens ?? 0,
                total_tokens: parsed.usage.total_tokens ?? 0,
            };
        }

        const delta = parsed.choices?.[0]?.delta;
        if (!delta) return;

        if (delta.content) {
            content += delta.content;
            onChunk?.(delta.content);
        }

        const reasoningDelta = delta.reasoning_content || delta.reasoning || '';
        if (reasoningDelta) {
            reasoning += reasoningDelta;
            onReasoningChunk?.(reasoningDelta);
        }

        if (Array.isArray(delta.tool_calls)) {
            console.log('[delta tools]', delta.tool_calls);
            for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                if (!streamedToolCalls[idx]) {
                    streamedToolCalls[idx] = {
                        id: tc.id || `call_${idx}_${Date.now()}`,
                        type: tc.type || 'function',
                        function: {
                            name: tc.function?.name || '',
                            arguments: '',
                        },
                    };
                }
                const accumulated = streamedToolCalls[idx];
                if (tc.id) {
                    accumulated.id = tc.id;
                }
                const nameFragment = tc.function?.name;
                if (nameFragment) {
                    if (!accumulated.function.name) {
                        accumulated.function.name = nameFragment;
                    } else if (
                        !nameFragment.startsWith(accumulated.function.name) &&
                        !accumulated.function.name.endsWith(nameFragment)
                    ) {
                        accumulated.function.name += nameFragment;
                    }
                }
                if (tc.function?.arguments) {
                    accumulated.function.arguments += tc.function.arguments;
                }
            }
        }
    };

    while (true) {
        const readPromise = reader.read();
        const result = await Promise.race([
            readPromise,
            new Promise<{ done: true; value: undefined }>((_, reject) => {
                const timer = setTimeout(() => {
                    reader.cancel().catch(() => {});
                    reject(
                        new AIAbortError(
                            `No data received for ${Math.round(chunkTimeoutMs / 1000)}s, stream may be stuck`
                        )
                    );
                }, chunkTimeoutMs);
                readPromise
                    .then(() => clearTimeout(timer))
                    .catch(() => clearTimeout(timer));
            }),
        ]);

        if (result.done) break;

        lineBuffer += decoder.decode(result.value, { stream: true });
        const lines = lineBuffer.split('\n');
        lineBuffer = lines.pop() ?? '';
        for (const line of lines) handleLine(line);
    }

    lineBuffer += decoder.decode();
    if (lineBuffer.trim()) handleLine(lineBuffer);

    return {
        content,
        reasoning,
        toolCalls: Object.values(streamedToolCalls),
        usage,
    };
}

async function readJsonCompletion(response: Response): Promise<RoundResult> {
    const result: ChatCompletionResponse = await response.json();
    const message = result.choices?.[0]?.message;

    return {
        content: message?.content || '',
        reasoning: message?.reasoning_content || message?.reasoning || '',
        toolCalls: message?.tool_calls ?? [],
        usage: result.usage ?? null,
    };
}

async function runCompletionRound(
    url: string,
    request: ChatCompletionRequest,
    options: AICompletionOptions,
    signal?: AbortSignal
): Promise<RoundResult> {
    const timeoutMs = options.connectTimeoutMs ?? 30_000;
    const timeoutController = new AbortController();

    const combinedSignal =
        signal && typeof AbortSignal.any === 'function'
            ? AbortSignal.any([signal, timeoutController.signal])
            : timeoutController.signal;

    // If AbortSignal.any isn't available, forward external aborts to timeoutController
    const onExternalAbort = () => timeoutController.abort(signal?.reason);
    if (signal && combinedSignal === timeoutController.signal) {
        if (signal.aborted) {
            timeoutController.abort(signal.reason);
        } else {
            signal.addEventListener('abort', onExternalAbort, { once: true });
        }
    }

    const fetchPromise = fetch(`${url.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: combinedSignal,
    });

    let response: Response;
    try {
        response = await withTimeout(
            fetchPromise,
            timeoutMs,
            timeoutController,
            signal,
            'Connection'
        );
    } finally {
        signal?.removeEventListener('abort', onExternalAbort);
    }

    if (!response.ok) {
        const error = await response.text();
        console.error(
            '[ai.ts] AI request failed:',
            response.status,
            error,
            request
        );
        throw new Error(`AI request failed: ${response.status} ${error}`);
    }

    if (options.onChunk && response.body) {
        return readStreamingCompletion(response, {
            onChunk: options.onChunk,
            onReasoningChunk: options.onReasoningChunk,
            chunkTimeoutMs: options.chunkTimeoutMs,
        });
    }

    return readJsonCompletion(response);
}

async function runAgenticLoop(
    url: string,
    toolSupported: boolean,
    options: AICompletionOptions,
    apiMessages: ApiMessage[],
    //tools: LLMTool[] | undefined,
    signal?: AbortSignal
): Promise<ChatCompletionResult> {
    const { onChunk, onToolStep } = options;
    const rpc = getRPC();

    const provider = options.enabledModel.provider;
    const activeModel = provider.models.find(
        (m) => m.id === options.enabledModel.activeModelId
    );
    const modelLabel = activeModel?.label || 'local-model';

    const runtimeParams =
        provider.url?.endpoint?.type === 'ollama'
            ? getProviderRuntimeParams(provider)
            : null;
    const runtimeRequestFields = runtimeParams
        ? {
              ...(runtimeParams.keepAlive !== undefined
                  ? { keep_alive: runtimeParams.keepAlive }
                  : {}),
              ...(runtimeParams.numCtx !== undefined
                  ? { options: { num_ctx: runtimeParams.numCtx } }
                  : {}),
          }
        : {};

    const configuredRounds = options.maxToolRounds ?? 10;
    const maxRounds = configuredRounds <= 0 ? Infinity : configuredRounds;

    let content = '';
    let reasoning = '';
    let usage: ChatCompletionResult['usage'] = null;

    let round = 0;
    if (toolSupported) {
        const allTools = await getCachedTools();
        const tools = options.allowedToolNames
            ? allTools.filter((tool) =>
                  options.allowedToolNames!.includes(tool.function.name)
              )
            : allTools;
        for (; round < maxRounds; round++) {
            const request: ChatCompletionRequest = {
                model: modelLabel,
                messages: apiMessages,
                temperature: options.temperature ?? 0.7,
                max_tokens: options.maxTokens ?? 2048,
                stream: !!onChunk,
                ...(tools && tools.length > 0 ? { tools } : {}),
                stream_options: { include_usage: true },
                ...runtimeRequestFields,
            };

            console.log(
                `[ai.ts] round ${round + 1}${maxRounds === Infinity ? '' : `/${maxRounds}`}`,
                JSON.stringify({
                    model: request.model,
                    messages: request.messages.length,
                    tools: tools?.length ?? 0,
                })
            );

            const roundResult = await runCompletionRound(
                url,
                request,
                options,
                signal
            );

            content += roundResult.content;
            reasoning += roundResult.reasoning;
            usage = roundResult.usage ?? usage;

            if (roundResult.toolCalls.length === 0) break;

            console.log('[toolCalls]', roundResult.toolCalls);
            console.log('round result', roundResult);

            // Add assistant message with tool calls to conversation history.
            apiMessages.push({
                role: 'assistant',
                content: roundResult.content || null,
                tool_calls: roundResult.toolCalls,
            });

            for (const toolCall of roundResult.toolCalls) {
                const toolName = toolCall.function.name;
                console.log('[toolName]', toolName);
                const toolStepId = toolCall.id ?? crypto.randomUUID();

                if (
                    options.allowedToolNames &&
                    !options.allowedToolNames.includes(toolName)
                ) {
                    const deniedText = `Tool '${toolName}' is disabled for this agent profile.`;
                    onToolStep?.({
                        type: 'tool',
                        id: toolStepId,
                        name: toolName,
                        arguments:
                            typeof toolCall.function.arguments === 'string'
                                ? toolCall.function.arguments
                                : JSON.stringify(
                                      toolCall.function.arguments ?? {}
                                  ),
                        result: deniedText,
                        status: 'error',
                    });
                    apiMessages.push({
                        role: 'tool',
                        tool_call_id: toolCall.id,
                        name: toolName,
                        content: deniedText,
                    });
                    continue;
                }
                const rawArguments =
                    typeof toolCall.function.arguments === 'string'
                        ? toolCall.function.arguments
                        : JSON.stringify(toolCall.function.arguments ?? {});

                onToolStep?.({
                    type: 'tool',
                    id: toolStepId,
                    name: toolName,
                    arguments: rawArguments,
                    status: 'running',
                });

                let toolArgs: Record<string, unknown> = {};

                if (typeof toolCall.function.arguments === 'string') {
                    try {
                        toolArgs = JSON.parse(toolCall.function.arguments);
                    } catch {
                        toolArgs = {};
                    }
                } else if (
                    typeof toolCall.function.arguments === 'object' &&
                    toolCall.function.arguments !== null
                ) {
                    toolArgs = toolCall.function.arguments as Record<
                        string,
                        unknown
                    >;
                }

                console.log(
                    `[ai.ts] Executing tool '${toolName}' with arguments:`,
                    toolArgs
                );

                let resultText: string;
                let toolStatus: ToolStep['status'] = 'completed';
                try {
                    const execResult = await rpc.request['ai:execute-tool']({
                        name: toolName,
                        arguments: toolArgs,
                    });

                    if (
                        execResult?.content &&
                        Array.isArray(execResult.content)
                    ) {
                        resultText = execResult.content
                            .map(
                                (item: {
                                    text?: string;
                                    [k: string]: unknown;
                                }) => item.text || JSON.stringify(item)
                            )
                            .join('\n');
                    } else {
                        resultText = JSON.stringify(execResult);
                    }
                } catch (error) {
                    console.error(
                        `[ai.ts] Error executing tool '${toolName}':`,
                        error
                    );
                    toolStatus = 'error';
                    resultText = `Error executing tool '${toolName}': ${error instanceof Error ? error.message : String(error)}`;
                }

                console.log(`[ai.ts] Tool '${toolName}' result:`, resultText);

                onToolStep?.({
                    type: 'tool',
                    id: toolStepId,
                    name: toolName,
                    arguments: rawArguments,
                    result: resultText,
                    status: toolStatus,
                });

                // Add tool execution result to conversation history.
                apiMessages.push({
                    role: 'tool',
                    tool_call_id: toolCall.id,
                    name: toolName,
                    content: resultText,
                });
            }
        }
    } else if (toolSupported === false) {
        // for (; round < maxRounds; round++) {
        const request: ChatCompletionRequest = {
            model: modelLabel,
            messages: apiMessages,
            temperature: options.temperature ?? 0.7,
            max_tokens: options.maxTokens ?? 2048,
            stream: !!onChunk,
            stream_options: { include_usage: true },
            ...runtimeRequestFields,
        };
        console.log('onChunk', onChunk);

        /*
        console.log(
            `[ai.ts] round ${round + 1}${maxRounds === Infinity ? '' : `/${maxRounds}`}`,
            JSON.stringify({
                model: request.model,
                messages: request.messages.length,
                tools: tools?.length ?? 0,
            })
        );
*/
        const roundResult = await runCompletionRound(
            url,
            request,
            options,
            signal
        );

        content += roundResult.content;
        reasoning += roundResult.reasoning;
        usage = roundResult.usage ?? usage;

        console.log('round result', roundResult);

        //if (roundResult.toolCalls.length === 0) break;

        //console.log('[toolCalls]', roundResult.toolCalls);

        // Add assistant message with tool calls to conversation history.
        apiMessages.push({
            role: 'assistant',
            content: roundResult.content || null,
            //tool_calls: roundResult.toolCalls,
        });

        /*

        for (const toolCall of roundResult.toolCalls) {
            const toolName = toolCall.function.name;
            console.log('[toolName]', toolName);
            const toolStepId = toolCall.id ?? crypto.randomUUID();
            const rawArguments =
                typeof toolCall.function.arguments === 'string'
                    ? toolCall.function.arguments
                    : JSON.stringify(toolCall.function.arguments ?? {});

            onToolStep?.({
                type: 'tool',
                id: toolStepId,
                name: toolName,
                arguments: rawArguments,
                status: 'running',
            });

            let toolArgs: Record<string, unknown> = {};

            if (typeof toolCall.function.arguments === 'string') {
                try {
                    toolArgs = JSON.parse(toolCall.function.arguments);
                } catch {
                    toolArgs = {};
                }
            } else if (
                typeof toolCall.function.arguments === 'object' &&
                toolCall.function.arguments !== null
            ) {
                toolArgs = toolCall.function.arguments as Record<
                    string,
                    unknown
                >;
            }

            console.log(
                `[ai.ts] Executing tool '${toolName}' with arguments:`,
                toolArgs
            );

            let resultText: string;
            let toolStatus: ToolStep['status'] = 'completed';
            try {
                const execResult = await rpc.request['ai:execute-tool']({
                    name: toolName,
                    arguments: toolArgs,
                });

                if (execResult?.content && Array.isArray(execResult.content)) {
                    resultText = execResult.content
                        .map(
                            (item: { text?: string;[k: string]: unknown }) =>
                                item.text || JSON.stringify(item)
                        )
                        .join('\n');
                } else {
                    resultText = JSON.stringify(execResult);
                }
            } catch (error) {
                console.error(
                    `[ai.ts] Error executing tool '${toolName}':`,
                    error
                );
                toolStatus = 'error';
                resultText = `Error executing tool '${toolName}': ${error instanceof Error ? error.message : String(error)}`;
            }

            console.log(`[ai.ts] Tool '${toolName}' result:`, resultText);

            onToolStep?.({
                type: 'tool',
                id: toolStepId,
                name: toolName,
                arguments: rawArguments,
                result: resultText,
                status: toolStatus,
            });

            // Add tool execution result to conversation history.
            apiMessages.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                name: toolName,
                content: resultText,
            });
        }
        */
        //}
    }

    if (round >= maxRounds) {
        console.warn(
            `[ai.ts] Reached the maximum of ${maxRounds} tool rounds, returning partial result`
        );
    }

    return {
        content,
        reasoning_content: reasoning || undefined,
        usage,
    };
}

export async function generateCompletion(
    endpoint: string,
    toolEnabled: boolean,
    enabledModel: {
        provider: Provider;
        activeModelId?: string;
    },
    prompt: string,
    options?: {
        temperature?: number;
        maxTokens?: number;
    }
): Promise<ChatCompletionResult> {
    const msg: UserChatMessage = {
        id: crypto.randomUUID(),
        sessionId: '',
        role: 'user',
        content: prompt,
        mode: 'assistant',
        timestamp: new Date().toISOString(),
    };
    return chatCompletion(endpoint, toolEnabled, {
        enabledModel,
        messages: [msg],
        temperature: options?.temperature,
        maxTokens: options?.maxTokens,
    });
}

export async function streamCompletion(
    endpoint: string,
    toolEnabled: boolean,
    enabledModel: {
        provider: Provider;
        activeModelId?: string;
    },
    prompt: string,
    onChunk: (chunk: string) => void,
    options?: {
        temperature?: number;
        maxTokens?: number;
    }
): Promise<ChatCompletionResult> {
    const msg: UserChatMessage = {
        id: crypto.randomUUID(),
        sessionId: '',
        role: 'user',
        content: prompt,
        mode: 'assistant',
        timestamp: new Date().toISOString(),
    };
    return chatCompletion(endpoint, toolEnabled, {
        enabledModel,
        messages: [msg],
        temperature: options?.temperature,
        maxTokens: options?.maxTokens,
        onChunk,
    });
}

export async function checkProviderConnection(
    endpoint: string = 'http://localhost:1234'
): Promise<boolean> {
    try {
        const response = await fetch(`${endpoint}/models`);
        return response.ok;
    } catch {
        return false;
    }
}

export async function getModelsFromProvider(
    endpoint: string = 'http://localhost:1234'
): Promise<Model[]> {
    try {
        const response = await fetch(`${endpoint}/models`);
        if (!response.ok) return [];
        const data = await response.json();
        console.log('data', data);
        return (
            data.data?.map((m: Model) => {
                const model: Model = {
                    id: crypto.randomUUID().slice(0, 8),
                    label: m.id,
                    labelType: false,
                    favorite: false,
                    enabled: false,
                    active: false,
                };
                return model;
            }) || []
        );
    } catch {
        return [];
    }
}

const LOCAL_HOSTS = new Set([
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '::1',
    '[::1]',
]);

/** Resolves the provider host, appending the configured port for local servers when absent. */
export function getProviderBaseUrl(provider: Provider): string {
    const base = (provider.url?.base ?? '').trim().replace(/\/+$/, '');
    if (!base) return '';

    const port = provider.url?.port;
    if (!port) return base;

    try {
        const parsed = new URL(base);
        if (!parsed.port && LOCAL_HOSTS.has(parsed.hostname)) {
            parsed.port = String(port);
            return parsed.toString().replace(/\/+$/, '');
        }
    } catch {
        /* base is not a full URL; use as-is */
    }
    return base;
}

/** Resolves the full OpenAI-compatible API URL (base + port + endpoint). */
export function getProviderApiUrl(provider: Provider): string {
    const base = getProviderBaseUrl(provider);
    if (!base) return '';
    const endpoint = (provider.url?.endpoint?.value ?? '')
        .trim()
        .replace(/^\/+|\/+$/g, '');
    return endpoint ? `${base}/${endpoint}` : base;
}

function getProviderHeaders(provider: Provider): Record<string, string> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
    };
    if (provider.api?.trim()) {
        headers.Authorization = provider.api.trim().startsWith('Bearer ')
            ? provider.api.trim()
            : `Bearer ${provider.api.trim()}`;
    }
    return headers;
}

export type ProviderRuntimeParams = {
    keepAlive?: number;
    numCtx?: number;
    contextLength?: number;
};

export function getProviderRuntimeParams(
    provider: Provider
): ProviderRuntimeParams {
    const runtime = provider.runtime;
    let keepAlive: number | undefined;
    if (runtime?.keepAlive === 'forever') {
        keepAlive = -1;
    } else if (runtime?.keepAlive === 'custom') {
        const seconds = runtime.keepAliveSeconds;
        if (
            typeof seconds === 'number' &&
            Number.isFinite(seconds) &&
            seconds > 0
        ) {
            keepAlive = Math.floor(seconds);
        }
    }

    let contextLength: number | undefined;
    if (runtime?.contextLength === 'custom') {
        const tokens = runtime.contextLengthTokens;
        if (
            typeof tokens === 'number' &&
            Number.isFinite(tokens) &&
            tokens > 0
        ) {
            contextLength = Math.floor(tokens);
        }
    }

    return { keepAlive, numCtx: contextLength, contextLength };
}

export type ModelLoadResult = {
    loaded: boolean;
    instanceId?: string;
};

export type ProviderLoadedModels = {
    names: string[];
    instanceIds: Record<string, string>;
    contextLengths: Record<string, number>;
    supported: boolean;
};

export async function loadModelInProvider(
    provider: Provider,
    modelName: string
): Promise<ModelLoadResult> {
    const base = getProviderBaseUrl(provider);
    const apiUrl = getProviderApiUrl(provider);
    if (!base || !modelName) return { loaded: false };

    const headers = getProviderHeaders(provider);
    const type = provider.url?.endpoint?.type;
    const runtimeParams = getProviderRuntimeParams(provider);
    const ollamaBody = {
        model: modelName,
        prompt: '',
        ...(runtimeParams.keepAlive !== undefined
            ? { keep_alive: runtimeParams.keepAlive }
            : {}),
        ...(runtimeParams.numCtx !== undefined
            ? { options: { num_ctx: runtimeParams.numCtx } }
            : {}),
    };
    const attempts: Array<'ollama' | 'lmstudio' | 'openai'> =
        type === 'ollama'
            ? ['ollama', 'lmstudio', 'openai']
            : type === 'lm-studio'
              ? ['lmstudio', 'ollama', 'openai']
              : type === 'anthropic'
                ? ['ollama', 'lmstudio']
                : ['openai', 'ollama', 'lmstudio'];

    for (const attempt of attempts) {
        try {
            if (attempt === 'ollama') {
                const response = await fetch(`${base}/api/generate`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(ollamaBody),
                    signal: AbortSignal.timeout(120_000),
                });
                if (response.ok) {
                    console.log(`Model ${modelName} loaded via Ollama API.`);
                    return { loaded: true };
                }
                console.warn(
                    `Ollama load failed for "${modelName}": ${response.status} ${response.statusText}`
                );
            } else if (attempt === 'lmstudio') {
                const response = await fetch(`${base}/api/v1/models/load`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        model: modelName,
                        ...(runtimeParams.contextLength !== undefined
                            ? { context_length: runtimeParams.contextLength }
                            : {}),
                    }),
                    signal: AbortSignal.timeout(120_000),
                });
                if (response.ok) {
                    const data = (await response.json().catch(() => ({}))) as {
                        instance_id?: string;
                    };
                    console.log(`Model ${modelName} loaded via LM Studio API.`);
                    return { loaded: true, instanceId: data.instance_id };
                }
                console.warn(
                    `LM Studio load failed for "${modelName}": ${response.status} ${response.statusText}`
                );
            } else {
                // OpenAI-compatible servers JIT-load the model on the first completion.
                const response = await fetch(`${apiUrl}/chat/completions`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        model: modelName,
                        messages: [{ role: 'user', content: ' ' }],
                        max_tokens: 1,
                        stream: false,
                        ...(type === 'ollama'
                            ? {
                                  ...(runtimeParams.keepAlive !== undefined
                                      ? {
                                            keep_alive: runtimeParams.keepAlive,
                                        }
                                      : {}),
                                  ...(runtimeParams.numCtx !== undefined
                                      ? {
                                            options: {
                                                num_ctx: runtimeParams.numCtx,
                                            },
                                        }
                                      : {}),
                              }
                            : {}),
                    }),
                    signal: AbortSignal.timeout(120_000),
                });
                if (response.ok) {
                    console.log(
                        `Model ${modelName} loaded via OpenAI-compatible API.`
                    );
                    return { loaded: true };
                }
                console.warn(
                    `OpenAI-compatible load failed for "${modelName}": ${response.status} ${response.statusText}`
                );
            }
        } catch (error) {
            console.warn(
                `[model load] ${attempt} failed for ${modelName}:`,
                error
            );
        }
    }
    return { loaded: false };
}

/** Kept for compatibility with existing callers. */
export async function getCurrentlyLoadedModelInProvider(
    provider: Provider,
    modelName: string
): Promise<boolean> {
    return (await loadModelInProvider(provider, modelName)).loaded;
}

function readContextLength(value: unknown): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        return undefined;
    }
    return Math.floor(value);
}

export async function getLoadedModelsInProvider(
    provider: Provider
): Promise<ProviderLoadedModels> {
    const base = getProviderBaseUrl(provider);
    console.log('tmp: ', base);
    if (!base)
        return {
            names: [],
            instanceIds: {},
            contextLengths: {},
            supported: false,
        };
    const headers = getProviderHeaders(provider);

    // Ollama running models
    try {
        const response = await fetch(`${base}/api/ps`, {
            headers,
            signal: AbortSignal.timeout(4000),
        });
        if (response.ok) {
            const data = (await response.json()) as {
                models?: Array<{
                    name?: string;
                    model?: string;
                    context_length?: number;
                }>;
            };
            const names: string[] = [];
            const contextLengths: Record<string, number> = {};
            for (const m of data.models ?? []) {
                const name = m.name ?? m.model;
                if (!name) continue;
                names.push(name);
                const contextLength = readContextLength(m.context_length);
                if (contextLength) contextLengths[name] = contextLength;
            }
            return {
                names,
                instanceIds: {},
                contextLengths,
                supported: true,
            };
        }
    } catch {
        /* try LM Studio native API */
    }

    // LM Studio loaded model instances
    try {
        const response = await fetch(`${base}/api/v1/models`, {
            headers,
            signal: AbortSignal.timeout(4000),
        });
        if (response.ok) {
            const data = (await response.json()) as {
                models?: Array<{
                    key?: string;
                    id?: string;
                    max_context_length?: number;
                    context_length?: number;
                    loaded_instances?: Array<{
                        id?: string;
                        max_context_length?: number;
                        context_length?: number;
                    }>;
                }>;
            };
            const names: string[] = [];
            const instanceIds: Record<string, string> = {};
            const contextLengths: Record<string, number> = {};
            for (const model of data.models ?? []) {
                const instance = model.loaded_instances?.[0];
                if (!instance) continue;
                const key = model.key ?? model.id;
                if (!key) continue;
                const instanceId = instance.id ?? key;
                const contextLength =
                    readContextLength(instance.max_context_length) ??
                    readContextLength(instance.context_length) ??
                    readContextLength(model.max_context_length) ??
                    readContextLength(model.context_length);
                names.push(key);
                instanceIds[key] = instanceId;
                if (contextLength) {
                    contextLengths[key] = contextLength;
                    contextLengths[instanceId] = contextLength;
                }
            }
            return {
                names,
                instanceIds,
                contextLengths,
                supported: true,
            };
        }
    } catch {
        /* provider does not expose loaded-model listing */
    }
    return {
        names: [],
        instanceIds: {},
        contextLengths: {},
        supported: false,
    };
}

export async function unloadModelInProvider(
    provider: Provider,
    modelName: string,
    instanceId?: string
): Promise<boolean> {
    const base = getProviderBaseUrl(provider);
    if (!base || !modelName) return false;
    const headers = getProviderHeaders(provider);

    const attempts: Array<'ollama' | 'lmstudio'> =
        provider.url?.endpoint?.type === 'lm-studio'
            ? ['lmstudio', 'ollama']
            : ['ollama', 'lmstudio'];

    for (const attempt of attempts) {
        try {
            if (attempt === 'ollama') {
                const response = await fetch(`${base}/api/generate`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        model: modelName,
                        prompt: '',
                        keep_alive: 0,
                    }),
                    signal: AbortSignal.timeout(15000),
                });
                if (response.ok) return true;
            } else {
                const response = await fetch(`${base}/api/v1/models/unload`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        instance_id: instanceId || modelName,
                    }),
                    signal: AbortSignal.timeout(15000),
                });
                if (response.ok) return true;
            }
        } catch (error) {
            console.warn(`[model unload] ${attempt} failed:`, error);
        }
    }
    return false;
}

/*

    const baseURL = provider.url.base
    const getPSEndPoint = provider.url.endpoint.type === 'lm-studio' ? '/api/ps' : '/api/generate';

    console.log("baseURL", baseURL)
    try {
        const response = await fetch(baseURL + getPSEndPoint)

        if (!response.ok) {
            console.log("model loading")
            throw new Error(
                `HTTP error! Status: ${response.status}`
            );
        }

        return {
            status: 'success',
        }
    }
    catch (error) {
        console.error('Failed to fetch data:', error);
        return {
            status: error
        }
    }
        */

//export const toolSupportCache = new Map<string, boolean>();

export async function checkModelToolSupport(
    endpoint: string,
    modelLabel: string
): Promise<boolean> {
    try {
        const baseUrl = endpoint.trim().replace(/\/+$/, '');
        const ollamaUrl = baseUrl.replace(/\/v1$/, '');
        const openAIUrl = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`;

        console.log(baseUrl, ollamaUrl, openAIUrl);

        // 1. Native Ollama metadata check (no inference, no token cost)
        const resOllama = await fetch(`${ollamaUrl}/api/show`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: modelLabel }),
        });

        if (resOllama.ok) {
            const data = (await resOllama.json()) as {
                capabilities?: string[];
            };
            const capabilities = Array.isArray(data.capabilities)
                ? data.capabilities.map((c) => c.toLowerCase())
                : [];
            return capabilities.includes('tools');
        }

        // If /api/show exists and rejected the model/request for non-routing reasons, don't probe
        if (resOllama.status !== 404 && resOllama.status !== 501) {
            const errorTextOllama = await resOllama.text().catch(() => '');
            console.warn(
                'Ollama /api/show failed:',
                modelLabel,
                resOllama.status,
                errorTextOllama
            );
            return false;
        }

        // 2. Fallback probe for non-Ollama / OpenAI-compatible gateways
        const resOpenAI = await fetch(`${openAIUrl}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modelLabel,
                messages: [
                    { role: 'user', content: 'Call probe_tool_support.' },
                ],
                max_tokens: 64,
                tool_choice: 'required',
                tools: [
                    {
                        type: 'function',
                        function: {
                            name: 'probe_tool_support',
                            description: 'Probe tool capability',
                            parameters: { type: 'object', properties: {} },
                        },
                    },
                ],
            }),
            signal: AbortSignal.timeout(8000),
        });

        if (!resOpenAI.ok) {
            const errorTextOpenAI = await resOpenAI.text().catch(() => '');
            console.warn(
                'OpenAI tool probe failed:',
                modelLabel,
                resOpenAI.status,
                errorTextOpenAI
            );
            return false;
        }

        const data = (await resOpenAI.json()) as {
            choices?: Array<{ message?: { tool_calls?: unknown[] } }>;
        };
        const toolCalls = data.choices?.[0]?.message?.tool_calls;
        return Array.isArray(toolCalls) && toolCalls.length > 0;
    } catch (e) {
        console.warn('Failed to probe tool support for model:', modelLabel, e);
        return false;
    }
}

let cachedLLMTools: LLMTool[] | null = null;

export async function getCachedTools(): Promise<LLMTool[]> {
    if (!cachedLLMTools) {
        try {
            const rpc = getRPC();
            const res = await rpc.request['ai:get-tools']();
            cachedLLMTools = res || [];
            console.log('ctools', res);
        } catch (error) {
            console.warn('Failed to load AI tools from RPC:', error);
            return [];
        }
    }
    return cachedLLMTools ?? [];
}
