using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SistemaDeReservas.Data;
using SistemaDeReservas.Model;

namespace SistemaDeReservas.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;

        public AuthController(AppDbContext context)
        {
            _context = context;
        }

        [HttpPost("cadastro")]
        public async Task<IActionResult> Cadastro(CadastroDto dados)
        {
            bool emailExiste = await _context.Usuarios
                .AnyAsync(u => u.Email == dados.Email);

            if (emailExiste)
                return BadRequest("Este e-mail já está cadastrado.");

            var usuario = new Usuario
            {
                Nome = dados.Nome,
                Email = dados.Email,
                Senha = BCrypt.Net.BCrypt.HashPassword(dados.Senha)
            };

            _context.Usuarios.Add(usuario);
            await _context.SaveChangesAsync();

            return Ok("Cadastro realizado.");
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDto dados)
        {
            var usuario = await _context.Usuarios
                .FirstOrDefaultAsync(u => u.Email == dados.Email);

            if (usuario == null)
                return Unauthorized("E-mail ou senha inválidos.");

            bool senhaCorreta = BCrypt.Net.BCrypt.Verify(
                dados.Senha,
                usuario.Senha
            );

            if (!senhaCorreta)
                return Unauthorized("E-mail ou senha inválidos.");

            return Ok(new
            {
                mensagem = "Login realizado com sucesso!",
                usuario = new
                {
                    usuario.id,
                    usuario.Nome,
                    usuario.Email
                }
            });
        }
    }

    public class CadastroDto
    {
        public string Nome { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string Senha { get; set; } = string.Empty;
    }

    public class LoginDto
    {
        public string Email { get; set; } = string.Empty;
        public string Senha { get; set; } = string.Empty;
    }
}