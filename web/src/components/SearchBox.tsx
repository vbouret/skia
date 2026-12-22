import { useId, useMemo, useState } from 'react';
import { countryList, type CountryNames, type Resort } from '../lib/data';
import { useIndex } from '../lib/hooks';
import { resortPath } from '../lib/links';
import { search } from '../lib/query';

interface Props {
  countries: CountryNames;
  label?: string;
  /** Without this, choosing a resort opens its page. */
  onSelect?: (resort: Resort) => void;
}

/** Areas without a page are shown in the explorer. */
function open(resort: Resort) {
  const params = new URLSearchParams(resort.key ? { r: resort.key } : { q: resort.name ?? '' });
  window.location.assign(resortPath(resort) ?? `/explore?${params}`);
}

export default function SearchBox({ countries, label = 'Search ski areas', onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [isOpen, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [wanted, setWanted] = useState(false); // load the index on first use
  const { resorts, failed } = useIndex(wanted);
  const results = useMemo(() => search(resorts ?? [], query), [resorts, query]);
  const id = useId();
  const expanded = isOpen && query.trim() !== '';

  function choose(resort: Resort) {
    setQuery('');
    setOpen(false);
    (onSelect ?? open)(resort);
  }

  return (
    <div className="search">
      <input
        type="search"
        name="q"
        role="combobox"
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={`${id}-list`}
        aria-activedescendant={expanded && results[active] ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={label}
        value={query}
        onFocus={() => {
          setWanted(true);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setActive((a) => (a + step + results.length) % (results.length || 1));
          }
          if (event.key === 'Enter' && expanded && results[active]) choose(results[active]);
        }}
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Matches" hidden={!expanded}>
        {results.map((resort, i) => (
          <li
            key={resort.key ?? `${resort.lat},${resort.lng}`}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => choose(resort)}
          >
            <span>{resort.name}</span>
            <small>{countryList(resort.countries, countries)}</small>
          </li>
        ))}
        {results.length === 0 && (
          <li role="presentation" className="empty">
            {failed ? 'Search could not load.' : resorts ? 'No match' : 'Loading…'}
          </li>
        )}
      </ul>
    </div>
  );
}
