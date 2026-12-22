// Every fixed text the site shows, in Finnish. Another language is one more file of the same shape (`Labels`).
// Names and texts she writes herself (site name, pages, artworks) live in the database, not here.

export const fi = {
  lang: "fi",
  site: {
    skipToContent: "Siirry sisältöön",
    allWorks: "Kaikki teokset",
    home: "Etusivu",
    notFound: "Sivua ei löytynyt.",
    noWorksYet: "Teoksia ei ole vielä julkaistu."
  },
  artwork: {
    title: "Nimi",
    year: "Vuosi",
    size: "Koko",
    widthCm: "Leveys (cm)",
    heightCm: "Korkeus (cm)",
    sizeValue: (width: string, height: string) => `${width} × ${height} cm`,
    support: "Pohja",
    supportOther: "Muu pohja",
    supports: { kangas: "Kangas", paperi: "Paperi", muu: "Muu" },
    media: "Tekniikka",
    mediaHint: "Useita voi valita. Muut tekniikat pilkuilla erotettuina.",
    otherMedia: "Muut tekniikat",
    knownMedia: { akryyli: "Akryyli", "vesiväri": "Vesiväri", hiili: "Hiili", "öljy": "Öljy", tussi: "Tussi", sekatekniikka: "Sekatekniikka" },
    frame: "Kehys",
    frameNone: "Ei kehystä",
    frameKinds: { puu: "Puu", musta: "Musta", valkoinen: "Valkoinen" },
    frameOther: "Muu kehys",
    frameWidthCm: "Kehyksen leveys (cm)",
    glazing: "Lasitus",
    glazings: { ei: "Ei lasia", lasi: "Lasi", akryyli: "Akryylilasi" },
    mat: "Paspartuu",
    matWidthCm: "Paspartuun leveys (cm)",
    hangsBothWays: "Voi ripustaa kummin päin tahansa",
    colours: "Värit",
    coloursFound: "Kuvasta löydetyt värit",
    coloursAdded: "Lisätyt värit",
    coloursRemoved: "Poistetut värit",
    colourNote: "Huomio väreistä",
    description: "Kuvaus",
    wallColour: "Seinän väri",
    status: "Tila",
    statuses: { draft: "Luonnos", published: "Julkaistu", hidden: "Piilotettu" },
    given: "Annettu",
    givenTo: "Kenelle annettu",
    givenToHint: "Näkyy vain sinulle.",
    framed: "Kehystetty",
    noPhoto: "Ei kuvaa"
  },
  colours: {
    punainen: "Punainen",
    oranssi: "Oranssi",
    keltainen: "Keltainen",
    "vihreä": "Vihreä",
    sininen: "Sininen",
    violetti: "Violetti",
    vaaleanpunainen: "Vaaleanpunainen",
    ruskea: "Ruskea",
    musta: "Musta",
    valkoinen: "Valkoinen"
  },
  photo: {
    upload: "Lisää kuva",
    file: "Kuvatiedosto",
    corners: "Kulmat (pikseleinä, valinnainen)",
    cornersHint: "Maalauksen kulmat kuvassa: vasen ylä, oikea ylä, oikea ala, vasen ala. Muodossa x,y.",
    corner: { tl: "Vasen ylä", tr: "Oikea ylä", br: "Oikea ala", bl: "Vasen ala" },
    makeMain: "Tee pääkuvaksi",
    main: "Pääkuva",
    recrop: "Rajaa uudelleen",
    originalSize: (width: number, height: number) => `Alkuperäinen ${width} × ${height} px`,
    errors: {
      tyyppi: "Tiedostomuotoa ei tunnistettu. Käytä JPEG-, PNG-, WebP- tai HEIC-kuvaa.",
      koko: "Kuva on liian suuri. Suurin sallittu koko on 50 Mt.",
      rikki: "Kuvaa ei voitu avata. Tiedosto voi olla vioittunut.",
      tyhja: "Valitse ensin kuva.",
      kulmat: "Kulmat eivät kelpaa. Anna neljä pistettä kuvan sisältä muodossa x,y.",
      pikselit: "Kuvassa on liikaa pikseleitä.",
      teos: "Teosta ei löytynyt.",
      tuntematon: "Kuvan käsittely epäonnistui. Yritä uudelleen."
    },
    warnings: {
      muoto: "Kulmien muoto poikkeaa paljon annetusta koosta. Tarkista kulmat tai koko.",
      eiKokoa: "Teokselle ei ole annettu kokoa, joten kuvaa ei suoristettu oikeaan muotoon."
    }
  },
  signIn: {
    title: "Kirjaudu",
    username: "Käyttäjätunnus",
    password: "Salasana",
    submit: "Kirjaudu sisään",
    signOut: "Kirjaudu ulos",
    wrong: "Käyttäjätunnus tai salasana on väärin.",
    wait: (seconds: number) => `Liian monta yritystä. Odota ${seconds} s ja yritä uudelleen.`
  },
  password: {
    title: "Vaihda salasana",
    current: "Nykyinen salasana",
    next: "Uusi salasana",
    repeat: "Uusi salasana uudelleen",
    submit: "Vaihda salasana",
    done: "Salasana vaihdettu. Muut kirjautumiset päätettiin.",
    wrongCurrent: "Nykyinen salasana on väärin.",
    mismatch: "Salasanat eivät täsmää.",
    tooShort: (min: number) => `Salasanassa on oltava vähintään ${min} merkkiä.`
  },
  cms: {
    title: "Hallinta",
    artworks: "Teokset",
    newArtwork: "Uusi teos",
    pages: "Sivut",
    newPage: "Uusi sivu",
    settings: "Asetukset",
    hearts: "Sydämet",
    bin: "Roskakori",
    save: "Tallenna",
    saved: "Tallennettu.",
    photoAdded: "Kuva tallennettu.",
    movedToBin: "Siirretty roskakoriin.",
    restored: "Palautettu.",
    untitled: "Nimetön",
    newPageTitle: "Uusi sivu",
    signedInAs: (name: string) => `Kirjautuneena: ${name}`,
    publicSite: "Julkinen sivusto",
    noPages: "Ei sivuja.",
    noHearts: "Ei sydämiä vielä.",
    isNew: "Uusi",
    inBinSince: (at: string) => `Roskakorissa ${at} alkaen`,
    photos: "Kuvat",
    notPublishedYet: "Ei vielä julkaistu.",
    draftOf: "Luonnos",
    publish: "Julkaise",
    published: "Julkaistu.",
    unpublishedChanges: "Julkaisemattomia muutoksia",
    restore: "Palauta",
    restoreToDraft: "Palauta luonnokseksi",
    versions: "Julkaistut versiot",
    version: (n: number, at: string) => `Versio ${n}, ${at}`,
    delete: "Siirrä roskakoriin",
    deleteConfirm: "Siirretäänkö roskakoriin? Sieltä sen voi palauttaa.",
    binEmpty: "Roskakori on tyhjä.",
    conflict: "Tätä on muokattu toisessa ikkunassa tallennuksesi jälkeen. Lataa sivu uudelleen, ettei kumpikaan muutos katoa.",
    invalid: "Tarkista kentät.",
    blockBroken: "Tätä lohkoa ei voitu näyttää. Avaa ja tallenna se uudelleen.",
    addBlock: "Lisää lohko",
    removeBlock: "Poista lohko",
    moveUp: "Ylös",
    moveDown: "Alas",
    blocksJson: "Lohkot",
    pageTitle: "Sivun otsikko",
    pageSlug: "Osoite",
    newHearts: (n: number) => `${n} uutta sydäntä viime käynnin jälkeen`,
    markSeen: "Merkitse nähdyiksi",
    heartFrom: "Kuka",
    heartWhen: "Milloin",
    view: "Näytä sivulla",
    edit: "Muokkaa",
    publishNeedsSize: "Julkaistavalla teoksella on oltava koko.",
    order: "Järjestys"
  },
  settings: {
    siteName: "Sivuston nimi",
    artist: "Taiteilijan nimi",
    colourVersion: "Väriversio",
    colourVersions: { huoneet: "Huoneet", valo: "Valo", graafinen: "Graafinen" },
    stripe: "Värijuova",
    roomWallColour: "Huoneen seinän väri",
    roomProps: "Huoneen kalusteet",
    searchVisible: "Näkyy hakukoneille"
  },
  hearts: {
    heart: "Sydän",
    yourName: "Nimesi",
    give: "Merkitse sydämellä",
    takeBack: "Peru sydän",
    nameRequired: "Kirjoita nimesi.",
    tooMany: "Liian monta yritystä. Yritä hetken päästä uudelleen."
  },
  blocks: {
    teksti: { label: "Teksti", title: "Otsikko", body: "Teksti" },
    "viimeksi-lisatyt": { label: "Viimeksi lisätyt", title: "Otsikko", count: "Montako teosta", defaultTitle: "Viimeksi lisätyt" }
  }
} as const;

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : { [K in keyof T]: Widen<T[K]> };

export type Labels = Widen<typeof fi>;
