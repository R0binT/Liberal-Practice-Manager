import ClearIcon from '@mui/icons-material/Clear';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { LIGHT_INPUT_SURFACE } from '@/theme/mui-theme';

interface SearchableSelectOption {
  value: string | number;
  label: string;
}

const optionValuesEqual = (a: string | number, b: string | number | null | undefined): boolean => {
  if (b === null || b === undefined) {
    return false;
  }
  if (a === b) {
    return true;
  }
  return String(a) === String(b);
};

interface SearchableSelectProps {
  id: string;
  label: string;
  placeholder?: string;
  value: string | number | null;
  options: SearchableSelectOption[];
  onSelect: (value: string | number | null) => void;
  onSearch?: (query: string) => void;
  inputValue?: string;
  onInputValueChange?: (query: string) => void;
  required?: boolean;
  error?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  compact?: boolean;
  /**
   * When true, disables MUI's built-in option filtering (matches input against labels only).
   * Use when the parent already narrows `options` via `onSearch` / server or multi-field match
   * (e.g. patient name + phone + email); otherwise Autocomplete can hide every option.
   */
  skipBuiltInOptionFilter?: boolean;
  /** When true, the options panel opens on focus (see MUI Autocomplete `openOnFocus`). */
  openOnFocus?: boolean;
  onOpen?: () => void;
  onClose?: () => void;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  label,
  placeholder,
  value,
  options,
  onSelect,
  onSearch,
  inputValue,
  onInputValueChange,
  required = false,
  error,
  searchPlaceholder,
  emptyMessage,
  compact = false,
  skipBuiltInOptionFilter = false,
  openOnFocus = false,
  onOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  const resolvedPlaceholder = searchPlaceholder ?? placeholder ?? t('common.searchAndSelect');
  const resolvedEmptyMessage = emptyMessage ?? t('common.noResults');
  const clearInputAriaLabel = t('common.clear');

  const selectedOption =
    value === null || value === undefined
      ? null
      : (options.find(opt => optionValuesEqual(opt.value, value)) ?? null);
  const canClear = Boolean((inputValue ?? '').trim() || selectedOption);
  const handleClear = (): void => {
    onSelect(null);
    if (onInputValueChange) {
      onInputValueChange('');
    }
    if (onSearch) {
      onSearch('');
    }
  };

  return (
    <Box sx={compact ? undefined : { mb: 2 }}>
      <Autocomplete
        id={id}
        options={options}
        getOptionLabel={o => o.label}
        value={selectedOption ?? undefined}
        inputValue={inputValue}
        onChange={(_, opt) => onSelect(opt?.value ?? null)}
        isOptionEqualToValue={(a, b) => optionValuesEqual(a.value, b.value)}
        openOnFocus={openOnFocus}
        onOpen={onOpen}
        onClose={onClose}
        onInputChange={(_, query, reason) => {
          if (onInputValueChange) {
            onInputValueChange(query);
          }
          if (onSearch && (reason === 'input' || reason === 'clear')) {
            onSearch(query);
          }
        }}
        filterOptions={skipBuiltInOptionFilter ? opts => opts : undefined}
        disableClearable
        clearOnBlur={false}
        noOptionsText={resolvedEmptyMessage}
        slotProps={{
          paper: {
            sx: {
              mt: 0.5,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 'var(--shadow-md)',
            },
          },
          listbox: {
            sx: {
              p: 0.5,
              '& .MuiAutocomplete-option': {
                borderRadius: 0.75,
                minHeight: 34,
              },
            },
          },
        }}
        sx={{
          '& .MuiInputBase-root': {
            bgcolor: theme =>
              theme.palette.mode === 'light' ? LIGHT_INPUT_SURFACE : theme.palette.background.paper,
          },
          '& .searchable-select-clear': {
            opacity: 0,
            pointerEvents: 'none',
            transition: 'opacity 140ms ease',
          },
          '&:hover .searchable-select-clear, &:focus-within .searchable-select-clear': {
            opacity: canClear ? 1 : 0,
            pointerEvents: canClear ? 'auto' : 'none',
          },
        }}
        renderInput={params => (
          <TextField
            {...params}
            label={label}
            size="small"
            margin="none"
            required={required}
            error={Boolean(error)}
            helperText={error}
            placeholder={resolvedPlaceholder}
            sx={{
              '& .MuiOutlinedInput-root': {
                minHeight: { xs: 34, md: 40 },
                borderRadius: 'var(--radius-md)',
              },
              '& .MuiInputBase-input': {
                py: { xs: 0.75, md: 1 },
                fontSize: { xs: '0.8125rem', md: '0.875rem' },
              },
              '& .MuiAutocomplete-endAdornment': {
                top: '50%',
                transform: 'translateY(-50%)',
              },
            }}
            inputProps={{
              ...params.inputProps,
              'aria-describedby': error ? `${id}-error` : undefined,
            }}
            InputProps={{
              ...params.InputProps,
              endAdornment: (
                <>
                  <IconButton
                    type="button"
                    size="small"
                    className="searchable-select-clear"
                    aria-label={clearInputAriaLabel}
                    onClick={handleClear}
                    edge="end"
                    sx={{ mr: 0.25 }}
                  >
                    <ClearIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                  {params.InputProps.endAdornment}
                </>
              ),
            }}
          />
        )}
      />
    </Box>
  );
};
