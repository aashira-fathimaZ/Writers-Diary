import { Link } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";

import BookCover from "./BookCover";
import type { Project } from "../types";

interface Props {
  project: Project;
  onEdit: () => void;
  onDelete: () => void;
}

function ProjectCard({
  project,
  onEdit,
  onDelete,
}: Props) {
  return (
    <article className="project-card">

      <div className="book-actions">
        <button
          onClick={onEdit}
          title="Edit story"
          aria-label={`Edit ${project.title}`}
        >
          <Pencil size={16} />
        </button>

        <button
          onClick={onDelete}
          title="Delete story"
          aria-label={`Delete ${project.title}`}
        >
          <Trash2 size={16} />
        </button>
      </div>

      <Link
        to={`/projects/${project.id}`}
        className="book-open-button"
        title={project.title}
        aria-label={`Open ${project.title}`}
      >
        <BookCover
          title={project.title}
          coverId={project.cover_id}
        />
      </Link>

    </article>
  );
}

export default ProjectCard;