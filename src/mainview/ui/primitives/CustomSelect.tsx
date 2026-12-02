import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import styles from './CustomSelect.module.css';

export interface CustomSelectOption {
    value: string;
    label: string;
}

export interface CustomSelectProps {
    value: string;
    options: CustomSelectOption[];
    onChange: (value: string) => void;
    triggerClassName?: string;
    align?: 'left' | 'right';
    title?: string;
    placeholder?: string;
}

export default function CustomSelect({
    value,
    options,
    onChange,
    triggerClassName = '',
    align = 'left',
    title,
    placeholder = 'Select...',
}: CustomSelectProps) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        function handleClickOutside(e: MouseEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () =>
            document.removeEventListener('mousedown', handleClickOutside);
    }, [open]);

    const selectedOption = options.find((opt) => opt.value === value);

    return (
        <div
            ref={containerRef}
            className={styles.wrapper}
            title={title}
        >
            <button
                type="button"
                className={`${styles.trigger} ${triggerClassName} ${open ? styles.open : ''}`}
                onClick={() => setOpen((prev) => !prev)}
            >
                <span className={styles.label}>
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
                <IconChevronDown size={12} className={styles.chevron} />
            </button>

            {open && (
                <div
                    className={`${styles.menu} ${
                        align === 'right' ? styles.menuRight : ''
                    }`}
                >
                    {options.length === 0 ? (
                        <div className={styles.empty}>No options</div>
                    ) : (
                        options.map((opt) => {
                            const isSelected = opt.value === value;
                            return (
                                <button
                                    key={`${opt.value}-${opt.label}`}
                                    type="button"
                                    className={`${styles.option} ${
                                        isSelected ? styles.optionSelected : ''
                                    }`}
                                    onClick={() => {
                                        onChange(opt.value);
                                        setOpen(false);
                                    }}
                                >
                                    <span className={styles.check}>
                                        {isSelected && <IconCheck size={12} />}
                                    </span>
                                    <span>{opt.label}</span>
                                </button>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}
