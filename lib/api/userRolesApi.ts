import api from "./api";

export interface UserRoleResponse {
  userId: string;
  role: {
    id: string;
    name: string;
    description?: string;
  };
}

export interface UserRoleObject {
  id: string;
  name: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserByRoleItem {
  id: string;
  name: string;
  email: string;
  designation?: string;
  roleId?: string;
  organizationId?: string | null;
  /** The backend returns `role` as either a string or a full role object */
  role: string | UserRoleObject;
}

/** Safely extract the role name whether role is a string or object */
export function getRoleName(role: string | UserRoleObject | null | undefined): string {
  if (!role) return "—";
  if (typeof role === "string") return role;
  return role.name || "—";
}

export const getUserRole = async (userId: string): Promise<UserRoleResponse> => {
  const res = await api.get<any>(`/user-roles/${userId}`);
  return res.data?.data ?? res.data;
};

export const assignUserRole = async (userId: string, roleId: string): Promise<any> => {
  const res = await api.patch(`/user-roles/${userId}`, { roleId });
  return res.data;
};

export const removeUserRole = async (userId: string): Promise<UserRoleResponse> => {
  const res = await api.delete<any>(`/user-roles/${userId}`);
  return res.data?.data ?? res.data;
};

export const getUsersByRole = async (
  roleId: string,
  organizationId?: string | null
): Promise<UserByRoleItem[]> => {
  const res = await api.get<any>(`/user-roles/role/${roleId}`);
  const raw = res.data?.data ?? res.data;
  const users: UserByRoleItem[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.users)
    ? raw.users
    : [];

  if (!organizationId) return users;

  return users.filter((user) => user.organizationId === organizationId);
};
