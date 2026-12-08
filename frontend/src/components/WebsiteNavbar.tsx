import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { useAudioSync } from '../hooks/useAudioSync';
import { useSettingsStore } from '../stores/useSettingsStore';

const LINKS = [
  { href: '#intro', label: 'The world' },
  { href: '#mechanics', label: 'The investigation' },
  { href: '#cases', label: 'Case files' },
  { href: '#modes', label: 'Ways to play' },
];

export function WebsiteNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const muted = useSettingsStore((s) => s.muted);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const { playHover, playSelect } = useAudioSync();
  return (
    <header
      className="website-nav"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          document.querySelector<HTMLButtonElement>('.website-menu-toggle')?.focus();
        }
      }}
    >
      <div className="website-nav-inner">
        <a
          href="#hero"
          className="website-brand"
          aria-label="PARADOX home"
          onClick={() => setMenuOpen(false)}
        >
          <span className="brand-emblem" aria-hidden="true">
            P
          </span>
          <span>
            PARADOX<small>THE ART OF DECEPTION</small>
          </span>
        </a>
        <nav aria-label="Editorial sections" className="website-links">
          {LINKS.map((item) => (
            <a key={item.href} href={item.href} onMouseEnter={playHover}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="website-actions">
          <button
            type="button"
            className="website-sound"
            onClick={() => {
              playSelect();
              toggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            aria-pressed={muted}
          >
            {muted ? (
              <VolumeX size={17} aria-hidden="true" />
            ) : (
              <Volume2 size={17} aria-hidden="true" />
            )}
          </button>
          <Link className="website-enter" to="/menu" onClick={playSelect}>
            Enter the Bureau <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="website-menu-toggle"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-controls="mobile-website-links"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav
          id="mobile-website-links"
          aria-label="Mobile editorial sections"
          className="website-mobile-links"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setMenuOpen(false);
              document.querySelector<HTMLButtonElement>('.website-menu-toggle')?.focus();
            }
          }}
        >
          {LINKS.map((item) => (
            <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>
              {item.label}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          ))}
          <Link to="/help" onClick={() => setMenuOpen(false)}>
            How to Play & Help <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </nav>
      )}
    </header>
  );
}
