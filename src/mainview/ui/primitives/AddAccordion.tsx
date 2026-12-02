import { useState, type ReactNode } from 'react';
import { IconSquareRoundedPlus } from '@tabler/icons-react';
import styles from './AddAccordion.module.css';

type Props = {
    header: ReactNode;
    body: ReactNode;
    defaultOpen?: boolean;
    showAddBtn?: boolean;
    addLabel?: ReactNode;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
};

export default function AddAccordion({
    header,
    body,
    defaultOpen = false,
    showAddBtn = true,
    addLabel = 'add',
    open: controlledOpen,
    onOpenChange,
}: Props) {
    const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
    const open = controlledOpen ?? uncontrolledOpen;
    const setOpen = (next: boolean) => {
        if (controlledOpen === undefined) setUncontrolledOpen(next);
        onOpenChange?.(next);
    };

    return (
        <div className={styles.addAccordion}>
            <div className={styles.addAccordionHeader}>
                {showAddBtn && (
                    <button
                        className={`${styles.addBtn} ${open ? styles.active : ''}`}
                        onClick={() => setOpen(!open)}
                    >
                        <IconSquareRoundedPlus size={18} />
                        {addLabel}
                    </button>
                )}
                <div className={styles.inlineAddAccordionBtns}>{header}</div>
            </div>
            {open && <div className={styles.addAccordionBody}>{body}</div>}
        </div>
    );
}
