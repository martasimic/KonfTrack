const tijelo = document.getElementById("konferencijeTijelo");
const poruka = document.getElementById("poruka");
const filter = document.getElementById("filterStatus");

const STANJA = {
  pending: ["Na čekanju", "badge-recenzija"],
  approved: ["Odobrena", "badge-prihvacen"],
  rejected: ["Odbijena", "badge-odbijen"],
  published: ["Objavljena", "badge-uloga"],
};

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Došlo je do greške.");
  return data;
}

function prikaziPoruku(tekst, tip) {
  poruka.replaceChildren();
  if (!tekst) return;
  const div = document.createElement("div");
  div.className = `alert alert-${tip}`;
  div.textContent = tekst;
  poruka.append(div);
}

function celija(tekst, label) {
  const td = document.createElement("td");
  if (label) td.dataset.label = label;
  td.textContent = tekst;
  return td;
}

function gumb(tekst, klasa, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `btn btn-small ${klasa}`.trim();
  b.textContent = tekst;
  b.addEventListener("click", onClick);
  return b;
}

async function izvrsi(fn, uspjeh) {
  try {
    await fn();
    prikaziPoruku(uspjeh, "success");
    await ucitaj();
  } catch (e) {
    prikaziPoruku(e.message, "error");
  }
}

function datumi(k) {
  const f = (d) => new Date(d).toLocaleDateString("hr-HR");
  if (k.startDate && k.endDate) return `${f(k.startDate)} – ${f(k.endDate)}`;
  return k.startDate ? f(k.startDate) : "";
}

function redak(k) {
  const tr = document.createElement("tr");

  const naziv = celija(k.name || "—", "Naziv");
  const d = datumi(k);
  if (d) {
    const mali = document.createElement("div");
    mali.className = "muted";
    mali.textContent = d;
    naziv.append(mali);
  }
  tr.append(naziv, celija(k.location || "—", "Mjesto"));
  tr.append(
    celija(
      k.chair
        ? `${k.chair.firstName} ${k.chair.lastName} (${k.chair.email || "—"})`
        : "—",
      "Predsjednik",
    ),
  );

  const [tekst, klasa] = STANJA[k.status] || [k.status, "badge-nacrt"];
  const stanje = document.createElement("td");
  stanje.dataset.label = "Stanje";
  const znacka = document.createElement("span");
  znacka.className = `badge ${klasa}`;
  znacka.textContent = tekst;
  stanje.append(znacka);
  tr.append(stanje);

  const imenovanje = document.createElement("td");
  imenovanje.dataset.label = "Imenuj predsjednika";
  const email = document.createElement("input");
  email.type = "email";
  email.placeholder = "e-pošta korisnika";
  email.setAttribute("aria-label", "E-pošta predsjednika");
  imenovanje.append(
    email,
    " ",
    gumb("Imenuj", "", () => {
      if (!email.value.trim())
        return prikaziPoruku("Unesite e-poštu korisnika.", "error");
      izvrsi(
        () =>
          api(`/api/admin/conferences/${k.id}/chair`, {
            method: "PUT",
            body: JSON.stringify({ email: email.value.trim() }),
          }),
        "Predsjednik je imenovan.",
      );
    }),
  );
  tr.append(imenovanje);

  const akcije = document.createElement("td");
  akcije.style.whiteSpace = "nowrap";
  const promijeni = (status, uspjeh) => () =>
    izvrsi(
      () =>
        api(`/api/admin/conferences/${k.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }),
      uspjeh,
    );
  if (k.status === "pending") {
    akcije.append(
      gumb(
        "Odobri",
        "btn-primary",
        promijeni("approved", "Konferencija je odobrena."),
      ),
      " ",
      gumb("Odbij", "", promijeni("rejected", "Konferencija je odbijena.")),
    );
  } else if (k.status === "rejected") {
    akcije.append(
      gumb(
        "Vrati na čekanje",
        "",
        promijeni("pending", "Konferencija je vraćena na čekanje."),
      ),
    );
  }
  tr.append(akcije);
  return tr;
}

async function ucitaj() {
  const status = filter.value
    ? `?status=${encodeURIComponent(filter.value)}`
    : "";
  const konferencije = await api(`/api/admin/conferences${status}`);
  tijelo.replaceChildren();
  if (!konferencije.length) {
    const tr = document.createElement("tr");
    const td = celija("Nema konferencija.");
    td.colSpan = 6;
    td.className = "muted";
    tr.append(td);
    tijelo.append(tr);
    return;
  }
  konferencije.forEach((k) => tijelo.append(redak(k)));
}

document.getElementById("dodajGumb").addEventListener("click", () => {
  const naziv = document.getElementById("novaNaziv");
  const mjesto = document.getElementById("novaMjesto");
  const pocetak = document.getElementById("novaPocetak");
  const kraj = document.getElementById("novaKraj");
  if (!naziv.value.trim())
    return prikaziPoruku("Naziv konferencije je obavezan.", "error");
  izvrsi(
    () =>
      api("/api/admin/conferences", {
        method: "POST",
        body: JSON.stringify({
          name: naziv.value.trim(),
          location: mjesto.value.trim(),
          startDate: pocetak.value,
          endDate: kraj.value,
        }),
      }).then(() => {
        naziv.value = "";
        mjesto.value = "";
        pocetak.value = "";
        kraj.value = "";
      }),
    "Konferencija je dodana i čeka odobrenje.",
  );
});

filter.addEventListener("change", () =>
  ucitaj().catch((e) => prikaziPoruku(e.message, "error")),
);
ucitaj().catch((e) => prikaziPoruku(e.message, "error"));
