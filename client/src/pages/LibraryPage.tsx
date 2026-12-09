import { useState } from "react";
import { BookOpen } from "lucide-react";

import { useAuth } from "../hooks/useAuth";
import ThemeSelector from "../components/ThemeSelector";


function LibraryPage() {
  const { user, logout } = useAuth();

  const [error, setError] = useState("");

  async function handleLogout() {
    try {
      await logout();
    } catch {
      setError("Unable to sign out. Please try again.");
    }
  }

  return (
    <main className="min-h-screen p-8">

      <header className="flex flex-wrap items-center justify-between gap-4">

        <h1 className="text-3xl">
          Writer's Diary
        </h1>

        <div className="flex items-center gap-4">

          <ThemeSelector />

          <button
            className="primary-button"
            onClick={handleLogout}
          >
            Sign out
          </button>

        </div>
      </header>

      <section className="mt-32 flex flex-col items-center gap-5">

        <BookOpen size={64} strokeWidth={1.2} />

        <h2 className="text-5xl">
          My Bookshelf
        </h2>

        <p>
          Welcome, {user?.email}
        </p>

        <p style={{ color: "var(--muted)" }}>
          Your personal library is taking shape.
        </p>

        {error && (
          <p role="alert" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}

      </section>

    </main>
  );
}

export default LibraryPage;