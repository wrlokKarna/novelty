import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconPlus, IconTrash } from '@tabler/icons-react';
import type { Asset } from '../../../shared/types';
import { assetsDb } from '../../services/db';
import SubDialog from '../SubDialog';
import styles from './AssetPicker.module.css';

interface AssetPickerProps {
    open: boolean;
    onClose: () => void;
    onSelect: (assetId: string | null) => void;
    projectId: string;
    selectedAssetId?: string | null;
}

export default function AssetPicker({
    open,
    onClose,
    onSelect,
    projectId,
    selectedAssetId,
}: AssetPickerProps) {
    const [assets, setAssets] = useState<Asset[]>([]);
    const [loading, setLoading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (open) {
            loadAssets();
        }
    }, [open]);

    async function loadAssets() {
        setLoading(true);
        try {
            const result = await assetsDb.list(projectId);
            setAssets(Array.isArray(result) ? result : []);
        } catch (e) {
            console.error('Failed to load assets:', e);
            setAssets([]);
        } finally {
            setLoading(false);
        }
    }

    async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const newAsset = await assetsDb.create({
                    id: crypto.randomUUID(),
                    projectId,
                    name: file.name,
                    type: file.type,
                    path: reader.result as string,
                    metadata: null,
                });
                setAssets((prev) => [newAsset, ...prev]);
                onSelect(newAsset.id);
            } catch (e) {
                console.error('Failed to upload asset:', e);
            }
        };
        reader.readAsDataURL(file);

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    }

    function handleAssetClick(asset: Asset) {
        onSelect(asset.id);
    }

    function handleSelectNone() {
        onSelect(null);
    }

    async function handleDeleteAsset(e: React.MouseEvent, assetId: string) {
        e.stopPropagation();
        try {
            const db = assetsDb as {
                remove?: (id: string) => Promise<unknown>;
                delete?: (id: string) => Promise<unknown>;
            };
            if (typeof db.remove === 'function') {
                await db.remove(assetId);
            } else if (typeof db.delete === 'function') {
                await db.delete(assetId);
            }

            setAssets((prev) => prev.filter((item) => item.id !== assetId));

            if (assetId === selectedAssetId) {
                onSelect(null);
            }
        } catch (err) {
            console.error('Failed to delete asset:', err);
        }
    }

    return (
        <SubDialog open={open} onClose={onClose} title="Select Cover Image">
            <div className={styles.content}>
                <p className={styles.aspectHint}>
                    Recommended: 2:3 aspect ratio for book covers
                </p>
                <div className={styles.uploadSection}>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className={styles.fileInput}
                    />
                    <button onClick={() => fileInputRef.current?.click()}>
                        <IconPlus size={16} stroke={2} />
                        Add New Cover
                    </button>
                </div>

                {loading ? (
                    <div className={styles.loading}>Loading...</div>
                ) : assets.length === 0 ? (
                    <div className={styles.empty}>
                        No covers yet. Upload an image above.
                    </div>
                ) : (
                    <div className={styles.assetGrid}>
                        {/* First Card: None */}
                        <button
                            type="button"
                            className={`${styles.assetItem} ${styles.noneItem} ${!selectedAssetId ? styles.assetItemActive : ''}`}
                            onClick={handleSelectNone}
                        >
                            <IconPlus size={22} stroke={2} />
                            <span>None</span>
                        </button>

                        {/* Uploaded Cover Images */}
                        {assets.map((asset) => {
                            const isActive = asset.id === selectedAssetId;
                            return (
                                <div
                                    key={asset.id}
                                    role="button"
                                    tabIndex={0}
                                    className={`${styles.assetItem} ${isActive ? styles.assetItemActive : ''}`}
                                    onClick={() => handleAssetClick(asset)}
                                    onKeyDown={(e) => {
                                        if (
                                            e.key === 'Enter' ||
                                            e.key === ' '
                                        ) {
                                            e.preventDefault();
                                            handleAssetClick(asset);
                                        }
                                    }}
                                >
                                    {asset.type.startsWith('image/') &&
                                    asset.path ? (
                                        <>
                                            <img
                                                src={asset.path}
                                                alt={asset.name}
                                            />
                                            <div className={styles.topActions}>
                                                {isActive && (
                                                    <span
                                                        className={
                                                            styles.activeBadge
                                                        }
                                                    >
                                                        <IconCheck
                                                            size={14}
                                                            stroke={3}
                                                        />
                                                        Active
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    title="Delete Cover"
                                                    className={styles.deleteBtn}
                                                    onClick={(e) =>
                                                        handleDeleteAsset(
                                                            e,
                                                            asset.id
                                                        )
                                                    }
                                                >
                                                    <IconTrash size={13} />
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <span className={styles.assetName}>
                                            {asset.name}
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </SubDialog>
    );
}
