import { useState } from "react";

import {
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  Feather,
  Plus,
  Search,
  LogOut,
  BookOpen,
  Leaf,
} from "lucide-react";

import axios from "axios";

import ThemeSelector from "../components/ThemeSelector";
import ProjectCard from "../components/ProjectCard";
import ProjectModal from "../components/ProjectModal";

import { useAuth } from "../hooks/useAuth";

import {
  getProjects,
  createProject,
  updateProject,
  deleteProject,
} from "../services/projects";

import type {
  Project,
  ProjectInput,
} from "../types";

import "../styles/library.css";


function LibraryPage() {
  const { user, logout } = useAuth();

  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);

  const [editingProject, setEditingProject] =
    useState<Project | undefined>();

  const [error, setError] = useState("");

  const projectKey = ["projects", user?.id];

  const {
    data: projects = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: projectKey,
    queryFn: getProjects,
    enabled: Boolean(user),
  });


  const filteredProjects = projects.filter((project) => {
    const query = search.trim().toLowerCase();

    return (
      project.title.toLowerCase().includes(query) ||
      project.genre?.toLowerCase().includes(query) ||
      project.description?.toLowerCase().includes(query)
    );
  });


  function openCreateModal() {
    setEditingProject(undefined);
    setShowModal(true);
    setError("");
  }


  function openEditModal(project: Project) {
    setEditingProject(project);
    setShowModal(true);
    setError("");
  }


  function closeModal() {
    setShowModal(false);
    setEditingProject(undefined);
  }


  async function handleSave(data: ProjectInput) {
    if (editingProject) {
      await updateProject(editingProject.id, data);
    } else {
      await createProject(data);
    }

    setSearch("");

    await queryClient.invalidateQueries({
      queryKey: projectKey,
    });
  }


  async function handleDelete(project: Project) {
    const confirmed = window.confirm(
        'Delete "' + project.title + '" permanently? This cannot be undone.'
    );

    if (!confirmed) return;

    setError("");

    try {
      await deleteProject(project.id);

      await queryClient.invalidateQueries({
        queryKey: projectKey,
      });

    } catch (err) {
      if (
        axios.isAxiosError(err) &&
        err.response?.status === 409
      ) {
        setError(
          "This story contains manuscripts or related records and cannot be deleted."
        );
      } else {
        setError("Unable to delete this story.");
      }
    }
  }


  async function handleLogout() {
    try {
      await logout();
    } catch {
      setError("Unable to sign out.");
    }
  }


  return (
    <main className="library-page">

      <header className="library-header">

        <div className="library-brand">
          <Feather size={32} strokeWidth={1.4} />

          <h1>Writer's Diary</h1>
        </div>

        <div className="library-header-actions">

          <ThemeSelector />

          <button
            className="logout-button"
            onClick={handleLogout}
            title={user?.email}
          >
            <LogOut size={18} />

            <span>Sign out</span>
          </button>

        </div>

      </header>


      <section className="library-content">

        <div className="library-heading">

          <h2>My Bookshelf</h2>

          <div className="botanical-divider">
            <span />

            <Leaf size={22} />

            <span />
          </div>

          <p>
            A little home for every world you create.
          </p>

        </div>


        <div className="library-toolbar">

          <div className="library-search">

            <Search size={18} />

            <input
              type="search"
              aria-label="Search stories"
              placeholder="Find a story..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

          </div>

          <button
            className="primary-button"
            onClick={openCreateModal}
          >
            <Plus size={20} />

            New story
          </button>

        </div>


        {error && (
          <p className="library-error" role="alert">
            {error}
          </p>
        )}


        {isPending && (
          <p className="library-message">
            Opening your library...
          </p>
        )}


        {isError && (
          <div className="library-message">

            <p>Unable to load your stories.</p>

            <button
              className="primary-button"
              onClick={() => refetch()}
            >
              Try again
            </button>

          </div>
        )}


        {!isPending && !isError && projects.length === 0 && (
          <div className="empty-library">

            <BookOpen size={64} strokeWidth={1.2} />

            <h3>Your bookshelf is waiting.</h3>

            <p>
              Every great story begins with an empty page.
            </p>

            <button
              className="primary-button"
              onClick={openCreateModal}
            >
              <Plus size={18} />

              Create your first story
            </button>

          </div>
        )}


        {projects.length > 0 && (
          <p className="story-count">
            {filteredProjects.length}
            {" "}
            {filteredProjects.length === 1 ? "story" : "stories"}
          </p>
        )}


        {!isError &&
          projects.length > 0 &&
          filteredProjects.length === 0 && (
            <p className="library-message">
              No stories match your search.
            </p>
          )}


        <div className="bookshelf-grid">

          {filteredProjects.map((project) => (

            <div
              key={project.id}
              className="shelf-slot"
            >
              <ProjectCard
                project={project}
                onEdit={() => openEditModal(project)}
                onDelete={() => handleDelete(project)}
              />
            </div>

          ))}

        </div>

      </section>


      {showModal && (
        <ProjectModal
          project={editingProject}
          onClose={closeModal}
          onSave={handleSave}
        />
      )}

    </main>
  );
}

export default LibraryPage;