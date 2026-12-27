const main = document.querySelector("main.sadrzaj");
const poruka = document.getElementById("poruka");

function redak(naziv, vrijednost) {
  const li = document.createElement("li");
  const lijevo = document.createElement("span");
  lijevo.textContent = naziv;
  const desno = document.createElement("strong");
  desno.textContent = vrijednost;
  li.append(lijevo, desno);
  return li;
}

function kartica(k) {
  const sekcija = document.createElement("section");
  sekcija.className = "vazniDatumi";

  const naslov = document.createElement("h2");
  naslov.textContent = k.name;

  const lista = document.createElement("ul");
  lista.appendChild(redak("Mjesto", k.location || "—"));
  lista.appendChild(
    redak("Održavanje", formatDatum(k.startDate) + " – " + formatDatum(k.endDate)),
  );
  lista.appendChild(
    redak("Rok za predaju radova", formatRok(k.submissionDeadline, k.timeZone)),
  );

  const poveznica = document.createElement("a");
  poveznica.href = "/konferencije/" + k.id;
  poveznica.className = "kartica-poveznica";
  poveznica.textContent = "Poziv, teme i važni datumi →";

  sekcija.append(naslov, lista, poveznica);
  return sekcija;
}

async function ucitaj() {
  try {
    const res = await fetch("/api/conferences/public");
    const popis = await res.json();
    if (!res.ok || !Array.isArray(popis)) throw new Error("greška");

    if (popis.length === 0) {
      poruka.textContent = "Trenutno nema objavljenih konferencija.";
      return;
    }
    poruka.remove();
    popis.forEach((k) => main.appendChild(kartica(k)));
  } catch {
    poruka.textContent = "Konferencije se trenutno ne mogu učitati.";
  }
}

ucitaj();