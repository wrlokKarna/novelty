import { IconCheck, IconCircleDot, IconRefresh } from '@tabler/icons-react';
import type { Series } from '@/shared/types/series';
import { useProject } from '../contexts/ProjectContext';

export type SaveState =
    'saving' | 'just-saved' | 'idle-modified' | 'idle-unmodified';

interface StatusBarProps {
    saveState: SaveState;
    lastSavedTime: Date | null;
    cursorLine: number;
    cursorCol: number;
    wordCount: number;
    charCount: number;
    fileType: string;
    projectSeries: Series | null;
}

const divider = (
    <span style={{ color: '#595D68', margin: '0 8px', userSelect: 'none' }}>
        |
    </span>
);

function formatTime(date: Date): string {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function StatusBar({
    saveState,
    lastSavedTime,
    cursorLine,
    cursorCol,
    wordCount,
    charCount,
    fileType,
    projectSeries,
}: StatusBarProps) {
    const renderSaveIcon = () => {
        if (saveState === 'saving') {
            return (
                <IconRefresh
                    size={14}
                    stroke={2}
                    style={{
                        animation: 'status-spin 1s linear infinite',
                        flexShrink: 0,
                    }}
                />
            );
        }
        if (saveState === 'just-saved') {
            return (
                <IconCheck
                    size={14}
                    stroke={2}
                    style={{ color: '#4ade80', flexShrink: 0 }}
                />
            );
        }
        const dotColor = saveState === 'idle-modified' ? '#4ade80' : '#595D68';
        return (
            <IconCircleDot
                size={18}
                stroke={2}
                style={{ color: dotColor, flexShrink: 0 }}
            />
        );
    };

    const formatLabel = () => {
        if (saveState === 'saving') return 'Saving...';
        if (saveState === 'just-saved' && lastSavedTime)
            return `Last saved ${formatTime(lastSavedTime)}`;
        if (lastSavedTime) return `Last saved ${formatTime(lastSavedTime)}`;
        return 'Not saved yet';
    };

    const showMetrics = fileType && fileType !== 'Compendium Entry';
    const fileTypeLabel = fileType || '';
    const { project } = useProject();

    let projectLabel = '';
    if (project?.workType) {
        const formattedType =
            project?.workType === 'original'
                ? 'Novel'
                : project?.workType === 'fanfiction'
                  ? 'Fan Fiction'
                  : project?.workType === 'adaptation'
                    ? 'Adaptation'
                    : project?.workType === 'derivative'
                      ? 'Derivative'
                      : project?.workType === 'parody'
                        ? 'Parody'
                        : project?.workType === 'translation'
                          ? 'Translation'
                          : project?.workType === 'transformative'
                            ? 'Transformative'
                            : project?.workType;
        const rating = project?.contentRating
            ? ` (${project?.contentRating})`
            : '';
        const genre = project?.primaryGenre || '';
        const theme = project?.primaryTheme
            ? ` & ${project?.primaryTheme}`
            : '';
        const seriesName = projectSeries?.name
            ? `·  ${projectSeries?.name.charAt(0).toUpperCase()}${projectSeries?.name.slice(1)}`
            : '';
        projectLabel = `${formattedType}${rating}${
            genre || theme ? ` · ${genre}${theme}` : ''
        }${seriesName ? ` ${seriesName}` : ''}`;
    }

    const showLeftSide = showMetrics || fileType === 'Compendium Entry';

    return (
        <footer
            style={{
                height: 30,
                display: 'flex',
                alignItems: 'center',
                padding: '0 20px',
                fontSize: 12,
                whiteSpace: 'nowrap',
                color: '#fff',
                backgroundColor: '#222324',
                borderTop: '1px solid var(--border)',
            }}
        >
            {showLeftSide && (
                <span
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        marginBottom: '4px',
                    }}
                >
                    {renderSaveIcon()}
                    <span style={{ marginLeft: 6 }}>{formatLabel()}</span>
                    {divider}
                    {showMetrics ? (
                        <>
                            <span>
                                Ln {cursorLine}, Col {cursorCol}
                            </span>
                            {divider}
                            <span>{wordCount.toLocaleString()} words</span>
                            {divider}
                            <span>{charCount.toLocaleString()} chars</span>
                            {divider}
                            <span>{fileTypeLabel}</span>
                        </>
                    ) : (
                        <span>{fileTypeLabel}</span>
                    )}
                </span>
            )}
            <span
                style={{
                    marginLeft: 'auto',
                    marginBottom: '8px',
                    display: 'flex',
                    alignItems: 'center',
                }}
            >
                {projectLabel && (
                    <>
                        <span>{projectLabel}</span>
                        {divider}
                    </>
                )}
                <span
                    style={{
                        textTransform: 'uppercase',
                        color: 'var(--text-accent)',
                    }}
                >
                    novelty
                </span>
            </span>
        </footer>
    );
}
