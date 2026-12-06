import React from 'react';
import { LayoutGrid, List, Grid2x2, Grid3x3 } from 'lucide-react';

const BASE_MODES = [
  { value: 'list', idSuffix: 'list', label: 'List', title: 'List View', Icon: List },
  { value: 'grid', idSuffix: 'grid', label: 'Grid', title: 'Grid View', Icon: LayoutGrid }
];

const POS_MODES = [
  { value: 'list', idSuffix: 'list', label: 'List', title: 'List View', Icon: List },
  { value: 'grid', idSuffix: 'grid', label: '3 Grid', title: '3 Cards Grid View', Icon: LayoutGrid },
  { value: 'grid-6', idSuffix: 'grid6', label: '6 Grid', title: '6 Cards Grid View', Icon: Grid2x2 },
  { value: 'grid-8', idSuffix: 'grid8', label: '8 Grid', title: '8 Cards Compact Grid View', Icon: Grid3x3 }
];

/**
 * Compact [ List | Grid ] or POS [ List | 3 Grid | 6 Grid | 8 Grid ] segmented switch beside search bar.
 */
export default function MenuViewToggle({
  viewMode,
  onChange,
  idPrefix = 'menu',
  showGrid8 = false,
  hideGrid8 = false
}) {
  const base = showGrid8 ? POS_MODES : BASE_MODES;
  const modes = hideGrid8 ? base.filter((m) => m.value !== 'grid-8') : base;

  return (
    <div className="view-mode-toggle" role="group" aria-label="Menu view mode">
      {modes.map(({ value, idSuffix, label, title, Icon }) => {
        const isActive = viewMode === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => onChange(value)}
            className={`view-mode-btn ${isActive ? 'active' : ''}`}
            title={title}
            aria-pressed={isActive}
            id={`${idPrefix}-view-${idSuffix}-btn`}
          >
            <Icon size={14} />
            <span className="view-mode-label">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
