using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaDeReservas.Data;

namespace SistemaDeReservas.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class TesteBancoController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TesteBancoController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> TestarConexao()
        {
            try
            {
                await _context.Database.OpenConnectionAsync();

                await _context.Database.CloseConnectionAsync();

                return Ok("Conexão com o Supabase funcionando!");
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.ToString());
            }
        }
    }
}