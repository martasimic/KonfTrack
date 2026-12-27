const id = location.pathname.split("/").pop();
const poruka = document.getElementById("poruka");

function postavi(elementId, tekst) {
  document.getElementById(elementId).textContent = tekst;
}

function prikazi(k) {
  document.title = k.name + " – KonfTrack";
  poruka.remove();

  postavi("naziv", k.name);
  postavi(
    "podnaslov",
    (k.location ? k.location + " · " : "") +
      formatDatum(k.startDate) + " – " + formatDatum(k.endDate),
  );

  postavi(
    "poziv",
    "Pozivamo autore da " +
      (k.submissionDeadline ? "do " + formatRok(k.submissionDeadline, k.timeZone) + " " : "") +
      "predaju radove" +
      (k.maxPages ? " (najviše " + k.maxPages + " stranica)" : "") +
      " na neku od tema konferencije. Za predaju rada potrebna je prijava ili registracija.",
  );

  const teme = document.getElementById("teme");
  teme.innerHTML = "";
  const popis = k.topics.length ? k.topics : ["Teme još nisu navedene."];
  popis.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    teme.appendChild(li);
  });

  postavi("rokPredaja", formatRok(k.submissionDeadline, k.timeZone));
  postavi("rokRecenzije", formatRok(k.reviewDeadline, k.timeZone));
  postavi("rokObavijest", formatRok(k.notificationDeadline, k.timeZone));
  postavi("rokKonacne", formatRok(k.finalDeadline, k.timeZone));

  postavi(
    "programTekst",
    k.programPublished
      ? "Program konferencije je objavljen."
      : "Program će biti objavljen nakon odluke programskog odbora.",
  );
  document.getElementById("programLink").hidden = !k.programPublished;

  document.querySelectorAll(".konf-sekcija").forEach((s) => (s.hidden = false));
}

async function ucitaj() {
  try {
    const res = await fetch("/api/conferences/public/" + encodeURIComponent(id));
    if (res.status === 404) {
      poruka.textContent = "Konferencija nije pronađena ili još nije objavljena.";
      return;
    }
    if (!res.ok) throw new Error("greška");
    prikazi(await res.json());
  } catch {
    poruka.textContent = "Konferencija se trenutno ne može učitati.";
  }
}

ucitaj();