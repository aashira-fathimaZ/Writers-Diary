import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";

import api from "../services/api";

import type {
  User,
  AuthCredentials,
} from "../types";


export function useAuth() {
  const queryClient = useQueryClient();

  const userQuery = useQuery({
    queryKey: ["current-user"],

    queryFn: async (): Promise<User | null> => {
      try {
        const response = await api.get<User>("/auth/me");

        return response.data;
      } catch (error) {
        if (
          axios.isAxiosError(error) &&
          error.response?.status === 401
        ) {
          return null;
        }

        throw error;
      }
    },

    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });


  async function register(data: AuthCredentials) {
    await api.post("/auth/register", data);
  }


  async function login(data: AuthCredentials) {
    const response = await api.post<User>(
      "/auth/login",
      data
    );

    await queryClient.cancelQueries({
      queryKey: ["current-user"],
    });

    queryClient.removeQueries({
      queryKey: ["projects"],
    });

    queryClient.removeQueries({
      queryKey: ["manuscripts"],
    });

    queryClient.removeQueries({
      queryKey: ["documents"],
    });

    queryClient.removeQueries({
      queryKey: ["revisions"],
    });

    queryClient.setQueryData(
      ["current-user"],
      response.data
    );

    return response.data;
  }


  async function logout() {
    await api.post("/auth/logout");

    await queryClient.cancelQueries();

    queryClient.removeQueries({
      queryKey: ["projects"],
    });

    queryClient.removeQueries({
      queryKey: ["manuscripts"],
    });

    queryClient.removeQueries({
      queryKey: ["documents"],
    });

    queryClient.removeQueries({
      queryKey: ["revisions"],
    });

    queryClient.setQueryData(
      ["current-user"],
      null
    );
  }


  return {
    user: userQuery.data,
    loading: userQuery.isPending,
    error: userQuery.isError,
    retry: userQuery.refetch,
    login,
    register,
    logout,
  };
}