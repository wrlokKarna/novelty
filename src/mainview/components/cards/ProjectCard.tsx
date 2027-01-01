import { useEffect, useState } from 'react';
import { IconPencilFilled, IconX } from '@tabler/icons-react';
import type { Project } from '../../../shared/types';
import { assetsDb } from '../../services/db';
import styles from './ProjectCard.module.css';

export type CardActionHandlers = {
    onSelect?: (projectId: string) => void;
    onRename?: (projectId: string) => void;
    onChangeCover?: (projectId: string) => void;
};

export default function ProjectCard({
    project,
    onSelect,
    onRename,
    onChangeCover,
}: {
    project: Project;
} & CardActionHandlers) {
    const [coverImageSrc, setCoverImageSrc] = useState<string | null>(null);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);

    useEffect(() => {
        if (project.coverImageId) {
            assetsDb.get(project.coverImageId).then((asset) => {
                if (asset?.path) {
                    setCoverImageSrc(asset.path);
                } else {
                    setCoverImageSrc(null);
                }
            });
        } else {
            setCoverImageSrc(null);
        }
    }, [project.coverImageId]);

    function handleSelect() {
        onSelect?.(project.id);
    }

    function handleCoverClick(e: React.MouseEvent) {
        e.stopPropagation();
        if (coverImageSrc) {
            setIsPreviewOpen(true);
        } else {
            onChangeCover?.(project.id);
        }
    }

    function handleChangeCoverClick(e: React.MouseEvent) {
        e.stopPropagation();
        onChangeCover?.(project.id);
    }

    return (
        <>
            <div
                className={styles.projectCard}
                onClick={handleSelect}
                role="button"
                tabIndex={0}
            >
                {/* Card Cover */}
                <div
                    className={`${styles.cardCoverWrapper} ${coverImageSrc ? styles.hasCover : ''}`}
                    onClick={handleCoverClick}
                >
                    <div className={styles.cardCover}>
                        {coverImageSrc ? (
                            <img
                                src={coverImageSrc}
                                alt={project.name}
                                className={styles.coverImg}
                            />
                        ) : (
                            <div className={styles.coverBookIcon}>
                                <svg
                                    width="28"
                                    height="28"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                                    <path d="M12 6v10" />
                                </svg>
                            </div>
                        )}
                    </div>

                    {/* Show full overlay ONLY when no cover image is set */}
                    {!coverImageSrc && (
                        <div className={styles.cardCoverOverlay}>Add Cover</div>
                    )}

                    {/* Show top-right Change Cover text ONLY (no icon) when a cover image is set */}
                    {coverImageSrc && (
                        <button
                            type="button"
                            className={styles.changeCoverCornerBtn}
                            onClick={handleChangeCoverClick}
                        >
                            Change Cover
                        </button>
                    )}
                </div>

                {/* Bottom Meta & Typography */}
                <div className={styles.cardDetails}>
                    <div className={styles.projectLabelRow}>
                        <h3 className={styles.cardTitle} title={project.name}>
                            {project.name}
                        </h3>
                        {onRename && (
                            <button
                                type="button"
                                title="Rename"
                                className={styles.iconBtn}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onRename(project.id);
                                }}
                            >
                                <IconPencilFilled color="#ffffff" />
                            </button>
                        )}
                    </div>
                    <div className={styles.metaRow}>
                        <span className={styles.badgePill}>
                            {project.projectScope
                                ? project.projectScope.replace('_', ' ')
                                : 'STANDARD'}
                        </span>
                        <span className={styles.badgeMeta}>
                            {project.contentRating || 'general'}
                        </span>
                    </div>
                    <div className={styles.wordsCount}>0 words</div>
                </div>
            </div>

            {/* Full-Screen Cover Image Preview Modal */}
            {isPreviewOpen && coverImageSrc && (
                <div
                    className={styles.previewBackdrop}
                    onClick={(e) => {
                        e.stopPropagation();
                        setIsPreviewOpen(false);
                    }}
                >
                    <button
                        type="button"
                        className={styles.previewCloseBtn}
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsPreviewOpen(false);
                        }}
                        title="Close Preview"
                    >
                        <IconX size={20} />
                    </button>
                    <img
                        src={coverImageSrc}
                        alt={project.name}
                        className={styles.previewFullImage}
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </>
    );
}
