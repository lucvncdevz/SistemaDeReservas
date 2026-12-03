using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace SistemaDeReservas.Model;

[Table("salas", Schema = "public")]
public class Sala
{
    [Key]
    [Column("id")]
    public long Id { get; set; }

    [Column("nome")]
    [Required, MaxLength(120)]
    public string Nome { get; set; } = string.Empty;

    [Column("capacidade")]
    public int Capacidade { get; set; }

    [Column("localizacao")]
    public string? Localizacao { get; set; }

    [Column("recursos")]
    public string? Recursos { get; set; }

    [Column("ativa")]
    public bool Ativa { get; set; } = true;

    [Column("criado_em")]
    public DateTimeOffset CriadoEm { get; set; }
}