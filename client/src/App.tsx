import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { useAuth } from "./hooks/useAuth";

import AuthPage from "./pages/AuthPage";
import LibraryPage from "./pages/LibraryPage";
import WorkspacePage from "./pages/WorkspacePage";
import ManuscriptPage from "./pages/ManuscriptPage";
import WorldBuildingPage from "./pages/WorldBuildingPage";
import ConnectionsPage from "./pages/ConnectionsPage";
import TimelinePage from "./pages/TimelinePage";
import Health from "./Health";
import IdeaDumpPage from "./pages/IdeaDumpPage";
import VisionBoardPage from "./pages/VisionBoardPage";
import WhiteboardPage from "./pages/WhiteboardPage";

function App() {
  const { user, loading, error, retry } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <h1 className="text-3xl">
          Opening Writer's Diary...
        </h1>
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">

        <p>Unable to connect to the server.</p>

        <button
          className="primary-button"
          onClick={() => retry()}
        >
          Try again
        </button>

      </div>
    );
  }

  return (
    <>
      {error && user && (
        <div
          role="alert"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm text-amber-950 shadow-lg"
        >
          <span>
            Connection interrupted. Changes may be unsaved.
          </span>

          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void retry()}
          >
            Retry
          </button>
        </div>
      )}

      <Routes>

        <Route
          path="/"
          element={
            <Navigate to={user ? "/library" : "/login"} replace />
          }
        />

        <Route
          path="/login"
          element={
            user
              ? <Navigate to="/library" replace />
              : <AuthPage key="login" mode="login" />
          }
        />

        <Route
          path="/signup"
          element={
            user
              ? <Navigate to="/library" replace />
              : <AuthPage key="signup" mode="signup" />
          }
        />

        <Route
          path="/library"
          element={
            user
              ? <LibraryPage key={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId"
          element={
            user
              ? <WorkspacePage key={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/manuscript"
          element={
            user
              ? <ManuscriptPage key={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/world-building"
          element={
            user
              ? <WorldBuildingPage key={user.id} userId={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/connections"
          element={
            user
              ? <ConnectionsPage key={user.id} userId={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/timeline"
          element={
            user
              ? <TimelinePage key={user.id} userId={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/ideas"
          element={
            user
              ? <IdeaDumpPage key={user.id} userId={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/vision-board"
          element={
            user
              ? <VisionBoardPage key={user.id} userId={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/projects/:projectId/whiteboard"
          element={
            user
              ? <WhiteboardPage key={user.id} userId={user.id} />
              : <Navigate to="/login" replace />
          }
        />

        <Route
          path="/health"
          element={<Health />}
        />

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>
    </>
  );
}

export default App;