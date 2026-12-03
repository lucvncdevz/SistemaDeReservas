const AUTH_TOKEN_KEY = "jwt_token";
const AUTH_EMAIL_KEY = "jwt_user_email";

function getAuthToken() {
    return localStorage.getItem(AUTH_TOKEN_KEY);
}

function getAuthEmail() {
    return localStorage.getItem(AUTH_EMAIL_KEY) || "";
}

function isJwtExpired(token) {
    try {
        const parts = token.split(".");
        if (parts.length !== 3) return true;
        const payloadJson = JSON.parse(
            atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
        );
        if (!payloadJson.exp) return false;
        return Date.now() >= payloadJson.exp * 1000;
    } catch {
        return true;
    }
}

function getValidAuthToken() {
    const token = getAuthToken();
    if (!token) return null;
    if (isJwtExpired(token)) {
        clearAuthSession();
        return null;
    }
    return token;
}

function saveAuthSession(token, email = "") {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    if (email) {
        localStorage.setItem(AUTH_EMAIL_KEY, email);
    }
}

function clearAuthSession() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_EMAIL_KEY);
}

async function loginWithCredentials(email, senha) {
    const resp = await fetch("/api/Auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha })
    });

    if (!resp.ok) {
        const texto = await resp.text();
        throw new Error(`Erro no login (${resp.status}): ${texto}`);
    }

    const dados = await resp.json();
    if (!dados.token) {
        throw new Error("Resposta de login sem token.");
    }

    saveAuthSession(dados.token, email);
    return dados;
}

function buildAuthHeaders(extraHeaders = {}) {
    const headers = { ...extraHeaders };
    const token = getValidAuthToken();
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    return headers;
}