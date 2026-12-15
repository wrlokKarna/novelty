import { useEffect, useState } from 'react';
import type { Project } from '../../shared/types';
import { projectsDb } from '../services/db';

interface SystemPromptToggleProps {
    project: Project | null;
    onPromptChange: (prompt: string) => void;
}

export default function SystemPromptToggle({
    project,
    onPromptChange,
}: SystemPromptToggleProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [prompt, setPrompt] = useState(project?.systemPrompt || '');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setPrompt(project?.systemPrompt || '');
    }, [project?.id, project?.systemPrompt]);

    if (!project) return null;

    const handleSave = async () => {
        setSaving(true);
        try {
            await projectsDb.saveSystemPrompt(project.id, prompt);
            onPromptChange(prompt);
        } catch (e) {
            console.error('Failed to save system prompt:', e);
        } finally {
            setSaving(false);
        }
    };

    const handleReset = () => {
        setPrompt('');
    };

    return (
        <div className="system-prompt-toggle">
            <button
                title="System Prompt"
                className={`system-prompt-btn ${isOpen ? 'active' : ''} ${project.systemPrompt ? 'has-prompt' : ''}`}
                onClick={() => setIsOpen(!isOpen)}
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    className="icon icon-tabler icons-tabler-outline icon-tabler-prompt"
                >
                    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                    <path d="M5 7l5 5l-5 5" />
                    <path d="M13 17l6 0" />
                </svg>
                {project.systemPrompt ? ' *' : ''}
            </button>

            {isOpen && (
                <div className="system-prompt-editor">
                    <textarea
                        className="system-prompt-textarea"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Custom system prompt... (leave empty to use auto-generated default)"
                        rows={4}
                    />
                    <div className="system-prompt-actions">
                        <span className="system-prompt-hint">
                            Auto-generated default will be prepended with
                            project info
                        </span>
                        <div className="system-prompt-btns">
                            <button onClick={handleReset} disabled={saving}>
                                Reset
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="primary"
                            >
                                {saving ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
