import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { GameTopNav } from '../components/GameTopNav';
import { HelpGuide } from '../components/HelpGuide';

export function HelpPage() {
  const { hash } = useLocation();
  useEffect(() => {
    const element = hash ? document.getElementById(hash.slice(1)) : null;
    if (element instanceof HTMLDetailsElement) element.open = true;
    element?.scrollIntoView?.({ block: 'start' });
  }, [hash]);
  return (
    <div className="min-h-screen">
      <GameTopNav
        title="Detective’s Field Guide"
        subtitle="How to play, controls, and help when a lead goes cold."
      />
      <main id="main-content" className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8">
        <HelpGuide />
      </main>
    </div>
  );
}
