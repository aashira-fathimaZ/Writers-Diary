import {
  Link,
  useParams,
} from "react-router-dom";

import { useQuery } from "@tanstack/react-query";

import {
  ArrowLeft,
  BookOpen,
  Feather,
  Globe,
  Network,
  CalendarDays,
  Lightbulb,
  Images,
  PencilRuler,
} from "lucide-react";

import ThemeSelector from "../components/ThemeSelector";
import BookCover from "../components/BookCover";

import { getProject } from "../services/projects";
import { useAuth } from "../hooks/useAuth";


const workspaceTools = [
  { name: "Manuscript", icon: BookOpen, path: "manuscript" },
  { name: "World building", icon: Globe, path: "world-building" },
  { name: "Connections", icon: Network, path: "connections" },
  { name: "Timeline", icon: CalendarDays, path: "timeline"  },
  { name: "Idea dump", icon: Lightbulb, path: "ideas" },
  { name: "Vision board", icon: Images, path:"vision-board" },
  { name: "Whiteboard", icon: PencilRuler, path: "whiteboard" },
];


function WorkspacePage() {
  const { projectId } = useParams();

  const { user } = useAuth();

  const {
    data: project,
    isPending,
    isError,
  } = useQuery({
    queryKey: ["projects", user?.id, projectId],

    queryFn: () => getProject(projectId!),

    enabled: Boolean(projectId && user),

    retry: false,
  });


  if (isPending) {
    return (
      <div className="grid min-h-screen place-items-center">
        Opening your story...
      </div>
    );
  }


  if (isError || !project) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5">

        <h1 className="text-3xl">
          Unable to open this story.
        </h1>

        <Link to="/library">
          Return to bookshelf
        </Link>

      </div>
    );
  }


  return (
    <main className="min-h-screen">

      <header
        className="flex flex-wrap items-center justify-between gap-4 px-7 py-4"
        style={{
          background: "var(--surface)",
          borderBottom: "1px solid var(--border)",
        }}
      >

        <Link
          to="/library"
          className="flex items-center gap-2"
        >
          <ArrowLeft size={18} />
          My Bookshelf
        </Link>

        <div className="flex items-center gap-2">
          <Feather size={22} />
          <h1 className="text-xl">
            {project.title}
          </h1>
        </div>

        <ThemeSelector />

      </header>


      <div className="flex min-h-[90vh] flex-col md:flex-row">

        <aside
          className="w-full p-6 md:w-60"
          style={{
            background: "var(--surface)",
            borderRight: "1px solid var(--border)",
          }}
        >

          <p
            className="mb-6 text-xs uppercase tracking-widest"
            style={{ color: "var(--muted)" }}
          >
            Your workspace
          </p>

          {workspaceTools.map((tool) => {
            const Icon = tool.icon;

            if (tool.path) {
              return (
                <Link
                  key={tool.name}
                  to={`/projects/${project.id}/${tool.path}`}
                  className="flex items-center gap-3 rounded-lg px-3 py-3 font-medium transition-colors hover:opacity-80"
                  style={{ color: "var(--accent)" }}
                >
                  <Icon size={19} strokeWidth={1.5} />

                  {tool.name}
                </Link>
              );
            }

            return (
              <div
                key={tool.name}
                className="flex items-center gap-3 rounded-lg px-3 py-3 opacity-60"
              >
                <Icon size={19} strokeWidth={1.5} />

                {tool.name}
              </div>
            );
          })}

        </aside>


        <section className="flex flex-1 flex-col items-center px-8 py-16">

          <div className="w-44">
            <BookCover
              title={project.title}
              coverId={project.cover_id}
            />
          </div>

          <h2 className="mt-10 text-center text-4xl">
            {project.title}
          </h2>

          {project.genre && (
            <p
              className="mt-4"
              style={{ color: "var(--accent)" }}
            >
              {project.genre}
            </p>
          )}

          <p
            className="mt-6 max-w-xl whitespace-pre-wrap text-center leading-8"
            style={{ color: "var(--muted)" }}
          >
            {project.description ||
              "Your story is waiting to be written."}
          </p>

          <Link
            to={`/projects/${project.id}/manuscript`}
            className="primary-button mt-8 inline-flex items-center gap-2 rounded-lg px-5 py-2.5"
          >
            <BookOpen size={18} />
            Open Manuscript
          </Link>

        </section>

      </div>

    </main>
  );
}

export default WorkspacePage;