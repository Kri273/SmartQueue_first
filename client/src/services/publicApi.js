const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5101/api"
).replace(/\/+$/, "");

export async function publicRequest(path, { method = "GET", body, signal } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: "application/json",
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

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("INVALID_SERVER_RESPONSE");
  }
  if (!response.ok) {
    const error = new Error(
      typeof data.message === "string" && data.message.trim()
        ? data.message
        : "REQUEST_FAILED",
    );
    error.status = response.status;
    throw error;
  }
  return data;
}
