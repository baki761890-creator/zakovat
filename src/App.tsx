import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GameProvider } from './context/GameContext';
import { LanguageProvider, useTranslation } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { FirebaseSetupScreen } from './components/common/FirebaseSetupScreen';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { isFirebaseConfigured } from './services/firebase';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { OnlineGamesPage } from './pages/game/OnlineGamesPage';
import { CreateRoomPage } from './pages/game/CreateRoomPage';
import { JoinRoomPage } from './pages/game/JoinRoomPage';
import { GameLobbyPage } from './pages/game/GameLobbyPage';
import { GameplayPage } from './pages/game/GameplayPage';
import { GameResultsPage } from './pages/game/GameResultsPage';
import { QuestionBankPage } from './pages/game/QuestionBankPage';
import { AiPracticePage } from './pages/practice/AiPracticePage';
import { LeaderboardPage } from './pages/leaderboard/LeaderboardPage';
import { FriendsPage } from './pages/profile/FriendsPage';
import { ProfilePage } from './pages/profile/ProfilePage';
import { MatchHistoryPage } from './pages/profile/MatchHistoryPage';
import { SettingsPage } from './pages/profile/SettingsPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { QuestionManagementPage } from './pages/admin/QuestionManagementPage';
import { UserManagementPage } from './pages/admin/UserManagementPage';
import { GameManagementPage } from './pages/admin/GameManagementPage';
import { NotFoundPage } from './pages/NotFoundPage';

function ProfilePreferencesSync() {
  const { firebaseUser, profile } = useAuth();
  const { setActiveUserUid: setLangUid, syncLanguageFromProfile } = useTranslation();
  const { setActiveUserUid: setThemeUid, syncThemeFromProfile } = useTheme();
  const syncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    const uid = firebaseUser?.uid ?? null;
    setLangUid(uid);
    setThemeUid(uid);
    if (!firebaseUser) {
      syncedUidRef.current = null;
      return;
    }
    if (profile && syncedUidRef.current !== profile.uid) {
      syncedUidRef.current = profile.uid;
      if (profile.preferredLanguage) {
        syncLanguageFromProfile(profile.preferredLanguage);
      }
      if (profile.preferredTheme) {
        syncThemeFromProfile(profile.preferredTheme);
      }
    }
  }, [firebaseUser, profile, setLangUid, setThemeUid, syncLanguageFromProfile, syncThemeFromProfile]);

  return null;
}

export default function App() {
  return (
    <LanguageProvider>
      {!isFirebaseConfigured ? (
        <FirebaseSetupScreen />
      ) : (
        <ErrorBoundary>
          <ThemeProvider>
            <AuthProvider>
              <ProfilePreferencesSync />
              <GameProvider>
                <BrowserRouter>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/play"
                  element={
                    <ProtectedRoute>
                      <OnlineGamesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/play/create"
                  element={
                    <ProtectedRoute>
                      <CreateRoomPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/play/join"
                  element={
                    <ProtectedRoute>
                      <JoinRoomPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/lobby/:roomId"
                  element={
                    <ProtectedRoute>
                      <GameLobbyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/game/:gameId"
                  element={
                    <ProtectedRoute>
                      <GameplayPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/results/:gameId"
                  element={
                    <ProtectedRoute>
                      <GameResultsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/questions"
                  element={
                    <ProtectedRoute>
                      <QuestionBankPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/practice"
                  element={
                    <ProtectedRoute>
                      <AiPracticePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/leaderboard"
                  element={
                    <ProtectedRoute>
                      <LeaderboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/friends"
                  element={
                    <ProtectedRoute>
                      <FriendsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile/:uid"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/history"
                  element={
                    <ProtectedRoute>
                      <MatchHistoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Admin Routes */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireAdmin>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/questions"
                  element={
                    <ProtectedRoute requireAdmin>
                      <QuestionManagementPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute requireAdmin>
                      <UserManagementPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/games"
                  element={
                    <ProtectedRoute requireAdmin>
                      <GameManagementPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="/404" element={<NotFoundPage />} />
                <Route path="*" element={<Navigate to="/404" replace />} />
                  </Routes>
                </BrowserRouter>
              </GameProvider>
            </AuthProvider>
          </ThemeProvider>
        </ErrorBoundary>
      )}
    </LanguageProvider>
  );
}
