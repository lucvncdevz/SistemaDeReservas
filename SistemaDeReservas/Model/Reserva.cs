using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace SistemaDeReservas.Model;

[Table("reservas", Schema = "public")]
public class Reserva
{
    [Key]
    [Column("id")]
    public long Id { get; set; }

    [Column("sala_id")]
    public long SalaId { get; set; }

    [Column("responsavel_nome")]
    [Required, MaxLength(150)]
    public string ResponsavelNome { get; set; } = string.Empty;

    [Column("responsavel_email")]
    [MaxLength(150)]
    public string? ResponsavelEmail { get; set; }

    [Column("inicio")]
    public DateTimeOffset Inicio { get; set; }

    [Column("fim")]
    public DateTimeOffset Fim { get; set; }

    [Column("status")]
    [Required, MaxLength(30)]
    public string Status { get; set; } = "confirmada";

    [Column("criado_em")]
    public DateTimeOffset CriadoEm { get; set; }

    public Sala? Sala { get; set; }
}