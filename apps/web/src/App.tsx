import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

import { DeepLinkHandler } from '@/components/DeepLinkHandler';
import { KidsGate } from '@/components/KidsGate';
import { UsernameOnboarding } from '@/components/UsernameOnboarding';
import { useKids } from '@/lib/kids';
import { isKidsEdition } from '@/lib/native';
import { refreshCatalog } from '@/lib/spiritual';
import { purgeRetiredSearchHistory } from '@/lib/storage';
import { ensureToday } from '@/lib/tasks';
import { sendPingIfDue } from '@/lib/telemetry';
import { checkForUpdate } from '@/lib/update';
import { useUsername } from '@/lib/username';
import { BrowserPage } from '@/pages/BrowserPage';
import { ChannelPage } from '@/pages/ChannelPage';
import { ExternalPage } from '@/pages/ExternalPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { HomePage } from '@/pages/HomePage';
import { NotesPage } from '@/pages/NotesPage';
import { PlaylistPage } from '@/pages/PlaylistPage';
import { ResultsPage } from '@/pages/ResultsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { SpiritualPage } from '@/pages/SpiritualPage';
import { TasksPage } from '@/pages/TasksPage';
import { WatchPage } from '@/pages/WatchPage';
import { WhyCleanPage } from '@/pages/WhyCleanPage';
import { WordsPage } from '@/pages/WordsPage';

export function App() {
  const kids = useKids();
  const username = useUsername();

  useEffect(() => {
    purgeRetiredSearchHistory();
    ensureToday();
    void refreshCatalog();
  }, []);

  // The first ping waits for the one-time name prompt so the chosen name can
  // travel with it when the counter is on. Kids edition never pings.
  useEffect(() => {
    if (!isKidsEdition() && username.asked) void sendPingIfDue();
  }, [username.asked]);

  // Silent daily launch check against the signed manifest. The result is
  // cached for a day and shown in Settings; a failure never blocks startup.
  useEffect(() => {
    if (!isKidsEdition()) void checkForUpdate(false);
  }, []);

  if (kids.active && kids.phase !== 'ready') {
    return <KidsGate />;
  }

  return (
    <>
      <DeepLinkHandler />
      <UsernameOnboarding />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/channel/:id" element={<ChannelPage />} />
        <Route path="/playlist/:id" element={<PlaylistPage />} />
        <Route path="/watch/:id" element={<WatchPage />} />
        <Route path="/external" element={<ExternalPage />} />
        <Route path="/browser" element={<BrowserPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/words" element={<WordsPage />} />
        <Route path="/spiritual" element={<SpiritualPage />} />
        <Route path="/why-clean" element={<WhyCleanPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
