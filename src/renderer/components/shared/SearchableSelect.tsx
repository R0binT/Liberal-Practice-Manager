import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import React from 'react';
import { useTranslation } from 'react-i18next';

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
  const resolvedPlaceholder = searchPlaceholder ?? placeholder ?? t('common.searchAndSelect');
  const resolvedEmptyMessage = emptyMessage ?? t('common.noResults');

  const selectedOption = options.find(opt => opt.value === value) ?? null;

  return (
    <Box sx={{ mb: 2 }}>
      <Autocomplete
        id={id}
        options={options}
        getOptionLabel={o => o.label}
        value={selectedOption}
        onChange={(_, opt) => onSelect(opt?.value ?? null)}
        isOptionEqualToValue={(a, b) => a.value === b.value}
        onInputChange={(_, query, reason) => {
          if (onSearch && reason === 'input') {
            onSearch(query);
          }
        }}
        noOptionsText={resolvedEmptyMessage}
        renderInput={params => (
          <TextField
            {...params}
            label={label}
            required={required}
            error={Boolean(error)}
            helperText={error}
            placeholder={resolvedPlaceholder}
            inputProps={{
              ...params.inputProps,
              'aria-describedby': error ? `${id}-error` : undefined,
            }}
          />
        )}
      />
    </Box>
  );
};
