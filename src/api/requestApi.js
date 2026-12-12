import { api, API_BASE } from "./client";

export const requestApi = {
  // Used by students (own requests) and staff (their department). The server decides what each may see.
  get: async (id) => (await api.get(`/requests/${id}`)).data,
  mine: (query) => api.get("/requests/my", query), // returns { data, pagination }

  // Sent as multipart form data so a document can travel together with the request.
  async create({ serviceId, details, file }) {
    const form = new FormData();
    form.append("serviceId", String(serviceId));
    form.append("details", details);
    if (file) form.append("document", file);
    return (await api.postForm("/requests", form)).data;
  },
  async addComment(id, body) { return (await api.post(`/requests/${id}/comments`, { body })).data; },
  async uploadDocument(id, file) {
    const form = new FormData();
    form.append("document", file);
    return (await api.postForm(`/requests/${id}/documents`, form)).data;
  },
  // A normal link: the browser sends the cookie, the server checks permission, then the file downloads.
  documentUrl: (requestId, documentId) => `${API_BASE}/requests/${requestId}/documents/${documentId}/download`,
};

export const staffApi = {
  queue: (query) => api.get("/staff/requests", query),
  async changeStatus(id, { status, note }) { return (await api.patch(`/staff/requests/${id}/status`, { status, note })).data; },
};
