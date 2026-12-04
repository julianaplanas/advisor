// All requests go to the Express backend which holds the API keys

async function request(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    // Only our own session check should log you out — never an error from a
    // third-party service (OpenRouter, eToro…) that happens to be a 401.
    if (res.status === 401 && path !== "/api/login" &&
        (err.error === "Unauthorized" || err.error === "Invalid or expired token")) {
      window.dispatchEvent(new Event("auth:logout"));
      throw new Error("Your session expired. Please sign in again.");
    }
    throw new Error(err.error || "Request failed");
  }
  return res.json();
}

export const api = {
  login:  (username, password) => request("POST", "/api/login", { username, password }),
  logout: ()                   => request("POST", "/api/logout"),
  me:     ()                   => request("GET",  "/api/me"),

  storageGet: (key)        => request("GET",    `/api/storage/${key}`),
  storageSet: (key, value) => request("PUT",    `/api/storage/${key}`, { value }),
  storageDel: (key)        => request("DELETE",  `/api/storage/${key}`),

  ai:          (system, messages) => request("POST", "/api/ai", { system, messages }),
  prices:      (tickers)          => request("POST", "/api/prices", { tickers }),
  priceAtDate: (ticker, date)     => request("POST", "/api/price-at-date", { ticker, date }),
  history:     (tickers)          => request("POST", "/api/history", { tickers }),
  etoroSync:   ()                 => request("POST", "/api/etoro-sync"),
  binanceSync: ()                 => request("POST", "/api/binance-sync"),
};
