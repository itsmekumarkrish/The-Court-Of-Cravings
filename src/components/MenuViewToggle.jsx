import React from 'react';
import { LayoutGrid, List } from 'lucide-react';

/**
 * Compact [ List | Grid ] segmented switch placed beside the menu search bar.
 */
export default function MenuViewToggle({ viewMode, onChange, idPrefix = 'menu' }) {
  return (
    <div className="view-mode-toggle" role="group" aria-label="Menu view mode">
      <button
        type="button"
        onClick={() => onChange('list')}
        className={`view-mode-btn ${viewMode === 'list' ? 'active' : ''}`}
        title="List View"
        aria-pressed={viewMode === 'list'}
        id={`${idPrefix}-view-list-btn`}
      >
        <List size={14} />
        <span className="view-mode-label">List</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('grid')}
        className={`view-mode-btn ${viewMode === 'grid' ? 'active' : ''}`}
        title="Grid View"
        aria-pressed={viewMode === 'grid'}
        id={`${idPrefix}-view-grid-btn`}
      >
        <LayoutGrid size={14} />
        <span className="view-mode-label">Grid</span>
      </button>
    </div>
  );
}
