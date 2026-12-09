import type { Chapter } from '../../shared/types/project';
import type { RichTextEditorHandle } from '../components/RichTextEditor';
import { chaptersDb } from './db';
import { filesService } from './files';

export interface ExtractionSource {
    text: string;
    label: string;
}

export interface ExtractOptions {
    editorRef?: React.RefObject<RichTextEditorHandle | null>;
    activeTabId?: string | null;
    activeTabType?: string | null;
    chapters: Chapter[];
    chapterContents?: Record<string, string>;
    mentionChapterId?: string | null;
}

export async function getTextSource(
    options: ExtractOptions
): Promise<ExtractionSource> {
    const {
        editorRef,
        activeTabId,
        activeTabType,
        chapters,
        chapterContents,
        mentionChapterId,
    } = options;

    // 1. Explicit @-mention chapter
    if (mentionChapterId) {
        const ch = chapters.find((c) => c.id === mentionChapterId);
        if (ch) {
            const text = await loadChapterText(ch, chapterContents);
            if (text) return { text, label: `Chapter: ${ch.title}` };
        }
    }

    // 2. Editor selection
    if (editorRef?.current) {
        const selected = editorRef.current.getSelectedText();
        if (selected && selected.length > 0) {
            return { text: selected, label: 'Selection' };
        }
    }

    // 3. Active tab chapter
    if (activeTabId && activeTabType === 'chapter') {
        const ch = chapters.find((c) => c.id === activeTabId);
        if (ch) {
            const text = await loadChapterText(ch, chapterContents);
            if (text) return { text, label: `Chapter: ${ch.title}` };
        }
    }

    // 4. All chapters
    const allTexts: string[] = [];
    for (const ch of chapters) {
        const text = await loadChapterText(ch, chapterContents);
        if (text) allTexts.push(`--- ${ch.title} ---\n${text}`);
    }
    if (allTexts.length > 0) {
        return {
            text: allTexts.join('\n\n'),
            label: `All Chapters (${chapters.length})`,
        };
    }

    return { text: '', label: 'No content' };
}

async function loadChapterText(
    ch: Chapter,
    chapterContents?: Record<string, string>
): Promise<string | null> {
    if (ch.content) return ch.content;
    if (chapterContents && chapterContents[ch.id])
        return chapterContents[ch.id];
    if (ch.filePath) {
        try {
            return await filesService.readContent(ch.filePath);
        } catch {
            /* ignore */
        }
    }
    try {
        const full = await chaptersDb.get(ch.id);
        if (full?.content) return full.content;
    } catch {
        /* ignore */
    }
    return null;
}
