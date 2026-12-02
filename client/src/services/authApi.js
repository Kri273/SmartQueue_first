const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5101/api"
).replace(/\/+$/, "");

async function sendAuthRequest(endpoint, payload) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/auth/${endpoint}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        "Serveriga ei saa ühendust. Kontrolli ühendust ja proovi uuesti.",
        { cause: error },
      );
    }

    throw error;
  }

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Server tagastas vigase vastuse. Proovi hiljem uuesti.");
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Server tagastas ootamatu vastuse. Proovi hiljem uuesti.");
  }

  if (!response.ok) {
    throw new Error(
      typeof data.message === "string" && data.message.trim()
        ? data.message
        : "Päring ebaõnnestus. Kontrolli andmeid ja proovi uuesti.",
    );
  }

  if (typeof data.token !== "string" || data.token.length === 0) {
    throw new Error("Server ei tagastanud sisselogimise võtit.");
  }

  try {
    window.localStorage.setItem("smartQueueToken", data.token);
  } catch {
    throw new Error(
      "Sisselogimise salvestamine ebaõnnestus. Kontrolli brauseri seadeid.",
    );
  }

  return data;
}

export function loginUser(payload) {
  return sendAuthRequest("login", payload);
}

export function registerUser(payload) {
  return sendAuthRequest("register", payload);
}

export async function dashboardRequest(path, { method = "GET", body, signal } = {}) {
  const token = window.localStorage.getItem("smartQueueToken");

  if (!token) {
    window.location.assign("/login");
    throw new Error("AUTH_REQUIRED");
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal,
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("NETWORK_ERROR", { cause: error });
    }

    throw error;
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error("INVALID_SERVER_RESPONSE", { cause: error });
  }

  if (!response.ok) {
    if (response.status === 401) {
      window.localStorage.removeItem("smartQueueToken");
      window.location.assign("/login");
    }

    throw new Error(
      typeof data.message === "string" && data.message.trim()
        ? data.message
        : "REQUEST_FAILED",
    );
  }

  return data;
}
