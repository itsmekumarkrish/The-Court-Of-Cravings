import React from 'react';
import { LayoutGrid, List, Grid3x3 } from 'lucide-react';

/**
 * Compact [ List | Grid ] or POS [ List | 3 Grid | 8 Grid ] segmented switch beside search bar.
 */
export default function MenuViewToggle({ viewMode, onChange, idPrefix = 'menu', showGrid8 = false }) {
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
        title={showGrid8 ? '3 Cards Grid View' : 'Grid View'}
        aria-pressed={viewMode === 'grid'}
        id={`${idPrefix}-view-grid-btn`}
      >
        <LayoutGrid size={14} />
        <span className="view-mode-label">{showGrid8 ? '3 Grid' : 'Grid'}</span>
      </button>
      {showGrid8 && (
        <button
          type="button"
          onClick={() => onChange('grid-8')}
          className={`view-mode-btn ${viewMode === 'grid-8' ? 'active' : ''}`}
          title="8 Cards Compact Grid View"
          aria-pressed={viewMode === 'grid-8'}
          id={`${idPrefix}-view-grid8-btn`}
        >
          <Grid3x3 size={14} />
          <span className="view-mode-label">8 Grid</span>
        </button>
      )}
    </div>
  );
}
