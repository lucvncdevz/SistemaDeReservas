using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SistemaDeReservas.Data;
using SistemaDeReservas.Model;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace SistemaDeReservas.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IConfiguration _configuration;

        public AuthController(
            AppDbContext context,
            IConfiguration configuration)
        {
            _context = context;
            _configuration = configuration;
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
                Senha = BCrypt.Net.BCrypt.HashPassword(dados.Senha),
                Role = "User"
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

            var claims = new[]
            {
                new Claim(
                    ClaimTypes.NameIdentifier,
                    usuario.id.ToString()
                ),

                new Claim(
                    ClaimTypes.Name,
                    usuario.Nome
                ),

                new Claim(
                    ClaimTypes.Email,
                    usuario.Email
                ),

                new Claim(
                    ClaimTypes.Role,
                    usuario.Role
                )
            };

            var chave = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(
                    _configuration["Jwt:Key"]!
                )
            );

            var credenciais = new SigningCredentials(
                chave,
                SecurityAlgorithms.HmacSha256
            );

            var token = new JwtSecurityToken(
                issuer: _configuration["Jwt:Issuer"],
                audience: _configuration["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddHours(1),
                signingCredentials: credenciais
            );

            var tokenGerado = new JwtSecurityTokenHandler()
                .WriteToken(token);

            return Ok(new
            {
                mensagem = "Login realizado com sucesso!",
                token = tokenGerado,
                role = usuario.Role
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