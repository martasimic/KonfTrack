// Prikaz roka u zoni konferencije i, ako se razlikuje, u lokalnom vremenu korisnika.
function formatRok(iso, zonaKonferencije) {
  if (!iso) return "—";

  const trenutak = new Date(iso);
  const zonaKonf = zonaKonferencije || "Europe/Zagreb";
  const zonaKorisnika = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function uZoni(zona) {
    return new Intl.DateTimeFormat("hr-HR", {
      timeZone: zona,
      day: "numeric",
      month: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(trenutak);
  }

  const kodKonferencije = uZoni(zonaKonf);
  const kodKorisnika = uZoni(zonaKorisnika);

  if (kodKonferencije === kodKorisnika) return kodKonferencije;
  return kodKonferencije + " (kod vas: " + kodKorisnika + ")";
}
function formatDatum(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("hr-HR", {
    timeZone: "UTC",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
}