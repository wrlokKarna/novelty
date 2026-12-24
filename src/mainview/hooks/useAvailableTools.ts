import { useEffect, useState } from 'react';
import { getCachedTools } from '../services/ai';

export interface AvailableTool {
    name: string;
    description?: string;
}

export function useAvailableTools(): AvailableTool[] {
    const [tools, setTools] = useState<AvailableTool[]>([]);

    useEffect(() => {
        let active = true;
        getCachedTools()
            .then((res) => {
                if (!active) return;
                setTools(
                    res.map((tool) => ({
                        name: tool.function.name,
                        description: tool.function.description,
                    }))
                );
            })
            .catch(() => {
                /* tools unavailable */
            });
        return () => {
            active = false;
        };
    }, []);

    return tools;
}
