using Microsoft.EntityFrameworkCore;
using SistemaDeReservas.Model;

namespace SistemaDeReservas.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        public DbSet<Usuario> Usuarios { get; set; }
        public DbSet<Sala> Salas { get; set; }
        public DbSet<Reserva> Reservas { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Usuario>().ToTable("User");

            modelBuilder.Entity<Sala>(entity =>
            {
                entity.ToTable("salas", "public");
                entity.HasIndex(s => s.Nome).IsUnique();
            });

            modelBuilder.Entity<Reserva>(entity =>
            {
                entity.ToTable("reservas", "public");
                entity.HasOne(r => r.Sala)
                      .WithMany()
                      .HasForeignKey(r => r.SalaId)
                      .OnDelete(DeleteBehavior.Restrict);
            });
        }
    }
}