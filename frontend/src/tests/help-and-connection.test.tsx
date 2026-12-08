import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiDiagnostics } from '../components/ApiDiagnostics';
import { HelpGuide } from '../components/HelpGuide';
import { CHAPTER_1_MIDNIGHT_CALLER as caseDef } from '../game/generation/campaignPacks';
import { getInvestigationSuggestion } from '../game/evidence/investigationSuggestion';
import { apiClient, ParadoxApiClient } from '../services/apiClient';
import { useGameStore } from '../stores/useGameStore';

beforeEach(() => useGameStore.getState().resetGame());
afterEach(() => vi.restoreAllMocks());

describe('Field guide and private connection diagnostics', () => {
  it('searches help, shows useful empty results, and offers a first case', () => {
    render(
      <MemoryRouter>
        <HelpGuide />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Choose your first case' })).toHaveAttribute(
      'href',
      '/cases?mode=story',
    );
    fireEvent.change(screen.getByLabelText('Search help'), { target: { value: 'quota' } });
    expect(screen.getByText('Why is optional AI unavailable?')).toBeInTheDocument();
    expect(screen.queryByText('Why is a location locked?')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search help'), { target: { value: 'no-match-here' } });
    expect(screen.getByRole('status')).toHaveTextContent('No matching help');
  });

  it('suggests reachable leads without exposing undiscovered exhibits or the culprit', () => {
    useGameStore.getState().startCase(caseDef);
    const suggestion = getInvestigationSuggestion(caseDef, useGameStore.getState());
    expect(suggestion.tool).toBe('explore');
    expect(suggestion.message).not.toContain('Julian Knox');
    for (const evidence of caseDef.evidence)
      expect(suggestion.message).not.toContain(evidence.name);
    const callback = vi.fn();
    render(
      <MemoryRouter>
        <HelpGuide onSelectTool={callback} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Return to the scene' }));
    expect(callback).toHaveBeenCalledWith('explore');
    expect(useGameStore.getState().hintsUsed).toBe(0);
  });

  it('displays an honest credential error from the server', async () => {
    vi.spyOn(apiClient, 'checkAiConnection').mockResolvedValue({
      status: 'invalid_key',
      model: 'example',
      message: 'Provider rejected the server key.',
    });
    render(
      <MemoryRouter>
        <ApiDiagnostics />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Verify AI Connection' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Provider rejected the server key.'),
    );
  });

  it('skips credential calls in offline-only mode', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const client = new ParadoxApiClient({ offlineOnly: true });
    expect((await client.checkAiConnection()).status).toBe('offline_only');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('gives dialogue requests a stable session identifier for quota accounting', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 503 }));
    const client = new ParadoxApiClient({ offlineOnly: false });
    await client.enhanceNarrative('A rain-covered window.');
    await client.enhanceNarrative('The lamp flickers.');
    const first = JSON.parse(fetch.mock.calls[0]![1]!.body as string);
    const second = JSON.parse(fetch.mock.calls[1]![1]!.body as string);
    expect(first.sessionId).toBeTruthy();
    expect(second.sessionId).toBe(first.sessionId);
  });
});
