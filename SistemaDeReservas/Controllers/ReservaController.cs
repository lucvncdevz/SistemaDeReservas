
using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SistemaDeReservas.Data;
using SistemaDeReservas.Model;

namespace SistemaDeReservas.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ReservasController : ControllerBase
    {
        private readonly AppDbContext _db;

        private static readonly TimeZoneInfo BrTimeZone = TimeZoneInfo.FindSystemTimeZoneById(
            OperatingSystem.IsWindows()
                ? "E. South America Standard Time"
                : "America/Sao_Paulo"
        );

        public ReservasController(AppDbContext db)
        {
            _db = db;
        }

        // =====================================================
        // GET - LISTAR RESERVAS
        // =====================================================

        [Authorize]
        [HttpGet]
        public async Task<ActionResult<List<ReservaDto>>> GetReservas(
            [FromQuery] long? salaId,
            [FromQuery] string? data,
            [FromQuery] bool todas = false,
            CancellationToken ct = default)
        {
            var query = _db.Reservas
                .AsNoTracking()
                .Where(r => r.Status == "confirmada");

            if (!todas)
            {
                var emailToken = User.FindFirstValue(ClaimTypes.Email)
                    ?? User.FindFirstValue("email");

                if (string.IsNullOrWhiteSpace(emailToken))
                {
                    return Unauthorized(new
                    {
                        erro = "Token sem claim de e-mail do usuário."
                    });
                }

                var emailNormalizado = emailToken.Trim().ToLower();

                query = query.Where(r =>
                    r.ResponsavelEmail != null &&
                    r.ResponsavelEmail.ToLower() == emailNormalizado);
            }

            if (salaId.HasValue)
            {
                query = query.Where(r => r.SalaId == salaId.Value);
            }

            if (!string.IsNullOrWhiteSpace(data))
            {
                if (!DateOnly.TryParseExact(
                    data,
                    "yyyy-MM-dd",
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.None,
                    out var dia))
                {
                    return BadRequest(new
                    {
                        erro = "Parâmetro 'data' inválido. Use YYYY-MM-DD."
                    });
                }

                var inicioDiaLocal = dia.ToDateTime(TimeOnly.MinValue);
                var fimDiaLocal = dia.AddDays(1).ToDateTime(TimeOnly.MinValue);

                var inicioUtc = TimeZoneInfo.ConvertTimeToUtc(
                    inicioDiaLocal,
                    BrTimeZone
                );

                var fimUtc = TimeZoneInfo.ConvertTimeToUtc(
                    fimDiaLocal,
                    BrTimeZone
                );

                query = query.Where(r =>
                    r.Inicio < fimUtc &&
                    r.Fim > inicioUtc);
            }

            var reservas = await query
                .OrderBy(r => r.Inicio)
                .Select(r => new ReservaDto(
                    r.Id,
                    r.SalaId,
                    r.ResponsavelNome,
                    r.Inicio,
                    r.Fim,
                    r.Status
                ))
                .ToListAsync(ct);

            return Ok(reservas);
        }

        // =====================================================
        // POST - CRIAR RESERVA
        // =====================================================

        [Authorize]
        [HttpPost]
        public async Task<ActionResult<ReservaDto>> CriarReserva(
            [FromBody] CriarReservaRequest req,
            CancellationToken ct)
        {
            if (req.Fim <= req.Inicio)
            {
                return BadRequest(new
                {
                    erro = "O horário de término deve ser maior que o de início."
                });
            }

            var nomeToken = User.FindFirstValue(ClaimTypes.Name)
                ?? User.FindFirstValue("name");

            var emailToken = User.FindFirstValue(ClaimTypes.Email)
                ?? User.FindFirstValue("email");

            var responsavelNome = !string.IsNullOrWhiteSpace(nomeToken)
                ? nomeToken.Trim()
                : req.ResponsavelNome?.Trim();

            var responsavelEmail = !string.IsNullOrWhiteSpace(emailToken)
                ? emailToken.Trim()
                : req.ResponsavelEmail?.Trim();

            if (string.IsNullOrWhiteSpace(responsavelNome))
            {
                return BadRequest(new
                {
                    erro = "Informe o nome do responsável."
                });
            }

            var reserva = new Reserva
            {
                SalaId = req.SalaId,
                ResponsavelNome = responsavelNome,
                ResponsavelEmail = string.IsNullOrWhiteSpace(responsavelEmail)
                    ? null
                    : responsavelEmail,
                Inicio = req.Inicio.ToUniversalTime(),
                Fim = req.Fim.ToUniversalTime(),
                Status = "confirmada"
            };

            _db.Reservas.Add(reserva);

            try
            {
                await _db.SaveChangesAsync(ct);

                var dto = new ReservaDto(
                    reserva.Id,
                    reserva.SalaId,
                    reserva.ResponsavelNome,
                    reserva.Inicio,
                    reserva.Fim,
                    reserva.Status
                );

                return CreatedAtAction(
                    nameof(GetReservas),
                    new
                    {
                        salaId = dto.SalaId,
                        data = dto.Inicio
                            .ToOffset(BrTimeZone.GetUtcOffset(dto.Inicio))
                            .ToString("yyyy-MM-dd")
                    },
                    dto
                );
            }
            catch (DbUpdateException ex)
                when (ex.InnerException is PostgresException pg &&
                      pg.SqlState == "23P01")
            {
                return Conflict(new
                {
                    erro = "Já existe uma reserva confirmada nesse intervalo para esta sala."
                });
            }
            catch (DbUpdateException ex)
                when (ex.InnerException is PostgresException pg &&
                      pg.SqlState == "23503")
            {
                return BadRequest(new
                {
                    erro = "A sala informada não existe."
                });
            }
        }

        // =====================================================
        // PUT - ATUALIZAR RESERVA
        // =====================================================

        [Authorize]
        [HttpPut("{id:long}")]
        public async Task<IActionResult> AtualizarReserva(
            long id,
            [FromBody] AtualizarReservaRequest req,
            CancellationToken ct)
        {
            var emailToken = User.FindFirstValue(ClaimTypes.Email)
                ?? User.FindFirstValue("email");

            if (string.IsNullOrWhiteSpace(emailToken))
            {
                return Unauthorized(new
                {
                    erro = "Token sem claim de e-mail do usuário."
                });
            }

            var emailNormalizado = emailToken.Trim().ToLower();

            var reserva = await _db.Reservas.FirstOrDefaultAsync(
                r => r.Id == id &&
                     r.ResponsavelEmail != null &&
                     r.ResponsavelEmail.ToLower() == emailNormalizado,
                ct
            );

            if (reserva == null)
            {
                return NotFound(new
                {
                    erro = "Reserva não encontrada ou você não tem permissão para alterá-la."
                });
            }

            if (req.Fim <= req.Inicio)
            {
                return BadRequest(new
                {
                    erro = "O horário de término deve ser maior que o de início."
                });
            }

            if (req.SalaId.HasValue)
            {
                reserva.SalaId = req.SalaId.Value;
            }

            reserva.Inicio = req.Inicio.ToUniversalTime();
            reserva.Fim = req.Fim.ToUniversalTime();

            try
            {
                await _db.SaveChangesAsync(ct);

                return Ok(new
                {
                    mensagem = "Reserva atualizada com sucesso."
                });
            }
            catch (DbUpdateException ex)
                when (ex.InnerException is PostgresException pg &&
                      pg.SqlState == "23P01")
            {
                return Conflict(new
                {
                    erro = "Já existe uma reserva confirmada nesse intervalo para esta sala."
                });
            }
            catch (DbUpdateException ex)
                when (ex.InnerException is PostgresException pg &&
                      pg.SqlState == "23503")
            {
                return BadRequest(new
                {
                    erro = "A sala informada não existe."
                });
            }
        }

        // =====================================================
        // DELETE - EXCLUIR RESERVA
        // =====================================================

        [Authorize]
        [HttpDelete("{id:long}")]
        public async Task<IActionResult> ExcluirReserva(
            long id,
            CancellationToken ct)
        {
            var emailToken = User.FindFirstValue(ClaimTypes.Email)
                ?? User.FindFirstValue("email");

            if (string.IsNullOrWhiteSpace(emailToken))
            {
                return Unauthorized(new
                {
                    erro = "Token sem claim de e-mail do usuário."
                });
            }

            var emailNormalizado = emailToken.Trim().ToLower();

            var reserva = await _db.Reservas.FirstOrDefaultAsync(
                r => r.Id == id &&
                     r.ResponsavelEmail != null &&
                     r.ResponsavelEmail.ToLower() == emailNormalizado,
                ct
            );

            if (reserva == null)
            {
                return NotFound(new
                {
                    erro = "Reserva não encontrada ou você não tem permissão para excluí-la."
                });
            }

            _db.Reservas.Remove(reserva);

            await _db.SaveChangesAsync(ct);

            return NoContent();
        }
    }

    // =========================================================
    // DTOs
    // =========================================================

    public record ReservaDto(
        long Id,
        long SalaId,
        string ResponsavelNome,
        DateTimeOffset Inicio,
        DateTimeOffset Fim,
        string Status
    );

    public record CriarReservaRequest(
        long SalaId,
        string? ResponsavelNome,
        string? ResponsavelEmail,
        DateTimeOffset Inicio,
        DateTimeOffset Fim
    );

    public record AtualizarReservaRequest(
        long? SalaId,
        DateTimeOffset Inicio,
        DateTimeOffset Fim
    );
}
