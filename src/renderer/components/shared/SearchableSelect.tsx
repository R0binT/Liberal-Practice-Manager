import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { FORM_ERROR_TEXT, FORM_GROUP } from '@/lib/layout-classes';

interface SearchableSelectOption {
  value: string | number;
  label: string;
}

interface SearchableSelectProps {
  id: string;
  label: string;
  placeholder?: string;
  value: string | number | null;
  options: SearchableSelectOption[];
  onSelect: (value: string | number | null) => void;
  onSearch?: (query: string) => void;
  required?: boolean;
  error?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  label,
  placeholder,
  value,
  options,
  onSelect,
  onSearch,
  required = false,
  error,
  searchPlaceholder,
  emptyMessage,
}) => {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t('common.searchAndSelect');
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('common.search');
  const resolvedEmptyMessage = emptyMessage ?? t('common.noResults');
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Filter options based on search query
  const filteredOptions = React.useMemo(() => {
    if (!searchQuery.trim()) {
      return options;
    }
    const query = searchQuery.toLowerCase().trim();
    return options.filter(option => option.label.toLowerCase().includes(query));
  }, [options, searchQuery]);

  // Get selected option label
  const selectedOption = options.find(opt => opt.value === value);
  const displayValue = selectedOption ? selectedOption.label : '';

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Handle search input change
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    setHighlightedIndex(-1);
    if (onSearch) {
      onSearch(query);
    }
    if (!isOpen) {
      setIsOpen(true);
    }
  };

  // Handle option selection
  const handleSelect = (optionValue: string | number | null) => {
    onSelect(optionValue);
    setIsOpen(false);
    setSearchQuery('');
    setHighlightedIndex(-1);
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsOpen(true);
      setHighlightedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex].value);
      } else if (filteredOptions.length === 1) {
        handleSelect(filteredOptions[0].value);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearchQuery('');
      setHighlightedIndex(-1);
    }
  };

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const item = listRef.current.children[highlightedIndex] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex]);

  return (
    <div className={FORM_GROUP} ref={containerRef}>
      <label htmlFor={id}>
        {label} {required && '*'}
      </label>
      <div className="searchable-select-container">
        <div
          className={`searchable-select ${isOpen ? 'open' : ''} ${error ? 'error' : ''}`}
          onClick={() => {
            if (!isOpen) {
              setIsOpen(true);
              inputRef.current?.focus();
            }
          }}
        >
          {isOpen ? (
            <input
              ref={inputRef}
              type="text"
              className="searchable-select-input"
              placeholder={resolvedSearchPlaceholder}
              value={searchQuery}
              onChange={handleSearchChange}
              onKeyDown={handleKeyDown}
              autoFocus
            />
          ) : (
            <div className="searchable-select-display">
              {displayValue || (
                <span className="searchable-select-placeholder">{resolvedPlaceholder}</span>
              )}
            </div>
          )}
          <span className="searchable-select-arrow">▼</span>
        </div>
        {isOpen && (
          <ul className="searchable-select-dropdown" ref={listRef}>
            {filteredOptions.length === 0 ? (
              <li className="searchable-select-option empty">{resolvedEmptyMessage}</li>
            ) : (
              filteredOptions.map((option, index) => (
                <li
                  key={option.value}
                  className={`searchable-select-option ${
                    option.value === value ? 'selected' : ''
                  } ${index === highlightedIndex ? 'highlighted' : ''}`}
                  onClick={() => handleSelect(option.value)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                >
                  {option.label}
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      {error && (
        <span id={`${id}-error`} className={FORM_ERROR_TEXT}>
          {error}
        </span>
      )}
    </div>
  );
};
