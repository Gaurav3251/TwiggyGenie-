export const session = {
  get token() {
    return localStorage.getItem("token");
  },
  set(token: string) {
    localStorage.setItem("token", token);
  },
  clear() {
    localStorage.removeItem("token");
    sessionStorage.clear();
  },
};
