const poruka = document.getElementById("poruka");
const izbor = document.getElementById("konferencija");
const sadrzaj = document.getElementById("sadrzaj");
const ulogeTijelo = document.getElementById("ulogeTijelo");
const pozivniceTijelo = document.getElementById("pozivniceTijelo");
const objavaStatus = document.getElementById("objavaStatus");
const objaviGumb = document.getElementById("objaviGumb");
let popisKonferencija = [];

const NAZIVI_ULOGA = {
  chair: "Predsjednik",
  reviewer: "Recenzent",
  author: "Autor",
};
const STANJA = {
  pending: ["Na čekanju", "badge-recenzija"],
  accepted: ["Prihvaćena", "badge-prihvacen"],
  declined: ["Odbijena", "badge-odbijen"],
};

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (res.status === 204) return null;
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

function znacka(tekst, klasa) {
  const span = document.createElement("span");
  span.className = `badge ${klasa}`;
  span.textContent = tekst;
  return span;
}

function celijaSaZnackom(label, tekst, klasa) {
  const td = document.createElement("td");
  td.dataset.label = label;
  td.append(znacka(tekst, klasa));
  return td;
}

function gumb(tekst, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn btn-small";
  b.textContent = tekst;
  b.addEventListener("click", onClick);
  return b;
}

function praznoStanje(tijelo, tekst, stupaca) {
  const tr = document.createElement("tr");
  const td = celija(tekst);
  td.colSpan = stupaca;
  td.className = "muted";
  tr.append(td);
  tijelo.append(tr);
}

const konferencijaId = () => izbor.value;
function odabranaKonferencija() {
  return popisKonferencija.find((x) => String(x.id) === konferencijaId());
}

function osvjeziObjavu() {
  const k = odabranaKonferencija();
  if (!k) return;

  if (k.published) {
    objavaStatus.textContent =
      "Konferencija je objavljena i vidljiva na javnoj stranici.";
    objaviGumb.textContent = "Povuci objavu";
  } else if (k.status !== "approved") {
    objavaStatus.textContent =
      "Konferenciju još mora odobriti administrator, pa je nije moguće objaviti.";
    objaviGumb.textContent = "Objavi";
  } else {
    objavaStatus.textContent =
      "Konferencija još nije objavljena. Neregistrirani korisnici je ne vide.";
    objaviGumb.textContent = "Objavi";
  }
  objaviGumb.disabled = !k.published && k.status !== "approved";
}

objaviGumb.addEventListener("click", async () => {
  const k = odabranaKonferencija();
  if (!k) return;
  try {
    const odgovor = await api(`/api/conferences/${k.id}/publish`, {
      method: "PATCH",
      body: JSON.stringify({ published: !k.published }),
    });
    k.published = odgovor.published;
    osvjeziObjavu();
    prikaziPoruku(
      k.published ? "Konferencija je objavljena." : "Objava je povučena.",
      "success",
    );
  } catch (e) {
    prikaziPoruku(e.message, "error");
  }
});
async function izvrsi(fn, uspjeh) {
  try {
    await fn();
    prikaziPoruku(uspjeh, "success");
    await ucitajKonferenciju();
  } catch (e) {
    prikaziPoruku(e.message, "error");
  }
}

async function ucitajKonferenciju() {
  const id = konferencijaId();
  const [uloge, pozivnice] = await Promise.all([
    api(`/api/conferences/${id}/roles`),
    api(`/api/conferences/${id}/invitations`),
  ]);

  ulogeTijelo.replaceChildren();
  if (!uloge.length)
    praznoStanje(ulogeTijelo, "Još nema dodijeljenih uloga.", 4);
  uloge.forEach((r) => {
    const tr = document.createElement("tr");
    tr.append(
      celija(`${r.user.firstName} ${r.user.lastName}`, "Ime i prezime"),
      celija(r.user.email || "—", "E-pošta"),
      celijaSaZnackom("Uloga", NAZIVI_ULOGA[r.role] || r.role, "badge-uloga"),
    );
    const akcije = document.createElement("td");
    akcije.append(
      gumb("Ukloni", () =>
        izvrsi(
          () =>
            api(`/api/conferences/${id}/roles/${r.id}`, { method: "DELETE" }),
          "Uloga je uklonjena.",
        ),
      ),
    );
    tr.append(akcije);
    ulogeTijelo.append(tr);
  });

  pozivniceTijelo.replaceChildren();
  if (!pozivnice.length)
    praznoStanje(pozivniceTijelo, "Još nema poslanih pozivnica.", 4);
  pozivnice.forEach((p) => {
    const [tekst, klasa] = STANJA[p.status] || [p.status, "badge-nacrt"];
    const tr = document.createElement("tr");
    tr.append(
      celija(
        p.user ? `${p.user.firstName} ${p.user.lastName}` : "—",
        "Ime i prezime",
      ),
      celija(p.user ? p.user.email || "—" : "—", "E-pošta"),
      celijaSaZnackom("Stanje", tekst, klasa),
    );
    const akcije = document.createElement("td");
    if (p.status === "pending") {
      akcije.append(
        gumb("Povuci", () =>
          izvrsi(
            () =>
              api(`/api/conferences/${id}/invitations/${p.id}`, {
                method: "DELETE",
              }),
            "Pozivnica je povučena.",
          ),
        ),
      );
    }
    tr.append(akcije);
    pozivniceTijelo.append(tr);
  });
}

document.getElementById("pozoviGumb").addEventListener("click", () => {
  const email = document.getElementById("pozivEmail");
  if (!email.value.trim())
    return prikaziPoruku("Unesite e-poštu korisnika.", "error");
  izvrsi(
    () =>
      api(`/api/conferences/${konferencijaId()}/invitations`, {
        method: "POST",
        body: JSON.stringify({ email: email.value.trim() }),
      }).then(() => (email.value = "")),
    "Pozivnica je poslana.",
  );
});

document.getElementById("dodijeliGumb").addEventListener("click", () => {
  const email = document.getElementById("ulogaEmail");
  if (!email.value.trim())
    return prikaziPoruku("Unesite e-poštu korisnika.", "error");
  izvrsi(
    () =>
      api(`/api/conferences/${konferencijaId()}/roles`, {
        method: "POST",
        body: JSON.stringify({
          email: email.value.trim(),
          role: document.getElementById("ulogaVrsta").value,
        }),
      }).then(() => (email.value = "")),
    "Uloga je dodijeljena.",
  );
});

izbor.addEventListener("change", () => {
  osvjeziObjavu();
  prikaziPoruku("");
  ucitajKonferenciju().catch((e) => prikaziPoruku(e.message, "error"));
});

(async () => {
  try {
    const [konferencije, ja] = await Promise.all([
      api("/api/me/chaired-conferences"),
      api("/api/me"),
    ]);

    // predsjednika konferencije imenuje samo administrator
    if (ja.isAdmin) {
      const opcija = document.createElement("option");
      opcija.value = "chair";
      opcija.textContent = "Predsjednik programskog odbora";
      document.getElementById("ulogaVrsta").append(opcija);
    }
    popisKonferencija = konferencije;
    if (!konferencije.length) {
      prikaziPoruku("Nema konferencija kojima upravljate.", "error");
      return;
    }
    konferencije.forEach((k) => {
      const opcija = document.createElement("option");
      opcija.value = k.id;
      opcija.textContent = k.name;
      izbor.append(opcija);
    });
    sadrzaj.hidden = false;
    osvjeziObjavu();
    await ucitajKonferenciju();
  } catch (e) {
    prikaziPoruku(e.message, "error");
  }
})();
