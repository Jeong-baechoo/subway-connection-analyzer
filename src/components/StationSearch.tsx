import React, { useState, useRef, useEffect } from 'react';
import { Station } from '../types/subway';

interface StationSearchProps {
  stations: Station[];
  placeholder?: string;
  onStationSelect: (station: Station) => void;
  value?: string;
  className?: string;
}

export const StationSearch: React.FC<StationSearchProps> = ({
  stations,
  placeholder = "역을 검색하세요",
  onStationSelect,
  value = '',
  className = ''
}) => {
  const [inputValue, setInputValue] = useState(value);
  const [suggestions, setSuggestions] = useState<Station[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestionRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const filterStations = (query: string): Station[] => {
    if (!query.trim()) return [];

    const queryLower = query.toLowerCase();
    
    return stations
      .filter(station => station.name.toLowerCase().includes(queryLower))
      .sort((a, b) => {
        // 정확한 매치를 먼저
        if (a.name.toLowerCase() === queryLower) return -1;
        if (b.name.toLowerCase() === queryLower) return 1;
        
        // 시작 부분 매치를 다음으로
        const aStarts = a.name.toLowerCase().startsWith(queryLower);
        const bStarts = b.name.toLowerCase().startsWith(queryLower);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;
        
        // 알파벳 순서
        return a.name.localeCompare(b.name);
      })
      .slice(0, 10); // 최대 10개만 표시
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setInputValue(newValue);
    
    const filtered = filterStations(newValue);
    setSuggestions(filtered);
    setShowSuggestions(filtered.length > 0);
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
        break;
        
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
        
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          handleStationSelect(suggestions[selectedIndex]);
        } else if (suggestions.length === 1) {
          handleStationSelect(suggestions[0]);
        }
        break;
        
      case 'Escape':
        setShowSuggestions(false);
        setSelectedIndex(-1);
        inputRef.current?.blur();
        break;
    }
  };

  const handleStationSelect = (station: Station) => {
    setInputValue(station.name);
    setShowSuggestions(false);
    setSelectedIndex(-1);
    onStationSelect(station);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    // 약간의 지연을 두어 클릭 이벤트가 먼저 처리되도록 함
    setTimeout(() => {
      setShowSuggestions(false);
      setSelectedIndex(-1);
    }, 150);
  };

  const handleFocus = () => {
    if (inputValue && suggestions.length > 0) {
      setShowSuggestions(true);
    }
  };

  // 선택된 항목이 변경될 때 스크롤 조정
  useEffect(() => {
    if (selectedIndex >= 0 && suggestionRefs.current[selectedIndex]) {
      suggestionRefs.current[selectedIndex]?.scrollIntoView({
        block: 'nearest'
      });
    }
  }, [selectedIndex]);

  return (
    <div className={`station-search ${className}`} style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        onFocus={handleFocus}
        placeholder={placeholder}
        autoComplete="off"
        style={{
          padding: '10px 12px',
          border: '2px solid #ddd',
          borderRadius: '6px',
          fontSize: '16px',
          width: '100%',
          boxSizing: 'border-box',
          outline: 'none',
          transition: 'border-color 0.2s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = '#007bff';
        }}
        onMouseLeave={(e) => {
          if (document.activeElement !== e.currentTarget) {
            e.currentTarget.style.borderColor = '#ddd';
          }
        }}
        onFocusCapture={(e) => {
          e.currentTarget.style.borderColor = '#007bff';
        }}
        onBlurCapture={(e) => {
          e.currentTarget.style.borderColor = '#ddd';
        }}
      />
      
      {showSuggestions && suggestions.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            backgroundColor: 'white',
            border: '1px solid #ddd',
            borderTop: 'none',
            borderRadius: '0 0 6px 6px',
            maxHeight: '200px',
            overflowY: 'auto',
            zIndex: 1000,
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
          }}
        >
          {suggestions.map((station, index) => (
            <div
              key={station.id}
              ref={el => { suggestionRefs.current[index] = el; }}
              onClick={() => handleStationSelect(station)}
              style={{
                padding: '10px 12px',
                cursor: 'pointer',
                backgroundColor: selectedIndex === index ? '#e9ecef' : 'white',
                borderBottom: index < suggestions.length - 1 ? '1px solid #eee' : 'none',
                transition: 'background-color 0.1s'
              }}
              onMouseEnter={(e) => {
                if (selectedIndex !== index) {
                  e.currentTarget.style.backgroundColor = '#f8f9fa';
                }
              }}
              onMouseLeave={(e) => {
                if (selectedIndex !== index) {
                  e.currentTarget.style.backgroundColor = 'white';
                }
              }}
            >
              <div style={{ fontWeight: 500 }}>{station.name}</div>
              {station.lines.length > 0 && (
                <div style={{ fontSize: '12px', color: '#666', marginTop: '2px' }}>
                  {station.lines.join(', ')}호선
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};