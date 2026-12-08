const ADMIN_API_BASE = "/api/Admin";
const LOGIN_PAGE_URL = "/auth/login.html";

function showFeedback(message, type = "success") {
    const el = document.getElementById("feedbackBanner");
    el.textContent = message;
    el.dataset.type = type;
    el.hidden = false;
}

function clearFeedback() {
    const el = document.getElementById("feedbackBanner");
    el.textContent = "";
    delete el.dataset.type;
    el.hidden = true;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function formatDateTime(isoString) {
    if (!isoString) return "-";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleString("pt-BR");
}

async function adminFetch(path, options = {}) {
    const token = getValidAuthToken();
    if (!token) {
        clearAuthSession();
        window.location.href = LOGIN_PAGE_URL;
        throw new Error("Sessão expirada ou ausente.");
    }

    const resp = await fetch(`${ADMIN_API_BASE}${path}`, {
        ...options,
        headers: buildAuthHeaders({
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(options.headers || {})
        })
    });

    if (resp.status === 401) {
        clearAuthSession();
        window.location.href = LOGIN_PAGE_URL;
        throw new Error("Não autenticado.");
    }

    if (resp.status === 403) {
        throw new Error("Acesso negado: sua conta não possui permissão de Admin.");
    }

    if (!resp.ok) {
        const erroTexto = await resp.text();
        throw new Error(erroTexto || `Erro HTTP ${resp.status}`);
    }

    const contentType = resp.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
        return resp.json();
    }
    return null;
}

// --- ABAS ---
function setupTabs() {
    const tabButtons = document.querySelectorAll("nav [data-tab]");
    const tabPanels = document.querySelectorAll("main > section[id^='tab-']");

    tabButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.tab;
            tabPanels.forEach((panel) => {
                panel.hidden = panel.id !== `tab-${target}`;
            });
            clearFeedback();
        });
    });
}

// --- RESERVAS ---
async function loadReservas() {
    const tbody = document.getElementById("reservasBody");
    try {
        const reservas = await adminFetch("/reservas");
        if (!Array.isArray(reservas) || reservas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8">Nenhuma reserva encontrada.</td></tr>`;
            return;
        }

        tbody.innerHTML = reservas.map((r) => {
            const status = (r.status || "").toLowerCase();
            return `
                <tr>
                    <td>${r.id}</td>
                    <td>${escapeHtml(r.salaNome || `Sala #${r.salaId}`)}</td>
                    <td>${escapeHtml(r.responsavelNome)}</td>
                    <td>${escapeHtml(r.responsavelEmail || "-")}</td>
                    <td>${formatDateTime(r.inicio)}</td>
                    <td>${formatDateTime(r.fim)}</td>
                    <td>${escapeHtml(r.status)}</td>
                    <td>
                        <select aria-label="Status da reserva ${r.id}" onchange="handleStatusReserva(${r.id}, this.value)">
                            <option value="pendente" ${status === "pendente" ? "selected" : ""}>pendente</option>
                            <option value="confirmada" ${status === "confirmada" ? "selected" : ""}>confirmada</option>
                            <option value="cancelada" ${status === "cancelada" ? "selected" : ""}>cancelada</option>
                        </select>
                        <button type="button" onclick="handleExcluirReserva(${r.id})">Excluir</button>
                    </td>
                </tr>
            `;
        }).join("");
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="8">Erro ao carregar reservas.</td></tr>`;
        showFeedback(err.message, "error");
    }
}

async function handleStatusReserva(id, novoStatus) {
    try {
        await adminFetch(`/reservas/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: novoStatus })
        });
        showFeedback(`Status da reserva #${id} alterado para "${novoStatus}".`);
        await loadReservas();
    } catch (err) {
        showFeedback(err.message, "error");
    }
}

async function handleExcluirReserva(id) {
    if (!confirm(`Deseja realmente excluir a reserva #${id}?`)) return;
    try {
        await adminFetch(`/reservas/${id}`, { method: "DELETE" });
        showFeedback(`Reserva #${id} excluída.`);
        await loadReservas();
    } catch (err) {
        showFeedback(err.message, "error");
    }
}

// --- SALAS ---
async function loadSalas() {
    const tbody = document.getElementById("salasBody");
    try {
        const salas = await adminFetch("/salas");
        if (!Array.isArray(salas) || salas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7">Nenhuma sala cadastrada.</td></tr>`;
            return;
        }

        tbody.innerHTML = salas.map((s) => `
            <tr>
                <td>${s.id}</td>
                <td>${escapeHtml(s.nome)}</td>
                <td>${s.capacidade}</td>
                <td>${escapeHtml(s.localizacao || "-")}</td>
                <td>${escapeHtml(s.recursos || "-")}</td>
                <td>${s.ativa ? "Ativa" : "Inativa"}</td>
                <td>
                    <button type="button" onclick="handleToggleSala(${s.id}, ${!s.ativa})">
                        ${s.ativa ? "Desativar" : "Ativar"}
                    </button>
                    <button type="button" onclick="handleExcluirSala(${s.id})">Excluir</button>
                </td>
            </tr>
        `).join("");
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7">Erro ao carregar salas.</td></tr>`;
        showFeedback(err.message, "error");
    }
}

async function handleCriarSala(event) {
    event.preventDefault();
    const payload = {
        nome: document.getElementById("salaNome").value.trim(),
        capacidade: Number(document.getElementById("salaCapacidade").value),
        localizacao: document.getElementById("salaLocalizacao").value.trim() || null,
        recursos: document.getElementById("salaRecursos").value.trim() || null,
        ativa: document.getElementById("salaAtiva").checked
    };

    try {
        await adminFetch("/salas", {
            method: "POST",
            body: JSON.stringify(payload)
        });
        event.target.reset();
        document.getElementById("salaAtiva").checked = true;
        showFeedback("Sala cadastrada com sucesso!");
        await loadSalas();
    } catch (err) {
        showFeedback(err.message, "error");
    }
}

async function handleToggleSala(id, novaAtiva) {
    try {
        await adminFetch(`/salas/${id}/ativa`, {
            method: "PATCH",
            body: JSON.stringify({ ativa: novaAtiva })
        });
        showFeedback(`Sala #${id} ${novaAtiva ? "ativada" : "desativada"}.`);
        await loadSalas();
    } catch (err) {
        showFeedback(err.message, "error");
    }
}

async function handleExcluirSala(id) {
    if (!confirm(`Deseja realmente excluir a sala #${id}?`)) return;
    try {
        await adminFetch(`/salas/${id}`, { method: "DELETE" });
        showFeedback(`Sala #${id} excluída.`);
        await loadSalas();
    } catch (err) {
        showFeedback(err.message, "error");
    }
}

// --- USUÁRIOS ---
async function loadUsuarios() {
    const tbody = document.getElementById("usuariosBody");
    try {
        const usuarios = await adminFetch("/usuarios");
        if (!Array.isArray(usuarios) || usuarios.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5">Nenhum usuário encontrado.</td></tr>`;
            return;
        }

        tbody.innerHTML = usuarios.map((u) => {
            const role = u.role || "User";
            const novaRole = role === "Admin" ? "User" : "Admin";
            return `
                <tr>
                    <td>${u.id}</td>
                    <td>${escapeHtml(u.nome)}</td>
                    <td>${escapeHtml(u.email)}</td>
                    <td>${escapeHtml(role)}</td>
                    <td>
                        <button type="button" onclick="handleAlterarRole(${u.id}, '${novaRole}')">
                            Tornar ${novaRole}
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5">Erro ao carregar usuários.</td></tr>`;
        showFeedback(err.message, "error");
    }
}

async function handleAlterarRole(id, novaRole) {
    try {
        await adminFetch(`/usuarios/${id}/role`, {
            method: "PATCH",
            body: JSON.stringify({ role: novaRole })
        });
        showFeedback(`Usuário #${id} agora é "${novaRole}".`);
        await loadUsuarios();
    } catch (err) {
        showFeedback(err.message, "error");
    }
}

// --- INICIALIZAÇÃO ---
document.addEventListener("DOMContentLoaded", async () => {
    const infoEl = document.getElementById("adminInfo");
    const contentEl = document.getElementById("adminContent");

    document.getElementById("btnLogout").addEventListener("click", () => {
        clearAuthSession();
        window.location.href = LOGIN_PAGE_URL;
    });

    const token = getValidAuthToken();
    if (!token) {
        window.location.href = LOGIN_PAGE_URL;
        return;
    }

    const email = getAuthEmail();
    if (!isAdmin()) {
        infoEl.textContent = email ? `Conectado como ${email} (sem permissão Admin)` : "Sem permissão Admin";
        showFeedback("Acesso negado: esta área é restrita a administradores.", "error");
        return;
    }

    infoEl.textContent = email ? `Conectado como ${email} (Admin)` : "Sessão administrativa ativa";
    contentEl.hidden = false;

    setupTabs();

    document.getElementById("formCriarSala").addEventListener("submit", handleCriarSala);
    document.getElementById("btnRefreshReservas").addEventListener("click", loadReservas);
    document.getElementById("btnRefreshSalas").addEventListener("click", loadSalas);
    document.getElementById("btnRefreshUsuarios").addEventListener("click", loadUsuarios);

    await Promise.all([loadReservas(), loadSalas(), loadUsuarios()]);
});