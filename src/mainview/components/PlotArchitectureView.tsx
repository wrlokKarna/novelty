import { useState } from 'react';
import { IconPlus, IconRefresh } from '@tabler/icons-react';
import { useProject } from '@/mainview/contexts/ProjectContext';
import type {
    PlotThreadType,
    StoryBeatType,
} from '@/shared/types/project/manuscript';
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

const THREAD_OPTIONS: { key: PlotThreadType; label: string }[] = [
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

const BEAT_OPTIONS: { key: StoryBeatType; label: string }[] = BEAT_TYPES.map(
    (bt) => ({
        key: bt as StoryBeatType,
        label: formatBeatLabel(bt),
    })
);

export default function PlotArchitectureView({ view, ...dataProps }: Props) {
    const ctx = usePlotArchitecture(dataProps);
    const {
        addPlotThread,
        refreshPlotThreads,
        addStoryBeat,
        refreshStorybeats,
    } = useProject();

    const [isHovered, setIsHovered] = useState(false);

    const options =
        view === 'threads'
            ? THREAD_OPTIONS
            : view === 'beats'
              ? BEAT_OPTIONS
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
    };

    const handleOptionClick = (key: string) => {
        if (view === 'threads') {
            addPlotThread({ threadType: key as PlotThreadType });
            refreshPlotThreads();
        } else if (view === 'beats') {
            addStoryBeat({ beatType: key as StoryBeatType });
            refreshStorybeats();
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
                        className={styles.addBtnCont}
                        onMouseEnter={() => options && setIsHovered(true)}
                        onMouseLeave={() => options && setIsHovered(false)}
                    >
                        {options && isHovered && (
                            <div
                                className={styles.threadSelector}
                                role="group"
                                aria-label={`${VIEW_TITLES[view]} options`}
                            >
                                {options.map(({ key, label }) => (
                                    <button
                                        key={key}
                                        type="button"
                                        className={styles.optionPill}
                                        onClick={() => handleOptionClick(key)}
                                    >
                                        <span>{label}</span>
                                    </button>
                                ))}
                            </div>
                        )}

                        <button
                            type="button"
                            className={styles.addTriggerBtn}
                            onClick={handleAddClick}
                            title={
                                options
                                    ? 'Hover to choose a type to add'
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
