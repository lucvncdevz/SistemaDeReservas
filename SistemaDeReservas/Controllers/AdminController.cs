using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaDeReservas.Data;
using SistemaDeReservas.Model;

namespace SistemaDeReservas.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = "Admin")]
    public class AdminController : ControllerBase
    {
        private readonly AppDbContext _context;

        public AdminController(AppDbContext context)
        {
            _context = context;
        }

        // --- USUÁRIOS ---

        [HttpGet("usuarios")]
        public async Task<IActionResult> ListarUsuarios()
        {
            var usuarios = await _context.Usuarios
                .OrderBy(u => u.id)
                .Select(u => new
                {
                    u.id,
                    u.Nome,
                    u.Email,
                    u.Role
                })
                .ToListAsync();

            return Ok(usuarios);
        }

        [HttpPatch("usuarios/{id:int}/role")]
        public async Task<IActionResult> AlterarRole(int id, [FromBody] AlterarRoleDto dados)
        {
            var roleNormalizada = dados.Role?.Trim();
            if (roleNormalizada != "User" && roleNormalizada != "Admin")
                return BadRequest("Role inválida. Use 'User' ou 'Admin'.");

            var usuario = await _context.Usuarios.FindAsync(id);
            if (usuario == null)
                return NotFound("Usuário não encontrado.");

            usuario.Role = roleNormalizada;
            await _context.SaveChangesAsync();

            return Ok(new
            {
                mensagem = "Role atualizada com sucesso.",
                usuario.id,
                usuario.Role
            });
        }

        // --- RESERVAS ---

        [HttpGet("reservas")]
        public async Task<IActionResult> ListarReservas()
        {
            var reservas = await _context.Reservas
                .Include(r => r.Sala)
                .OrderByDescending(r => r.Inicio)
                .Select(r => new
                {
                    r.Id,
                    r.SalaId,
                    SalaNome = r.Sala != null ? r.Sala.Nome : null,
                    r.ResponsavelNome,
                    r.ResponsavelEmail,
                    r.Inicio,
                    r.Fim,
                    r.Status,
                    r.CriadoEm
                })
                .ToListAsync();

            return Ok(reservas);
        }

        [HttpPatch("reservas/{id:long}/status")]
        public async Task<IActionResult> AlterarStatusReserva(long id, [FromBody] AlterarStatusReservaDto dados)
        {
            var statusValidos = new[] { "pendente", "confirmada", "cancelada" };
            var novoStatus = dados.Status?.Trim().ToLowerInvariant() ?? "";

            if (!statusValidos.Contains(novoStatus))
                return BadRequest("Status inválido. Use 'pendente', 'confirmada' ou 'cancelada'.");

            var reserva = await _context.Reservas.FindAsync(id);
            if (reserva == null)
                return NotFound("Reserva não encontrada.");

            reserva.Status = novoStatus;
            await _context.SaveChangesAsync();

            return Ok(new
            {
                mensagem = "Status da reserva atualizado.",
                reserva.Id,
                reserva.Status
            });
        }

        [HttpDelete("reservas/{id:long}")]
        public async Task<IActionResult> ExcluirReserva(long id)
        {
            var reserva = await _context.Reservas.FindAsync(id);
            if (reserva == null)
                return NotFound("Reserva não encontrada.");

            _context.Reservas.Remove(reserva);
            await _context.SaveChangesAsync();

            return Ok(new { mensagem = "Reserva excluída com sucesso." });
        }

        // --- SALAS ---

        [HttpGet("salas")]
        public async Task<IActionResult> ListarSalas()
        {
            var salas = await _context.Salas
                .OrderBy(s => s.Nome)
                .ToListAsync();

            return Ok(salas);
        }

        [HttpPost("salas")]
        public async Task<IActionResult> CriarSala([FromBody] CriarSalaDto dados)
        {
            var nomeLimpo = dados.Nome?.Trim();
            if (string.IsNullOrWhiteSpace(nomeLimpo))
                return BadRequest("O nome da sala é obrigatório.");

            if (dados.Capacidade <= 0)
                return BadRequest("A capacidade deve ser maior que zero.");

            bool nomeExiste = await _context.Salas
                .AnyAsync(s => s.Nome.ToLower() == nomeLimpo.ToLower());

            if (nomeExiste)
                return BadRequest("Já existe uma sala com esse nome.");

            var sala = new Sala
            {
                Nome = nomeLimpo,
                Capacidade = dados.Capacidade,
                Localizacao = dados.Localizacao?.Trim(),
                Recursos = dados.Recursos?.Trim(),
                Ativa = dados.Ativa ?? true,
                CriadoEm = DateTimeOffset.UtcNow
            };

            _context.Salas.Add(sala);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(ListarSalas), new { id = sala.Id }, sala);
        }

        [HttpPatch("salas/{id:long}/ativa")]
        public async Task<IActionResult> AlternarSalaAtiva(long id, [FromBody] AlternarSalaAtivaDto dados)
        {
            var sala = await _context.Salas.FindAsync(id);
            if (sala == null)
                return NotFound("Sala não encontrada.");

            sala.Ativa = dados.Ativa;
            await _context.SaveChangesAsync();

            return Ok(new
            {
                mensagem = "Status da sala atualizado.",
                sala.Id,
                sala.Ativa
            });
        }

        [HttpDelete("salas/{id:long}")]
        public async Task<IActionResult> ExcluirSala(long id)
        {
            var sala = await _context.Salas.FindAsync(id);
            if (sala == null)
                return NotFound("Sala não encontrada.");

            bool temReservas = await _context.Reservas.AnyAsync(r => r.SalaId == id);
            if (temReservas)
                return BadRequest("Não é possível excluir uma sala que possui reservas vinculadas. Desative-a em vez de excluir.");

            _context.Salas.Remove(sala);
            await _context.SaveChangesAsync();

            return Ok(new { mensagem = "Sala excluída com sucesso." });
        }
    }

    public class AlterarRoleDto
    {
        public string Role { get; set; } = string.Empty;
    }

    public class AlterarStatusReservaDto
    {
        public string Status { get; set; } = string.Empty;
    }

    public class CriarSalaDto
    {
        public string Nome { get; set; } = string.Empty;
        public int Capacidade { get; set; }
        public string? Localizacao { get; set; }
        public string? Recursos { get; set; }
        public bool? Ativa { get; set; }
    }

    public class AlternarSalaAtivaDto
    {
        public bool Ativa { get; set; }
    }
}