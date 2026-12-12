import { api } from "./client";

export const adminApi = {
  async dashboard() { return (await api.get("/admin/dashboard")).data; },
  auditLogs: (query) => api.get("/admin/audit-logs", query),

  requests: (query) => api.get("/admin/requests", query),
  async getRequest(id) { return (await api.get(`/admin/requests/${id}`)).data; },
  async reopen(id, reason) { return (await api.post(`/admin/requests/${id}/reopen`, { reason })).data; },

  users: (query) => api.get("/admin/users", query),
  async changeRole(id, { role, departmentId }) { return (await api.patch(`/admin/users/${id}/role`, { role, departmentId })).data; },
  async changeDepartment(id, departmentId) { return (await api.patch(`/admin/users/${id}/department`, { departmentId })).data; },
  async setActive(id, isActive) { return (await api.patch(`/admin/users/${id}/status`, { isActive })).data; },

  async departments() { return (await api.get("/admin/departments")).data; },
  async createDepartment(name) { return (await api.post("/admin/departments", { name })).data; },
  async updateDepartment(id, changes) { return (await api.patch(`/admin/departments/${id}`, changes)).data; },

  async services() { return (await api.get("/admin/services")).data; },
  async createService(data) { return (await api.post("/admin/services", data)).data; },
  async updateService(id, changes) { return (await api.patch(`/admin/services/${id}`, changes)).data; },
};
