import { useEffect, useRef, useState } from 'react';
import styles from './SessionContextRing.module.css';

interface SessionContextRingProps {
    sessionTokens: number;
    modelContextTokens: number;
}

function formatCompactTokens(value: number): string {
    const safe = Math.max(0, Math.round(value));
    if (safe < 1000) return String(safe);

    const roundedK = Math.round(safe / 1000);
    if (roundedK < 1000) return `${roundedK}k`;
    return `${Math.round(safe / 1_000_000)}m`;
}

function getRingColor(percent: number): string {
    if (percent > 95) return '#f43f5e';
    if (percent > 80) return '#f97316';
    if (percent > 50) return '#eab308';
    return '#10b981';
}

const RADIUS = 7.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function SessionContextRing({
    sessionTokens,
    modelContextTokens,
}: SessionContextRingProps) {
    const [isPinned, setIsPinned] = useState(false);
    const [isButtonHovered, setIsButtonHovered] = useState(false);
    const [isContextHovered, setIsContextHovered] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const expanded = isPinned || isButtonHovered;
    const showTooltip = expanded && isContextHovered;
    const percent =
        modelContextTokens > 0
            ? Math.round((sessionTokens / modelContextTokens) * 100)
            : 0;
    const fillPercent = Math.min(Math.max(percent, 0), 100);
    const color = getRingColor(percent);
    const sessionLabel = formatCompactTokens(sessionTokens);
    const modelLabel = formatCompactTokens(modelContextTokens);

    useEffect(() => {
        if (!isPinned) return;
        const handleDismiss = (event: Event) => {
            if (
                event.type === 'keydown' &&
                (event as KeyboardEvent).key !== 'Escape'
            ) {
                return;
            }
            if (
                event.type === 'pointerdown' &&
                containerRef.current?.contains(event.target as Node)
            ) {
                return;
            }
            setIsPinned(false);
        };
        document.addEventListener('pointerdown', handleDismiss);
        document.addEventListener('keydown', handleDismiss);
        return () => {
            document.removeEventListener('pointerdown', handleDismiss);
            document.removeEventListener('keydown', handleDismiss);
        };
    }, [isPinned]);

    return (
        <div
            ref={containerRef}
            className={styles.container}
            onMouseEnter={() => setIsButtonHovered(true)}
            onMouseLeave={() => setIsButtonHovered(false)}
        >
            <button
                type="button"
                className={`${styles.button}${isPinned ? ` ${styles.buttonPinned}` : ''}`}
                aria-label={`Context usage: ${percent}% (${sessionTokens.toLocaleString()} / ${modelContextTokens.toLocaleString()} tokens)`}
                aria-expanded={expanded}
                onClick={() => setIsPinned((prev) => !prev)}
            >
                <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                >
                    <circle
                        className={styles.track}
                        cx="10"
                        cy="10"
                        r={RADIUS}
                        fill="none"
                        strokeWidth="2.5"
                    />
                    <circle
                        className={styles.fill}
                        cx="10"
                        cy="10"
                        r={RADIUS}
                        fill="none"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        stroke={color}
                        strokeDasharray={CIRCUMFERENCE}
                        strokeDashoffset={
                            CIRCUMFERENCE * (1 - fillPercent / 100)
                        }
                        transform="rotate(-90 10 10)"
                    />
                </svg>
                <span
                    className={`${styles.label}${expanded ? ` ${styles.labelExpanded}` : ''}`}
                >
                    {expanded ? (
                        <>
                            <span className={styles.percent}>
                                {percent}% ·{' '}
                            </span>
                            <span
                                className={styles.contextNumbers}
                                onMouseEnter={() => setIsContextHovered(true)}
                                onMouseLeave={() => setIsContextHovered(false)}
                            >
                                {sessionLabel} / {modelLabel}
                            </span>
                        </>
                    ) : (
                        sessionLabel
                    )}
                </span>
            </button>
            {showTooltip && (
                <div className="chat-context-ring-tooltip" role="tooltip">
                    {sessionTokens.toLocaleString()} /{' '}
                    {modelContextTokens.toLocaleString()}
                </div>
            )}
        </div>
    );
}
