using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaDeReservas.Data;

namespace SistemaDeReservas.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class SalasController : ControllerBase
    {
        private readonly AppDbContext _db;

        public SalasController(AppDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        public async Task<ActionResult<List<SalaDto>>> GetSalas(CancellationToken ct)
        {
            var salas = await _db.Salas
                .AsNoTracking()
                .Where(s => s.Ativa)
                .OrderBy(s => s.Nome)
                .Select(s => new SalaDto(
                    s.Id,
                    s.Nome,
                    s.Capacidade,
                    s.Localizacao,
                    s.Recursos
                ))
                .ToListAsync(ct);

            return Ok(salas);
        }
    }

    public record SalaDto(long Id, string Nome, int Capacidade, string? Localizacao, string? Recursos);
}