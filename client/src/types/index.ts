export interface User {
  id: string;
  email: string;
  created_at: string;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface Project {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  genre: string | null;
  created_at: string;
  updated_at: string;
}