import React from 'react';
import {
  Search,
  Calendar,
  Filter,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { StageOfFormation } from '../types/ledger';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedStage: string;
  onStageChange: (stage: string) => void;
  selectedDiocese: string;
  onDioceseChange: (diocese: string) => void;
  availableDioceses: string[];
  selectedWeek: string;
  onWeekChange: (week: string) => void;
  weekLabel: string;
  dateRange: string;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onResetFilters: () => void;
  totalFilteredCount: number;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  onSearchChange,
  selectedStage,
  onStageChange,
  selectedDiocese,
  onDioceseChange,
  availableDioceses,
  selectedWeek,
  onWeekChange,
  weekLabel,
  dateRange,
  onPrevWeek,
  onNextWeek,
  onResetFilters,
  totalFilteredCount,
}) => {
  const stages: { label: string; value: string }[] = [
    { label: 'All Formation Stages', value: 'ALL' },
    { label: 'Discipleship (Philosophy)', value: 'Discipleship (Philosophy)' },
    { label: 'Configuration (Theology)', value: 'Configuration (Theology)' },
    { label: 'Propedeutic', value: 'Propedeutic' },
    { label: 'Pastoral / Regency', value: 'Pastoral / Regency' },
  ];

  const hasActiveFilters = searchQuery !== '' || selectedStage !== 'ALL' || selectedDiocese !== 'ALL';

  return (
    <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-sm mb-6 space-y-3 no-print">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Week Period Selector */}
        <div className="flex items-center space-x-2 bg-slate-50 p-1.5 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={onPrevWeek}
            aria-label="Previous Week"
            className="p-1.5 rounded-md hover:bg-white text-slate-600 hover:text-slate-900 shadow-xs transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center space-x-2 px-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-amber-600" />
            <span className="font-semibold text-slate-800">{weekLabel}</span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-500 font-medium">{dateRange}</span>
          </div>

          <button
            type="button"
            onClick={onNextWeek}
            aria-label="Next Week"
            className="p-1.5 rounded-md hover:bg-white text-slate-600 hover:text-slate-900 shadow-xs transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Filter Info */}
        <div className="flex items-center text-xs text-slate-500 space-x-2">
          <span>Showing <strong className="text-slate-800">{totalFilteredCount}</strong> seminarians</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center space-x-1 text-amber-700 hover:text-amber-800 font-medium bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1 border-t border-slate-100">
        {/* Search Bar */}
        <div className="sm:col-span-6 relative">
          <label htmlFor="search-seminarians" className="sr-only">Search seminarians by name or ID</label>
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            id="search-seminarians"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name (e.g. Adolfo, Lennard), ID, room..."
            className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition text-slate-900 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Formation Stage Filter */}
        <div className="sm:col-span-3">
          <label htmlFor="stage-filter" className="sr-only">Filter by Stage</label>
          <select
            id="stage-filter"
            value={selectedStage}
            onChange={(e) => onStageChange(e.target.value)}
            className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition text-slate-800"
          >
            {stages.map((stg) => (
              <option key={stg.value} value={stg.value}>
                {stg.label}
              </option>
            ))}
          </select>
        </div>

        {/* Diocese Filter */}
        <div className="sm:col-span-3">
          <label htmlFor="diocese-filter" className="sr-only">Filter by Diocese</label>
          <select
            id="diocese-filter"
            value={selectedDiocese}
            onChange={(e) => onDioceseChange(e.target.value)}
            className="w-full py-2 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition text-slate-800"
          >
            <option value="ALL">All Dioceses</option>
            {availableDioceses.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
