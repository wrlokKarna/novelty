import { useState } from 'react';
import { IconPlus, IconRefresh } from '@tabler/icons-react';
import { useProject } from '@/mainview/contexts/ProjectContext';
import type {
    PlotThreadType,
    StoryBeatType,
} from '@/shared/types/project/manuscript';
import { PlotThread } from '@/shared/types/project/manuscript';
import { ActsTab } from './plotArchitecture/ActsTab';
import { BEAT_TYPES } from './plotArchitecture/constants';
import { PlotThreadsTab } from './plotArchitecture/PlotThreadsTab';
import { StoryBeatsTab } from './plotArchitecture/StoryBeatsTab';
import type { PlotTab, Props } from './plotArchitecture/types';
import {
    PlotArchitectureContext,
    usePlotArchitecture,
} from './plotArchitecture/usePlotArchitecture';
import styles from './PlotArchitectureView.module.css';

const VIEW_TITLES: Record<PlotTab, string> = {
    acts: 'Acts',
    threads: 'Threads',
    beats: 'Beats',
};

const THREAD_OPTIONS: { key: string; label: string }[] = [
    { key: 'main', label: 'Main' },
    { key: 'subplot', label: 'Subplot' },
    { key: 'character-arc', label: 'Character Arc' },
    { key: 'mystery', label: 'Mystery' },
    { key: 'romance', label: 'Romance' },
    { key: 'thematic', label: 'Thematic' },
];

function formatBeatLabel(beatType: string): string {
    return beatType
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

const BEAT_OPTIONS: { key: string; label: string }[] = BEAT_TYPES.map((bt) => ({
    key: bt,
    label: formatBeatLabel(bt),
}));

export default function PlotArchitectureView({ view, ...dataProps }: Props) {
    const ctx = usePlotArchitecture(dataProps);
    const {
        addPlotThread,
        refreshPlotThreads,
        addStoryBeat,
        refreshStorybeats,
    } = useProject();

    const [isHovered, setIsHovered] = useState(false);
    const [pinnedByTab, setPinnedByTab] = useState<{
        threads: boolean;
        beats: boolean;
    }>({
        threads: false,
        beats: false,
    });
    const [selectedThreadType, setSelectedThreadType] = useState<string | null>(
        null
    );
    const [selectedBeatType, setSelectedBeatType] = useState<string | null>(
        null
    );

    const options =
        view === 'threads'
            ? THREAD_OPTIONS
            : view === 'beats'
              ? BEAT_OPTIONS
              : null;

    const isPinned =
        view === 'threads'
            ? pinnedByTab.threads
            : view === 'beats'
              ? pinnedByTab.beats
              : false;

    const isExpanded = Boolean(options) && (isHovered || isPinned);

    const selectedKey =
        view === 'threads'
            ? selectedThreadType
            : view === 'beats'
              ? selectedBeatType
              : null;

    const handleAddClick = () => {
        if (view === 'acts') {
            ctx.handleAddAct();
            return;
        }
        if (view === 'threads') {
            ctx.handleAddPlotThread();
            return;
        }
        if (view === 'beats') {
            ctx.handleAddStoryBeat();
            return;
        }
        setPinnedByTab((prev) => ({
            ...prev,
            [view]: !prev[view],
        }));
        console.log('addbuttonclick');
    };

    const handleOptionClick = (key: string) => {
        if (view === 'threads') {
            setSelectedThreadType(key);
            addPlotThread({ threadType: key as PlotThreadType });
            refreshPlotThreads();
            setPinnedByTab((prev) => ({ ...prev, threads: true }));
            //(ctx.handleAddPlotThread as (threadType?: string) => void)(key);
        } else if (view === 'beats') {
            setSelectedBeatType(key);
            addStoryBeat({ beatType: key as StoryBeatType });
            refreshStorybeats();
            setPinnedByTab((prev) => ({ ...prev, beats: true }));
            //(ctx.handleAddStoryBeat as (beatType?: string) => void)(key);
        }
    };

    return (
        <PlotArchitectureContext.Provider value={ctx}>
            <div
                className={styles['plot-architecture-view']}
                data-plot-architecture-view
            >
                <div className={styles['plot-arch-header']}>
                    <h3>{VIEW_TITLES[view]}</h3>

                    <div
                        className={`${styles.addBtnCont} ${isExpanded ? styles.expanded : ''} ${isPinned ? styles.active : ''}`}
                        onMouseEnter={() => options && setIsHovered(true)}
                        onMouseLeave={() => options && setIsHovered(false)}
                    >
                        {options && isExpanded && (
                            <div
                                className={styles.threadSelector}
                                role="group"
                                aria-label={`${VIEW_TITLES[view]} options`}
                            >
                                {options.map(({ key, label }) => {
                                    const isSelected = selectedKey === key;
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            className={`${styles.optionPill} ${isSelected ? styles.optionPillSelected : ''}`}
                                            onClick={() =>
                                                handleOptionClick(key)
                                            }
                                        >
                                            <span
                                                className={styles.optionRadio}
                                            />
                                            <span>{label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <button
                            type="button"
                            className={`${styles.addTriggerBtn} ${isPinned ? styles.addTriggerBtnPinned : ''}`}
                            onClick={handleAddClick}
                            title={
                                options
                                    ? isPinned
                                        ? 'Unpin options'
                                        : 'Hover to view options, click to pin'
                                    : 'Add Act'
                            }
                        >
                            <IconPlus size={13} stroke={2.2} />
                            <span>Add</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        className={styles['icon-btn']}
                        onClick={ctx.loadData}
                        title="Refresh"
                    >
                        <IconRefresh size={16} />
                    </button>
                </div>

                {view === 'acts' && <ActsTab />}
                {view === 'threads' && <PlotThreadsTab />}
                {view === 'beats' && <StoryBeatsTab />}
            </div>
        </PlotArchitectureContext.Provider>
    );
}
