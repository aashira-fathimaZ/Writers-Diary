import { useQuery } from "@tanstack/react-query";
import { BookOpen, Feather, RefreshCw } from "lucide-react";

import api from "./services/api";

interface HealthResponse {
  status: string;
  version: string;
  database: string;
}

function App() {
  const {
    data,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["health"],

    queryFn: async () => {
      const response = await api.get<HealthResponse>("/health");
      return response.data;
    },
  });

  const connected =
    data?.status === "ok" && data?.database === "connected";

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="max-w-lg w-full text-center">
        <Feather
          size={44}
          strokeWidth={1.3}
          className="mx-auto mb-8 text-[#405c4b]"
        />

        <p className="text-xs uppercase tracking-[0.35em] text-stone-500">
          Your private creative workspace
        </p>

        <h1 className="mt-5 font-serif text-5xl md:text-7xl">
          Writer's Diary
        </h1>

        <p className="mt-5 font-serif text-xl italic text-stone-500">
          Every universe begins with a single line.
        </p>

        <div className="mt-12 rounded-2xl border border-stone-200 bg-white p-6 text-left">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BookOpen size={20} />

              <h2 className="font-medium">
                Workspace status
              </h2>
            </div>

            <button
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label="Refresh connection"
              className="rounded-lg p-2 hover:bg-stone-100"
            >
              <RefreshCw
                size={17}
                className={isFetching ? "animate-spin" : ""}
              />
            </button>
          </div>

          <div className="mt-6 space-y-4 text-sm">
            <div className="flex justify-between">
              <span>React frontend</span>
              <span className="text-green-700">Running</span>
            </div>

            <div className="flex justify-between">
              <span>FastAPI backend</span>

              <span>
                {isLoading
                  ? "Checking..."
                  : isError
                  ? "Unavailable"
                  : data?.status === "ok"
                  ? "Connected"
                  : "Unexpected response"}
              </span>
            </div>

            <div className="flex justify-between">
              <span>PostgreSQL</span>

              <span>
                {isLoading
                  ? "Checking..."
                  : data?.database ?? "Unavailable"}
              </span>
            </div>
          </div>

          <div className="mt-6 border-t border-stone-100 pt-4">
            <p
              className={
                connected && !isError
                  ? "text-sm text-green-700"
                  : "text-sm text-stone-500"
              }
            >
              {connected && !isError
                ? "Your workspace is ready."
                : "Waiting for backend connection."}
            </p>
          </div>
        </div>

        <p className="mt-8 text-xs text-stone-400">
          Writer's Diary · Development build
        </p>
      </div>
    </main>
  );
}

export default App;