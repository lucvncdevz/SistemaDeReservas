using Microsoft.EntityFrameworkCore;
using SistemaDeReservas.Model;

namespace SistemaDeReservas.Data
{
    public class AppDbContext: DbContext
    {
        public AppDbContext(
           DbContextOptions<AppDbContext> options)
           : base(options)
        {
        }

        public DbSet<Usuario> Usuarios { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Usuario>().ToTable("User");
        }
    }
}
