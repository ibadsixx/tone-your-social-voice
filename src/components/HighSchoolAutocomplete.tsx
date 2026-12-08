import { useState, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { School, Loader2, X, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHighSchools, type HighSchool } from '@/hooks/useHighSchools';

interface HighSchoolAutocompleteProps {
  label: string;
  placeholder: string;
  value: HighSchool | null; // Selected high school object
  onChange: (highSchool: HighSchool | null) => void;
  className?: string;
}

const MIN_NAME_LENGTH = 2;

export const HighSchoolAutocomplete = ({ 
  label, 
  placeholder, 
  value, 
  onChange,
  className 
}: HighSchoolAutocompleteProps) => {
  const [inputValue, setInputValue] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newHighSchoolName, setNewHighSchoolName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const { highSchools, loading, creating, searchHighSchools, createHighSchool } = useHighSchools();
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const handleCreate = async (rawName: string) => {
    setCreateError(null);
    const name = rawName.trim();

    if (name.length < MIN_NAME_LENGTH) {
      setCreateError(`Enter at least ${MIN_NAME_LENGTH} characters for the high school name.`);
      return;
    }

    const result = await createHighSchool(name);
    if (result.school) {
      onChange(result.school);
      setInputValue('');
      setShowSuggestions(false);
      setNewHighSchoolName('');
      setShowAddForm(false);
    } else if (result.error) {
      setCreateError(result.error);
    }
  };

  const handleSuggestionClick = (highSchool: HighSchool) => {
    onChange(highSchool);
    setInputValue('');
    setCreateError(null);
    setShowSuggestions(false);
  };

  const handleClearSelection = () => {
    onChange(null);
    setInputValue('');
    setCreateError(null);
    inputRef.current?.focus();
  };

  return (
    <div className={cn("relative", className)}>
      <Label htmlFor={label.toLowerCase().replace(/\s+/g, '-')}>
        {label}
      </Label>
      
      {showAddForm && (
        <div className="mb-2 p-3 border rounded-md bg-muted/50">
          <div className="flex gap-2">
            <Input
              placeholder="Enter high school name"
              value={newHighSchoolName}
              onChange={(e) => {
                setNewHighSchoolName(e.target.value);
                setCreateError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleCreate(newHighSchoolName);
                } else if (e.key === 'Escape') {
                  setShowAddForm(false);
                  setNewHighSchoolName('');
                  setCreateError(null);
                }
              }}
            />
            <Button
              size="sm"
              onClick={() => void handleCreate(newHighSchoolName)}
              disabled={creating || newHighSchoolName.trim().length < MIN_NAME_LENGTH}
            >
              {creating ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Add'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => {
              setShowAddForm(false);
              setNewHighSchoolName('');
              setCreateError(null);
            }}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      
      <div className="relative">
        {value ? (
          // Show selected high school
          <div className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm">
            <School className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <span className="font-medium">{value.name}</span>
            </div>
            <button
              type="button"
              className="h-4 w-4 p-0 hover:bg-destructive hover:text-destructive-foreground rounded-sm flex items-center justify-center"
              onClick={handleClearSelection}
              aria-label="Clear selected high school"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          // Show input for searching
          <Input
            ref={inputRef}
            id={label.toLowerCase().replace(/\s+/g, '-')}
            type="text"
            value={inputValue}
            onChange={(e) => {
              const newValue = e.target.value;
              setInputValue(newValue);
              setCreateError(null);
              
              if (newValue.trim().length >= MIN_NAME_LENGTH) {
                void searchHighSchools(newValue);
                setShowSuggestions(true);
              } else {
                setShowSuggestions(false);
              }
            }}
            onFocus={() => {
              if (inputValue.trim().length >= MIN_NAME_LENGTH) {
                setShowSuggestions(true);
              }
            }}
            onBlur={(e) => {
              setTimeout(() => {
                if (!suggestionsRef.current?.contains(e.relatedTarget as Node)) {
                  setShowSuggestions(false);
                }
              }, 200);
            }}
            placeholder={placeholder}
            className="pr-8"
          />
        )}
        
        {loading && !value && (
          <Loader2 className="absolute right-2 top-1/2 transform -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        )}
        {!loading && !value && inputValue && (
          <School className="absolute right-2 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        )}
      </div>

      {createError && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {createError}
        </p>
      )}

      {showSuggestions && (
        <Card 
          ref={suggestionsRef}
          className="absolute top-full left-0 right-0 z-50 mt-1 max-h-60 overflow-auto border bg-popover p-1 shadow-lg"
        >
          {loading ? (
            <div className="p-3 text-center text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1" />
              Searching high schools...
            </div>
          ) : highSchools.length > 0 ? (
            <div className="py-1">
              {highSchools.map((highSchool) => (
                <button
                  key={highSchool.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSuggestionClick(highSchool)}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-accent transition-colors"
                >
                  <School className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  <span className="truncate">{highSchool.name}</span>
                </button>
              ))}
            </div>
          ) : inputValue.trim().length >= MIN_NAME_LENGTH ? (
            <div className="p-3 text-center">
              <p className="text-muted-foreground text-sm mb-2">No high schools found</p>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleCreate(inputValue)}
                disabled={creating}
                className="text-primary hover:underline text-sm font-medium inline-flex items-center gap-1 disabled:opacity-60"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Creating…
                  </>
                ) : (
                  <>Create "{inputValue.trim()}"</>
                )}
              </button>
            </div>
          ) : null}
        </Card>
      )}

      {!showAddForm && (
        <button
          type="button"
          className="mt-2 text-sm text-primary hover:text-primary/80 flex items-center gap-1"
          onClick={() => {
            setCreateError(null);
            setShowAddForm(true);
          }}
        >
          <Plus className="h-3 w-3" />
          Add your high school
        </button>
      )}
    </div>
  );
};
