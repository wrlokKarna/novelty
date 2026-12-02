import { useMemo } from 'react';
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

const WORK_TYPE_LABELS: Record<string, string> = {
    original: 'Novel',
    fanfiction: 'Fan Fiction',
    adaptation: 'Adaptation',
    derivative: 'Derivative',
    parody: 'Parody',
    translation: 'Translation',
    transformative: 'Transformative',
};

const Divider = () => (
    <span
        aria-hidden="true"
        style={{ color: '#595D68', margin: '0 8px', userSelect: 'none' }}
    >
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
    const { project } = useProject();

    const isCompendium = fileType === 'Compendium Entry';
    const showMetrics = Boolean(fileType) && !isCompendium;
    const showLeftSide = showMetrics || isCompendium;

    const projectLabel = useMemo(() => {
        if (!project?.workType) return '';

        const formattedType =
            WORK_TYPE_LABELS[project.workType] ?? project.workType;
        const rating = project.contentRating
            ? ` (${project.contentRating})`
            : '';

        const genreAndTheme = [project.primaryGenre, project.primaryTheme]
            .filter(Boolean)
            .join(' & ');

        const seriesName = projectSeries?.name
            ? projectSeries.name.charAt(0).toUpperCase() +
              projectSeries.name.slice(1)
            : '';

        return [`${formattedType}${rating}`, genreAndTheme, seriesName]
            .filter(Boolean)
            .join(' · ');
    }, [project, projectSeries?.name]);

    const renderSaveIcon = () => {
        switch (saveState) {
            case 'saving':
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
            case 'just-saved':
                return (
                    <IconCheck
                        size={14}
                        stroke={2}
                        style={{ color: '#4ade80', flexShrink: 0 }}
                    />
                );
            default:
                return (
                    <IconCircleDot
                        size={15}
                        stroke={2}
                        style={{
                            color:
                                saveState === 'idle-modified'
                                    ? '#4ade80'
                                    : '#595D68',
                            flexShrink: 0,
                        }}
                    />
                );
        }
    };

    const getSaveLabel = () => {
        if (saveState === 'saving') return 'Saving...';
        if (lastSavedTime) return `Last saved ${formatTime(lastSavedTime)}`;
        return 'Not saved yet';
    };

    return (
        <footer
            role="status"
            aria-live="polite"
            style={{
                height: 30,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 20px',
                fontSize: 12,
                whiteSpace: 'nowrap',
                color: '#fff',
                backgroundColor: '#222324',
                borderTop: '1px solid var(--border)',
                fontVariantNumeric: 'tabular-nums',
            }}
        >
            {showLeftSide ? (
                <div style={{ display: 'flex', alignItems: 'center' }}>
                    {renderSaveIcon()}
                    <span style={{ marginLeft: 6 }}>{getSaveLabel()}</span>
                    <Divider />

                    {showMetrics && (
                        <>
                            <span>
                                Ln {cursorLine}, Col {cursorCol}
                            </span>
                            <Divider />
                            <span>{wordCount.toLocaleString()} words</span>
                            <Divider />
                            <span>{charCount.toLocaleString()} chars</span>
                            <Divider />
                        </>
                    )}

                    <span>{fileType}</span>
                </div>
            ) : (
                <div />
            )}

            <div style={{ display: 'flex', alignItems: 'center' }}>
                {projectLabel && (
                    <>
                        <span>{projectLabel}</span>
                        <Divider />
                    </>
                )}
                <span
                    style={{
                        textTransform: 'uppercase',
                        color: 'var(--text-accent)',
                        fontWeight: 600,
                        letterSpacing: '0.04em',
                    }}
                >
                    novelty
                </span>
            </div>
        </footer>
    );
}
