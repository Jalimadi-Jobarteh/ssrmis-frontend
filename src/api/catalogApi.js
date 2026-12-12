import { api } from "./client";

export const catalogApi = {
  // Public settings (allowed email domains, upload limits). Contains nothing secret.
  async publicConfig() { return (await api.get("/config")).data; },
  // Active services a student can choose from, each with the department that will handle it.
  async services() { return (await api.get("/services")).data; },
};
