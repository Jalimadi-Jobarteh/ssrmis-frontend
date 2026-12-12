import { api, setCsrfToken } from "./client";

export const authApi = {
  // Called when the page loads: "am I still logged in?" The cookie answers; nothing is stored in the browser.
  async me() {
    const { data } = await api.get("/auth/me");
    setCsrfToken(data.csrfToken);
    return data.user;
  },
  async login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    setCsrfToken(data.csrfToken);
    return data.user;
  },
  async logout() {
    await api.post("/auth/logout", {});
    setCsrfToken(null);
  },
  async register({ name, email, password, confirmPassword }) {
    return (await api.post("/auth/register", { name, email, password, confirmPassword })).data;
  },
  async verifyEmail(token) { return (await api.post("/auth/verify-email", { token })).data; },
  async resendVerification(email) { return (await api.post("/auth/resend-verification", { email })).data; },
};
