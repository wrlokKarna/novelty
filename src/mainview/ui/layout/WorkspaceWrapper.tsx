import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    IconChevronDown,
    IconChevronRight,
    IconLayoutGrid,
    IconLayoutList,
    IconPlus,
    IconRefresh,
} from '@tabler/icons-react';
import styles from './WorkspaceWrapper.module.css';

export type ViewDisplayMode = 'card' | 'list';
export type SortField =
    | 'default'
    | 'name'
    | 'type'
    | 'dateCreated'
    | 'dateModified'
    | 'order'
    | 'startDate'
    | 'endDate';
export type GroupField =
    'none' | 'name' | 'type' | 'dateCreated' | 'dateModified';
export type SortDirection = 'asc' | 'desc';

export type ViewControlsState = {
    viewMode: ViewDisplayMode;
    sortBy: SortField;
    groupBy: GroupField;
    sortOrder: SortDirection;
};

export const DEFAULT_VIEW_CONTROLS: ViewControlsState = {
    viewMode: 'card',
    sortBy: 'default',
    groupBy: 'none',
    sortOrder: 'asc',
};

export type AddOption = {
    key: string;
    label: string;
};

export type SortOption = {
    key: Exclude<SortField, 'default'>;
    label: string;
};

const BASE_SORT_AND_GROUP_FIELDS: {
    key: Exclude<GroupField, 'none'>;
    label: string;
}[] = [
    { key: 'name', label: 'Name' },
    { key: 'type', label: 'Type' },
    { key: 'dateCreated', label: 'Date created' },
    { key: 'dateModified', label: 'Date modified' },
];

type FixedAnchor = {
    top: number;
    right?: number;
    left?: number;
};

type Props = {
    tabType: string;
    tabName: string;
    tabNameEditable?: boolean;
    headerCenter?: React.ReactNode;
    headerRight?: React.ReactNode;
    children?: React.ReactNode;

    // Optional built-in Add / View / Refresh toolbar controls
    showAdd?: boolean;
    addTitle?: string;
    addOptions?: AddOption[] | null;
    extraSortFields?: SortOption[];
    onAddDefault?: () => void;
    onAddOption?: (key: string) => void;
    viewControls?: ViewControlsState;
    onUpdateViewControls?: (patch: Partial<ViewControlsState>) => void;
    onRefresh?: () => void;
    busy?: boolean;
};

function WorkspaceWrapper({
    tabType,
    tabName,
    tabNameEditable,
    headerCenter,
    headerRight,
    children,
    showAdd,
    addTitle,
    addOptions,
    extraSortFields,
    onAddDefault,
    onAddOption,
    viewControls,
    onUpdateViewControls,
    onRefresh,
    busy = false,
}: Props) {
    const [addMenuOpen, setAddMenuOpen] = useState(false);
    const [viewMenuOpen, setViewMenuOpen] = useState(false);
    const [activeSubmenu, setActiveSubmenu] = useState<
        'view' | 'sort' | 'group' | null
    >(null);
    const [hoveredItem, setHoveredItem] = useState<string | null>(null);

    const [addMenuPos, setAddMenuPos] = useState<FixedAnchor | null>(null);
    const [viewMenuPos, setViewMenuPos] = useState<FixedAnchor | null>(null);
    const [submenuPos, setSubmenuPos] = useState<FixedAnchor | null>(null);

    const addWrapRef = useRef<HTMLDivElement | null>(null);
    const viewWrapRef = useRef<HTMLDivElement | null>(null);
    const addTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const viewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const submenuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const hasAddDropdown = Boolean(addOptions && addOptions.length > 0);
    const sortFields: SortOption[] = [
        ...BASE_SORT_AND_GROUP_FIELDS,
        ...(extraSortFields ?? []),
    ];

    useEffect(() => {
        return () => {
            if (addTimerRef.current) clearTimeout(addTimerRef.current);
            if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
            if (submenuTimerRef.current) clearTimeout(submenuTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (!addMenuOpen && !viewMenuOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setAddMenuOpen(false);
                setViewMenuOpen(false);
                setActiveSubmenu(null);
            }
        };
        const onResize = () => {
            setAddMenuOpen(false);
            setViewMenuOpen(false);
            setActiveSubmenu(null);
        };
        window.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onResize);
        };
    }, [addMenuOpen, viewMenuOpen]);

    const handleAddEnter = () => {
        if (!hasAddDropdown) return;
        if (addTimerRef.current) clearTimeout(addTimerRef.current);
        setViewMenuOpen(false);
        setActiveSubmenu(null);
        const rect = addWrapRef.current?.getBoundingClientRect();
        if (rect) {
            setAddMenuPos({
                top: rect.bottom,
                right: Math.max(8, window.innerWidth - rect.right),
            });
        }
        setAddMenuOpen(true);
    };

    const handleAddLeave = () => {
        addTimerRef.current = setTimeout(() => {
            setAddMenuOpen(false);
        }, 150);
    };

    const handleViewEnter = () => {
        if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
        setAddMenuOpen(false);
        const rect = viewWrapRef.current?.getBoundingClientRect();
        if (rect) {
            setViewMenuPos({
                top: rect.bottom,
                right: Math.max(8, window.innerWidth - rect.right),
            });
        }
        setViewMenuOpen(true);
    };

    const handleViewLeave = () => {
        viewTimerRef.current = setTimeout(() => {
            setViewMenuOpen(false);
            setActiveSubmenu(null);
        }, 150);
    };

    const handleSubmenuEnter = (
        key: 'view' | 'sort' | 'group',
        triggerEl?: HTMLElement | null
    ) => {
        if (submenuTimerRef.current) clearTimeout(submenuTimerRef.current);
        if (viewTimerRef.current) clearTimeout(viewTimerRef.current);
        if (triggerEl) {
            const rect = triggerEl.getBoundingClientRect();
            const estimatedHeight =
                key === 'view'
                    ? 76
                    : key === 'sort'
                      ? sortFields.length * 32 + 12
                      : 186;
            const top = Math.max(
                8,
                Math.min(
                    rect.top - 4,
                    window.innerHeight - estimatedHeight - 12
                )
            );
            const openOnLeft = rect.left >= 176;
            setSubmenuPos(
                openOnLeft
                    ? { top, right: Math.max(8, window.innerWidth - rect.left) }
                    : {
                          top,
                          left: Math.min(window.innerWidth - 168, rect.right),
                      }
            );
        }
        setActiveSubmenu(key);
    };

    const handleSubmenuLeave = () => {
        submenuTimerRef.current = setTimeout(() => {
            setActiveSubmenu(null);
        }, 140);
    };

    const getMenuItemStyle = (
        id: string,
        selected = false
    ): React.CSSProperties => {
        const isHovered = hoveredItem === id;
        return {
            width: '100%',
            minWidth: 0,
            height: '30px',
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: selected
                ? '#2563eb'
                : isHovered
                  ? 'rgba(37, 99, 235, 0.24)'
                  : 'transparent',
            border: 'none',
            borderRadius: '5px',
            boxShadow: 'none',
            color: selected ? '#ffffff' : isHovered ? '#93c5fd' : '#d4d4d8',
            fontSize: '12.5px',
            fontWeight: selected ? 500 : 400,
            lineHeight: 1,
            textAlign: 'left',
            cursor: 'pointer',
            transition: 'background-color 0.12s ease, color 0.12s ease',
        };
    };

    const triggerBtnStyle = (active = false): React.CSSProperties => ({
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '5px',
        width: 'auto',
        minWidth: 0,
        height: '26px',
        padding: '0 10px',
        background: active ? 'rgba(37, 99, 235, 0.22)' : '#1e2025',
        border: active ? '1px solid #3b82f6' : '1px solid #32353f',
        borderRadius: '999px',
        color: active ? '#93c5fd' : '#e5e7eb',
        fontSize: '12px',
        fontWeight: active ? 600 : 500,
        lineHeight: 1,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        cursor: 'pointer',
        boxShadow: 'none',
        transition:
            'border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease',
    });

    const panelStyle: React.CSSProperties = {
        minWidth: '164px',
        padding: '4px',
        background: '#1c1d21',
        border: '1px solid #30323a',
        borderRadius: '8px',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
    };

    const hasBuiltInControls = Boolean(
        showAdd || (viewControls && onUpdateViewControls) || onRefresh
    );

    const addMenuPortal =
        hasAddDropdown && addOptions && addMenuOpen && addMenuPos
            ? createPortal(
                  <div
                      style={{
                          position: 'fixed',
                          top: `${addMenuPos.top}px`,
                          right: `${addMenuPos.right ?? 8}px`,
                          paddingTop: '6px',
                          zIndex: 9999,
                      }}
                      onMouseEnter={() => {
                          if (addTimerRef.current)
                              clearTimeout(addTimerRef.current);
                      }}
                      onMouseLeave={handleAddLeave}
                  >
                      <div
                          role="menu"
                          aria-label={`${tabName} add options`}
                          style={{
                              ...panelStyle,
                              minWidth: '172px',
                              //maxHeight: `${Math.min(280, window.innerHeight - addMenuPos.top - 16)}px`,
                              overflowY: 'auto',
                          }}
                      >
                          {addOptions.map((o) => {
                              const id = `add-${o.key}`;
                              return (
                                  <button
                                      key={o.key}
                                      type="button"
                                      role="menuitem"
                                      style={getMenuItemStyle(id, false)}
                                      onMouseEnter={() => setHoveredItem(id)}
                                      onMouseLeave={() => setHoveredItem(null)}
                                      onClick={() => {
                                          onAddOption?.(o.key);
                                          setAddMenuOpen(false);
                                      }}
                                  >
                                      <span style={{ whiteSpace: 'nowrap' }}>
                                          {o.label}
                                      </span>
                                  </button>
                              );
                          })}
                      </div>
                  </div>,
                  document.body
              )
            : null;

    const viewMenuPortal =
        viewControls && onUpdateViewControls && viewMenuOpen && viewMenuPos
            ? createPortal(
                  <>
                      <div
                          style={{
                              position: 'fixed',
                              top: `${viewMenuPos.top}px`,
                              right: `${viewMenuPos.right ?? 8}px`,
                              paddingTop: '6px',
                              zIndex: 9999,
                          }}
                          onMouseEnter={() => {
                              if (viewTimerRef.current)
                                  clearTimeout(viewTimerRef.current);
                          }}
                          onMouseLeave={handleViewLeave}
                      >
                          <div
                              role="menu"
                              aria-label="View options"
                              style={panelStyle}
                          >
                              {/* 1. View (List, Card) */}
                              <button
                                  type="button"
                                  role="menuitem"
                                  aria-haspopup="menu"
                                  aria-expanded={activeSubmenu === 'view'}
                                  style={getMenuItemStyle('cat-view', false)}
                                  onMouseEnter={(e) => {
                                      setHoveredItem('cat-view');
                                      handleSubmenuEnter(
                                          'view',
                                          e.currentTarget
                                      );
                                  }}
                                  onMouseLeave={() => {
                                      setHoveredItem(null);
                                      handleSubmenuLeave();
                                  }}
                              >
                                  <span>View</span>
                                  <IconChevronRight size={13} />
                              </button>

                              {/* 2. Sort */}
                              <button
                                  type="button"
                                  role="menuitem"
                                  aria-haspopup="menu"
                                  aria-expanded={activeSubmenu === 'sort'}
                                  style={getMenuItemStyle('cat-sort', false)}
                                  onMouseEnter={(e) => {
                                      setHoveredItem('cat-sort');
                                      handleSubmenuEnter(
                                          'sort',
                                          e.currentTarget
                                      );
                                  }}
                                  onMouseLeave={() => {
                                      setHoveredItem(null);
                                      handleSubmenuLeave();
                                  }}
                              >
                                  <span>Sort</span>
                                  <IconChevronRight size={13} />
                              </button>

                              {/* 3. Group */}
                              <button
                                  type="button"
                                  role="menuitem"
                                  aria-haspopup="menu"
                                  aria-expanded={activeSubmenu === 'group'}
                                  style={getMenuItemStyle('cat-group', false)}
                                  onMouseEnter={(e) => {
                                      setHoveredItem('cat-group');
                                      handleSubmenuEnter(
                                          'group',
                                          e.currentTarget
                                      );
                                  }}
                                  onMouseLeave={() => {
                                      setHoveredItem(null);
                                      handleSubmenuLeave();
                                  }}
                              >
                                  <span>Group</span>
                                  <IconChevronRight size={13} />
                              </button>

                              <div
                                  style={{
                                      height: '1px',
                                      margin: '4px 6px',
                                      background: '#2e3038',
                                  }}
                              />

                              {/* 4. Ascending / Descending */}
                              <button
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={
                                      viewControls.sortOrder === 'asc'
                                  }
                                  style={getMenuItemStyle(
                                      'order-asc',
                                      viewControls.sortOrder === 'asc'
                                  )}
                                  onMouseEnter={() => {
                                      setHoveredItem('order-asc');
                                      setActiveSubmenu(null);
                                  }}
                                  onMouseLeave={() => setHoveredItem(null)}
                                  onClick={() => {
                                      onUpdateViewControls({
                                          sortOrder: 'asc',
                                      });
                                      setViewMenuOpen(false);
                                      setActiveSubmenu(null);
                                  }}
                              >
                                  <span>Ascending</span>
                              </button>
                              <button
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={
                                      viewControls.sortOrder === 'desc'
                                  }
                                  style={getMenuItemStyle(
                                      'order-desc',
                                      viewControls.sortOrder === 'desc'
                                  )}
                                  onMouseEnter={() => {
                                      setHoveredItem('order-desc');
                                      setActiveSubmenu(null);
                                  }}
                                  onMouseLeave={() => setHoveredItem(null)}
                                  onClick={() => {
                                      onUpdateViewControls({
                                          sortOrder: 'desc',
                                      });
                                      setViewMenuOpen(false);
                                      setActiveSubmenu(null);
                                  }}
                              >
                                  <span>Descending</span>
                              </button>
                          </div>
                      </div>

                      {/* Portaled Flyout Submenu */}
                      {activeSubmenu && submenuPos && (
                          <div
                              style={{
                                  position: 'fixed',
                                  top: `${submenuPos.top}px`,
                                  ...(submenuPos.right !== undefined
                                      ? {
                                            right: `${submenuPos.right}px`,
                                            paddingRight: '6px',
                                        }
                                      : {
                                            left: `${submenuPos.left ?? 8}px`,
                                            paddingLeft: '6px',
                                        }),
                                  zIndex: 10000,
                              }}
                              onMouseEnter={() =>
                                  handleSubmenuEnter(activeSubmenu)
                              }
                              onMouseLeave={() => {
                                  handleSubmenuLeave();
                                  handleViewLeave();
                              }}
                          >
                              <div
                                  role="menu"
                                  style={{ ...panelStyle, minWidth: '156px' }}
                              >
                                  {activeSubmenu === 'view' && (
                                      <>
                                          <button
                                              type="button"
                                              role="menuitemradio"
                                              aria-checked={
                                                  viewControls.viewMode ===
                                                  'list'
                                              }
                                              style={getMenuItemStyle(
                                                  'view-list',
                                                  viewControls.viewMode ===
                                                      'list'
                                              )}
                                              onMouseEnter={() =>
                                                  setHoveredItem('view-list')
                                              }
                                              onMouseLeave={() =>
                                                  setHoveredItem(null)
                                              }
                                              onClick={() => {
                                                  onUpdateViewControls({
                                                      viewMode: 'list',
                                                  });
                                                  setViewMenuOpen(false);
                                                  setActiveSubmenu(null);
                                              }}
                                          >
                                              <span>List</span>
                                          </button>
                                          <button
                                              type="button"
                                              role="menuitemradio"
                                              aria-checked={
                                                  viewControls.viewMode ===
                                                  'card'
                                              }
                                              style={getMenuItemStyle(
                                                  'view-card',
                                                  viewControls.viewMode ===
                                                      'card'
                                              )}
                                              onMouseEnter={() =>
                                                  setHoveredItem('view-card')
                                              }
                                              onMouseLeave={() =>
                                                  setHoveredItem(null)
                                              }
                                              onClick={() => {
                                                  onUpdateViewControls({
                                                      viewMode: 'card',
                                                  });
                                                  setViewMenuOpen(false);
                                                  setActiveSubmenu(null);
                                              }}
                                          >
                                              <span>Card</span>
                                          </button>
                                      </>
                                  )}

                                  {activeSubmenu === 'sort' &&
                                      sortFields.map((field) => {
                                          const isSelected =
                                              viewControls.sortBy === field.key;
                                          const id = `sort-${field.key}`;
                                          return (
                                              <button
                                                  key={field.key}
                                                  type="button"
                                                  role="menuitemradio"
                                                  aria-checked={isSelected}
                                                  style={getMenuItemStyle(
                                                      id,
                                                      isSelected
                                                  )}
                                                  onMouseEnter={() =>
                                                      setHoveredItem(id)
                                                  }
                                                  onMouseLeave={() =>
                                                      setHoveredItem(null)
                                                  }
                                                  onClick={() => {
                                                      onUpdateViewControls({
                                                          sortBy: field.key,
                                                      });
                                                      setViewMenuOpen(false);
                                                      setActiveSubmenu(null);
                                                  }}
                                              >
                                                  <span>{field.label}</span>
                                              </button>
                                          );
                                      })}

                                  {activeSubmenu === 'group' && (
                                      <>
                                          <button
                                              type="button"
                                              role="menuitemradio"
                                              aria-checked={
                                                  viewControls.groupBy ===
                                                  'none'
                                              }
                                              style={getMenuItemStyle(
                                                  'group-none',
                                                  viewControls.groupBy ===
                                                      'none'
                                              )}
                                              onMouseEnter={() =>
                                                  setHoveredItem('group-none')
                                              }
                                              onMouseLeave={() =>
                                                  setHoveredItem(null)
                                              }
                                              onClick={() => {
                                                  onUpdateViewControls({
                                                      groupBy: 'none',
                                                  });
                                                  setViewMenuOpen(false);
                                                  setActiveSubmenu(null);
                                              }}
                                          >
                                              <span>None</span>
                                          </button>
                                          <div
                                              style={{
                                                  height: '1px',
                                                  margin: '4px 6px',
                                                  background: '#2e3038',
                                              }}
                                          />
                                          {BASE_SORT_AND_GROUP_FIELDS.map(
                                              (field) => {
                                                  const isSelected =
                                                      viewControls.groupBy ===
                                                      field.key;
                                                  const id = `group-${field.key}`;
                                                  return (
                                                      <button
                                                          key={field.key}
                                                          type="button"
                                                          role="menuitemradio"
                                                          aria-checked={
                                                              isSelected
                                                          }
                                                          style={getMenuItemStyle(
                                                              id,
                                                              isSelected
                                                          )}
                                                          onMouseEnter={() =>
                                                              setHoveredItem(id)
                                                          }
                                                          onMouseLeave={() =>
                                                              setHoveredItem(
                                                                  null
                                                              )
                                                          }
                                                          onClick={() => {
                                                              onUpdateViewControls(
                                                                  {
                                                                      groupBy:
                                                                          field.key,
                                                                  }
                                                              );
                                                              setViewMenuOpen(
                                                                  false
                                                              );
                                                              setActiveSubmenu(
                                                                  null
                                                              );
                                                          }}
                                                      >
                                                          <span>
                                                              {field.label}
                                                          </span>
                                                      </button>
                                                  );
                                              }
                                          )}
                                      </>
                                  )}
                              </div>
                          </div>
                      )}
                  </>,
                  document.body
              )
            : null;

    return (
        <div
            className={styles.wsWrapper}
            style={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                minHeight: 0,
                overflow: 'hidden',
            }}
        >
            <div
                className={styles.wsHeader}
                style={{
                    flexShrink: 0,
                    paddingLeft: '16px',
                    paddingRight: '16px',
                    zIndex: 40,
                    backgroundColor: '#141416',
                }}
            >
                <div className={styles.headerLeft}>
                    {tabNameEditable ? (
                        <input />
                    ) : (
                        <span className={styles.panelTitle}>
                            {tabType === 'plot' ? `${tabName}` : `${tabType}`}
                        </span>
                    )}
                </div>
                <div className={styles.headerCenter}>{headerCenter}</div>
                <div className={styles.headerRight}>
                    {hasBuiltInControls ? (
                        <div
                            style={{
                                position: 'relative',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: '6px',
                            }}
                        >
                            {/* + Add Button */}
                            {showAdd && (
                                <div
                                    ref={addWrapRef}
                                    style={{
                                        position: 'relative',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                    }}
                                    onMouseEnter={handleAddEnter}
                                    onMouseLeave={handleAddLeave}
                                >
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={
                                            hasAddDropdown
                                                ? undefined
                                                : () => onAddDefault?.()
                                        }
                                        title={addTitle ?? 'Add'}
                                        style={triggerBtnStyle(addMenuOpen)}
                                    >
                                        <IconPlus size={13} stroke={2.2} />
                                        <span>Add</span>
                                        {hasAddDropdown && (
                                            <IconChevronDown
                                                size={12}
                                                stroke={2}
                                            />
                                        )}
                                    </button>
                                </div>
                            )}

                            {/* Hoverable View Button */}
                            {viewControls && onUpdateViewControls && (
                                <div
                                    ref={viewWrapRef}
                                    style={{
                                        position: 'relative',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                    }}
                                    onMouseEnter={handleViewEnter}
                                    onMouseLeave={handleViewLeave}
                                >
                                    <button
                                        type="button"
                                        aria-expanded={viewMenuOpen}
                                        aria-haspopup="menu"
                                        title="View, Sort & Group options"
                                        style={triggerBtnStyle(viewMenuOpen)}
                                    >
                                        {viewControls.viewMode === 'list' ? (
                                            <IconLayoutList
                                                size={13}
                                                stroke={2}
                                            />
                                        ) : (
                                            <IconLayoutGrid
                                                size={13}
                                                stroke={2}
                                            />
                                        )}
                                        <span>View</span>
                                        <IconChevronDown size={12} stroke={2} />
                                    </button>
                                </div>
                            )}

                            {/* Refresh Button */}
                            {onRefresh && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onRefresh()}
                                    title="Refresh"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '26px',
                                        height: '26px',
                                        padding: 0,
                                        background: 'transparent',
                                        border: '1px solid transparent',
                                        borderRadius: '5px',
                                        cursor: 'pointer',
                                        color: '#8e8e93',
                                    }}
                                >
                                    <IconRefresh size={16} />
                                </button>
                            )}

                            {headerRight}
                        </div>
                    ) : (
                        headerRight
                    )}
                </div>
            </div>
            <div
                className={styles.wsCont}
                style={{
                    flex: 1,
                    minHeight: 0,
                    overflowY: 'auto',
                    paddingLeft: '16px',
                    paddingRight: '16px',
                }}
            >
                {children}
            </div>
            {addMenuPortal}
            {viewMenuPortal}
        </div>
    );
}

export default WorkspaceWrapper;
