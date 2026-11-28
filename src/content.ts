// Long-form pages (ES/EN): DNDA manual and "What is tokenization?". Every fact links to its source.
// Sources checked on 2026-11-28. Not legal or financial advice.
export type Src = { label: string; url: string };
export type Sec = { h: string; p: string[]; plain?: string[]; src?: Src[] };
export type Page = { kicker: string; title: string; lede: string; ledePlain?: string; secs: Sec[]; note: string };

const S = {
  dndaExhib: { label: "argentina.gob.ar · Registrar obras artísticas ya exhibidas", url: "https://www.argentina.gob.ar/servicio/registrar-obras-artisticas-ya-exhibidas" },
  dndaInedita: { label: "argentina.gob.ar · Depósito en custodia de obra inédita no musical", url: "https://www.argentina.gob.ar/servicio/deposito-en-custodia-de-obra-inedita-no-musical" },
  dnda: { label: "argentina.gob.ar · Dirección Nacional del Derecho de Autor", url: "https://www.argentina.gob.ar/justicia/derechodeautor" },
  tad: { label: "argentina.gob.ar · Trámites a Distancia (TAD)", url: "https://www.argentina.gob.ar/tad" },
  rg1069: { label: "CNV · Resolución General 1069/2025 (texto)", url: "https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-1069-2025-414017/texto" },
  rg1069news: { label: "argentina.gob.ar · Régimen de tokenización para activos del mundo real", url: "https://www.argentina.gob.ar/noticias/rg-final-1deg-etapa-regimen-de-tokenizacion-para-activos-del-mundo-real-real-world-assets" },
  rg1150: { label: "Boletín Oficial · CNV Resolución General 1150/2026", url: "https://www.boletinoficial.gov.ar/detalleAviso/primera/343010/20260611" },
  rg994: { label: "CNV · Resolución General 994/2024 (registro de PSAV)", url: "https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-994-2024-397598/texto" },
  psavReg: { label: "CNV · Registro público de PSAV", url: "https://www.cnv.gov.ar/SitioWeb/RegistrosPublicos/Psav" },
  rg1137: { label: "JFC Attorneys · RG CNV 1137/2026 y Mediano Impacto Ampliado", url: "https://jfcattorneys.com/es/news/cnv-rg-1137-tokenizacion-ampliacion-sandbox-2027" },
  abog: { label: "Abogados.com.ar · Financiamiento tokenizado en Argentina", url: "https://abogados.com.ar/financiamiento-tokenizado-en-argentina-anatomia-de-un-circuito-que-ya-esta-regulado/39045" },
  landtoken: { label: "LexLatin · CNV autoriza certificados de participación tokenizados (Landtoken)", url: "https://lexlatin.com/noticias/cnv-argentina-autoriza-emision-certificados-participacion-tokenizados" },
  ingot: { label: "Ingot / Ámbito · Custodia física y tokenización de obras de arte", url: "https://ingot.com.ar/nuevos-negocios-lanzan-en-el-pais-la-primera-experiencia-de-custodia-fisica-y-tokenizacion-para-obras-de-arte/" },
  maecenas: { label: "Maecenas · Warhol, 14 Small Electric Chairs", url: "https://blog.maecenas.co/blockchain-art-auction-andy-warhol/" },
  artnews: { label: "The Art Newspaper · Fractional ownership hits the art market", url: "https://www.theartnewspaper.com/2018/10/04/interested-in-a-square-inch-of-a-warhol-fractional-ownership-hits-the-art-market" },
  sygnum: { label: "Sygnum · Tokenize a Picasso", url: "https://www.sygnum.com/news/sygnum-bank-and-artemundi-tokenize-a-picasso-on-the-blockchain/" },
  sygnumSale: { label: "Sygnum · Sale of the tokenized Picasso", url: "https://www.sygnum.com/news/sale-of-picasso-painting-tokenized-by-sygnum-brings-significant-returns-for-tokenholders/" },
  ccyc: { label: "Código Civil y Comercial, arts. 1666 y 1690 (InfoLEG)", url: "https://servicios.infoleg.gob.ar/infolegInternet/anexos/235000-239999/235975/norma.htm" },
};

export const DNDA: Record<"es" | "en", Page> = {
  es: {
    kicker: "manual corto", title: "Registrar tu obra en la DNDA",
    lede: "La Dirección Nacional del Derecho de Autor (DNDA) registra la autoría de obras en Argentina. Asociar ese registro al certificado de CENAME suma una prueba legal de que la obra es tuya y la deja lista para una futura tokenización.",
    secs: [
      { h: "1. Elegí el trámite", p: ["Si la obra ya fue exhibida o publicada (por ejemplo, la entregaste y está en tu portfolio), corresponde «Registrar obras artísticas ya exhibidas»: sirve para dibujos, pinturas, esculturas, fotografías, grabados, modelos y diseños, y podés registrar una colección en un solo trámite.", "Si todavía es inédita, existe el «Depósito en custodia de obra inédita no musical», que protege la autoría por tres años renovables."], src: [S.dndaExhib, S.dndaInedita] },
      { h: "2. Prepará lo que te piden", p: ["Imágenes de la obra, una ficha técnica (título, autor, medidas, técnica, material), tus datos (nombre o seudónimo, CUIL/CUIT) y los comprobantes de pago del arancel y la tasa. Los montos cambian: revisalos en la página oficial antes de pagar."], src: [S.dndaExhib] },
      { h: "3. Inicialo en TAD", p: ["Entrá a Trámites a Distancia (TAD), buscá «Inscripción de obra publicada – Artística», completá los datos y subí la documentación. Vas a recibir un número de expediente electrónico: anotalo."], src: [S.tad, S.dndaExhib] },
      { h: "4. Entregá la obra", p: ["Si elegiste depósito digital, te llega un aviso para cargar la obra en línea. Si no, imprimís los archivos del expediente y presentás o enviás la obra a la DNDA. Si hay algo para corregir, TAD te manda una tarea de subsanación; si no, te otorga el certificado."], src: [S.dndaExhib] },
      { h: "5. Asocialo en CENAME", p: ["Al entregar los finales, cargá el número de expediente o registro en el campo DNDA. Cuando el coleccionista aprueba y nace el certificado, lo unís en la red con «Unir al certificado»: queda guardado junto a la huella de la obra, a la vista de cualquiera."] },
    ],
    note: "Esta guía resume la información oficial de argentina.gob.ar consultada en noviembre de 2026. Ante cualquier duda, manda lo que dice la DNDA.",
  },
  en: {
    kicker: "short guide", title: "Register your work with the DNDA",
    lede: "Argentina's National Copyright Office (DNDA) registers the authorship of works. Linking that record to the CENAME certificate adds legal proof that the work is yours and leaves it ready for a future tokenization.",
    secs: [
      { h: "1. Pick the procedure", p: ["If the work was already exhibited or published (for example, you delivered it and it's in your portfolio), use “Registrar obras artísticas ya exhibidas”: it covers drawings, paintings, sculptures, photographs, prints, models and designs, and a whole collection can go in one filing.", "If it is still unpublished, there is the “Depósito en custodia de obra inédita no musical”, which protects authorship for three renewable years."], src: [S.dndaExhib, S.dndaInedita] },
      { h: "2. Get the documents ready", p: ["Images of the work, a technical sheet (title, author, size, technique, material), your details (name or pseudonym, CUIL/CUIT) and the payment receipts for the fee and the tax. Amounts change: check them on the official page before paying."], src: [S.dndaExhib] },
      { h: "3. Start it on TAD", p: ["Go to Trámites a Distancia (TAD), search for “Inscripción de obra publicada – Artística”, fill in the data and upload the documents. You get an electronic file number: write it down."], src: [S.tad, S.dndaExhib] },
      { h: "4. Deliver the work", p: ["If you chose digital deposit, you'll get a notice to upload the work online. Otherwise, print the file documents and submit or mail the work to the DNDA. If something needs fixing, TAD sends you a correction task; if not, it issues the certificate."], src: [S.dndaExhib] },
      { h: "5. Link it in CENAME", p: ["When you deliver the finals, enter the file or registration number in the DNDA field. Once the collector approves and the certificate is born, link it on-chain with “Link to the certificate”: it is stored next to the work's fingerprint, visible to anyone."] },
    ],
    note: "This guide summarizes the official information on argentina.gob.ar as checked in November 2026. If in doubt, the DNDA's own pages prevail.",
  },
};

export const TOKEN: Record<"es" | "en", Page> = {
  es: {
    kicker: "para artistas", title: "¿Qué es la tokenización?",
    lede: "Tokenizar una obra es representar derechos sobre ella (la propiedad, una parte o lo que genere) con tokens en una blockchain, que se pueden transferir y verificar. En Argentina la CNV regula un sandbox para eso (RG 1069/2025 y 1150/2026), con casos ya autorizados. El certificado de CENAME es un registro de origen, no un valor negociable: es el primer paso de esa historia documentada.",
    ledePlain: "Es una forma de vender derechos sobre tu obra —toda, una parte, o lo que genere— con reglas claras y de manera verificable. En Argentina hay un marco oficial para hacerlo, y ya se autorizaron casos. El certificado de CENAME deja por escrito el origen de tu obra: no es un título para vender en el mercado, pero es el primer paso de esa historia documentada.",
    secs: [
      { h: "El marco de la CNV en Argentina",
        plain: [
        "En Argentina, el organismo que regula el mercado de valores armó un marco oficial —todavía en etapa de prueba— para que se puedan vender derechos sobre bienes reales, como una obra, con reglas claras y supervisión. Eso se hace a través de plataformas inscriptas en un registro público. Estar en ese registro no es una licencia ni una garantía del organismo.",
        "CENAME no vende esos derechos ni hace esa operación por vos: te da el certificado de origen, que sirve como primer documento."
        ], p: [
        "La Comisión Nacional de Valores aprobó con la Resolución General 1069/2025 un régimen de tokenización: admite la representación digital de valores representativos de deuda o certificados de participación de fideicomisos financieros con oferta pública, y de cuotapartes de fondos comunes de inversión cerrados, cuando su activo subyacente son principalmente «activos del mundo real» (real world assets).",
        "Esos tokens se suscriben, colocan, negocian y custodian en plataformas de Proveedores de Servicios de Activos Virtuales (PSAV) registrados ante la CNV, y una entidad especializada en tecnología de registros distribuidos genera las representaciones digitales.",
        "El régimen funciona como sandbox (entorno de prueba regulado). La Resolución General 1150/2026 lo extendió hasta el 31 de diciembre de 2027 y amplió los valores que se pueden tokenizar.",
        "Los PSAV se inscriben en un registro público de la CNV (Resolución General 994/2024); la inscripción no es una licencia ni una garantía de la CNV."],
        src: [S.rg1069, S.rg1069news, S.rg1150, S.rg994, S.psavReg] },
      { h: "Qué le aporta al artista en lo legal",
        plain: [
        "Ganás una prueba de que la obra es tuya: el certificado de origen de CENAME, y si querés también el registro en la Dirección Nacional del Derecho de Autor. Si algún día se venden derechos sobre tu obra bajo las reglas oficiales, esa documentación ayuda a mostrar qué se está vendiendo y quién la creó.",
        "No te asegura una venta ni un monto. Las regalías que CENAME puede dejar anotadas son una sugerencia para cuando alguien revenda el certificado digital de esa obra: no son obligatorias y no se aplican si vendés la pieza física por fuera."
        ], p: [
        "Un camino regulado: si una obra (o un conjunto de obras) se transmite a un fideicomiso financiero con oferta pública, los inversores compran certificados de participación con reglas claras, prospecto y supervisión de la CNV, en lugar de un token sin respaldo jurídico.",
        "La autoría registrada en la DNDA y un certificado de origen con la huella de la obra ayudan a documentar qué se está tokenizando y quién la creó."],
        src: [S.rg1069, S.dnda] },
      { h: "¿Cuánta plata se puede levantar?",
        plain: [
        "Depende del valor de tu obra y de las reglas oficiales, que ponen topes según el caso. Hay ejemplos reales, como referencia y no como promesa: en Argentina, un campo llegó a una oferta de hasta 20 millones de dólares (no es arte); un Picasso se valuó en 4 millones de francos suizos; se vendió el 31,5% de un Warhol por 1,7 millones de dólares.",
        "CENAME no levanta esa plata por vos, y esos montos no dicen lo que podría valer tu obra."
        ], p: [
        "Depende del valor de la obra y del régimen. Algunas referencias verificadas: en el régimen de la CNV, las emisiones de más de 7.000.000 de UVA tienen que designar al menos un PSAV de respaldo; el Régimen de Mediano Impacto permite obligaciones negociables de hasta 15.000.000 de UVA por serie, y el Mediano Impacto Ampliado, de hasta 100 millones de UVA.",
        "Para inversores no calificados en financiamiento colectivo de Mediano Impacto, los topes son 3.000 UVA por emisión y 10.000 UVA acumuladas.",
        "Como escala real: el primer fideicomiso tokenizado autorizado en Argentina (Landtoken, campos) fue una oferta de hasta 20 millones de dólares; un Picasso tokenizado en Suiza se valuó en 4 millones de francos; la venta tokenizada de un Warhol levantó 1,7 millones de dólares por el 31,5% de la obra."],
        src: [S.rg1069, S.abog, S.rg1137, S.landtoken, S.sygnum, S.maecenas] },
      { h: "Casos reales",
        plain: [
        "En Argentina, en 2025 se autorizó la primera venta de este tipo sobre campos: no es arte, pero es el primer caso bajo las reglas locales. Una alianza anunció custodiar obras en bóveda para vender partes o usarlas como garantía de un préstamo; todavía no encontramos una obra de arte vendida así con aprobación oficial en el país.",
        "En Suiza, un Picasso se vendió en copropiedad y, al revenderse en 2023, quienes tenían una parte recuperaron cerca del 20%. En el Reino Unido se vendió el 31,5% de un Warhol por 1,7 millones de dólares.",
        "Ninguno de estos casos lo hizo CENAME, y no garantizan el mismo resultado para tu obra."
        ], p: [
        "Argentina · Landtoken: en 2025 la CNV autorizó la primera emisión de certificados de participación tokenizados de un fideicomiso financiero con oferta pública (inmuebles rurales; fiduciario Allaria Fiduciaria). No es arte, pero es el primer caso bajo este régimen.",
        "Argentina · Ingot y TokenizArt (2025): anunciaron una alianza para custodiar obras en bóveda y tokenizarlas para ventas fraccionadas o como garantía de préstamos. No encontramos todavía una obra de arte tokenizada como valor negociable aprobado por la CNV.",
        "Suiza · Picasso «Fillette au béret» (2021): Sygnum Bank y Artemundi emitieron 4.000 tokens de copropiedad de la obra, valuada en CHF 4 millones. En 2023 se vendió con un retorno total cercano al 20% para más de 60 tenedores; el producido se distribuyó y los tokens se quemaron.",
        "Reino Unido · Warhol «14 Small Electric Chairs» (2018): Maecenas vendió en subasta tokenizada el 31,5% de la obra por 1,7 millones de dólares, con una valuación de 5,6 millones."],
        src: [S.landtoken, S.ingot, S.sygnum, S.sygnumSale, S.maecenas, S.artnews] },
      { h: "Cómo funciona un fideicomiso",
        plain: [
        "Es un contrato: le entregás la obra (o los derechos) a un administrador de confianza, que la cuida en beneficio de quienes compraron una parte, hasta que se cumpla un plazo o una condición. Si es un fideicomiso financiero, ese administrador está autorizado por el organismo de valores, y quienes compraron tienen títulos con respaldo en esos bienes.",
        "CENAME no es ese administrador."
        ], p: [
        "En un fideicomiso, el fiduciante transmite la propiedad de bienes a un fiduciario, que la administra en beneficio de los beneficiarios hasta que se cumpla un plazo o condición (Código Civil y Comercial, art. 1666).",
        "En un fideicomiso financiero, el fiduciario es una entidad financiera o una sociedad autorizada por la CNV, y los beneficiarios son los titulares de los títulos emitidos con respaldo en esos bienes (art. 1690). Con la RG 1069, esos títulos pueden tener además una representación digital: los tokens."],
        src: [S.ccyc, S.rg1069] },
      { h: "Pasos para convertir una obra en un valor comerciable",
        plain: [
        "Primero documentás la obra: la autoría (por ejemplo en la Dirección Nacional del Derecho de Autor), el certificado de origen, de dónde viene y una tasación. Después, custodia y seguro de la pieza física. Con asesoría legal se arma el vehículo. Hay que pedir autorización oficial para ofrecer esa venta al público. Recién ahí se puede colocar y, al final, vender la obra y repartir lo obtenido.",
        "CENAME te cubre el certificado de origen. El resto lo hacés con profesionales y no está incluido en la app."
        ], p: [
        "1. Documentar la obra: autoría registrada (DNDA), certificado de origen, procedencia y una tasación.",
        "2. Custodia y seguro de la obra física.",
        "3. Estructurar el vehículo con asesoría legal: por ejemplo, un fideicomiso financiero con un fiduciario autorizado por la CNV.",
        "4. Pedir a la CNV la oferta pública y la autorización de representación digital, con un documento de emisión que detalle la red, los contratos inteligentes y la entidad TRD.",
        "5. Colocar y negociar los tokens a través de PSAV registrados; al final, vender la obra y distribuir el producido entre los tenedores."],
        src: [S.rg1069, S.psavReg] },
    ],
    note: "Esto no es asesoramiento legal ni financiero. Es un resumen informativo con fuentes públicas consultadas en noviembre de 2026; las normas cambian. Antes de tokenizar una obra, consultá con profesionales y revisá la normativa vigente de la CNV.",
  },
  en: {
    kicker: "for artists", title: "What is tokenization?",
    lede: "Tokenizing an artwork means representing rights over it (ownership, a share, or a share of what it earns) as tokens on a blockchain that can be transferred and verified. In Argentina the CNV runs a sandbox for that (RG 1069/2025 and 1150/2026), with cases already approved. The CENAME certificate is a record of origin, not a security: it is the first step of that documented history.",
    ledePlain: "It's a way to sell rights over your work —all of it, a share, or a share of what it earns— with clear rules and in a way that can be verified. Argentina has an official framework for this, and cases have already been authorized. The CENAME certificate puts the origin of your work in writing: it is not a title you can sell on the market, but it is the first step of that documented history.",
    secs: [
      { h: "The CNV framework in Argentina",
        plain: [
        "In Argentina, the securities regulator set up an official framework —still in a trial period— so rights over real assets, such as a work, can be sold with clear rules and oversight. That happens through platforms listed in a public registry. Being on that registry is not a license or a guarantee from the regulator.",
        "CENAME does not sell those rights or run that process for you: it gives you the certificate of origin, which works as a first document."
        ], p: [
        "Argentina's securities regulator (CNV) approved a tokenization regime with General Resolution 1069/2025: it allows the digital representation of debt securities or participation certificates of publicly offered financial trusts, and units of closed-end mutual funds, whose underlying assets are mainly “real world assets”.",
        "Those tokens are subscribed, placed, traded and held on platforms of Virtual Asset Service Providers (PSAV) registered with the CNV, and a specialized distributed-ledger entity generates the digital representations.",
        "The regime runs as a regulatory sandbox. General Resolution 1150/2026 extended it until December 31, 2027 and broadened the securities that can be tokenized.",
        "PSAVs register in a public CNV registry (General Resolution 994/2024); registration is not a license or a CNV guarantee."],
        src: [S.rg1069, S.rg1069news, S.rg1150, S.rg994, S.psavReg] },
      { h: "What it brings the artist, legally",
        plain: [
        "You gain proof that the work is yours: CENAME's certificate of origin, and, if you want, a record with Argentina's National Copyright Office. If rights over your work are ever sold under the official rules, that paperwork helps show what is being sold and who made it.",
        "It does not guarantee a sale or a price. Any royalties CENAME can record are a suggestion for when someone resells that work's digital certificate: they are not mandatory, and they do not apply if you sell the physical piece elsewhere."
        ], p: [
        "A regulated path: if a work (or a set of works) is transferred to a publicly offered financial trust, investors buy participation certificates with clear rules, a prospectus and CNV supervision, instead of a token with no legal backing.",
        "Authorship registered with the DNDA and a certificate of origin with the work's fingerprint help document what is being tokenized and who created it."],
        src: [S.rg1069, S.dnda] },
      { h: "How much money can be raised?",
        plain: [
        "It depends on the value of your work and on the official rules, which set caps in each case. Some real examples, as a reference, not a promise: in Argentina, a farmland offering went up to USD 20 million (not art); a Picasso was valued at CHF 4 million; 31.5% of a Warhol sold for USD 1.7 million.",
        "CENAME does not raise that money for you, and those figures do not say what your work might be worth."
        ], p: [
        "It depends on the value of the work and the regime. Some verified references: under the CNV regime, issues above 7,000,000 UVA must appoint at least one backup PSAV; the Medium Impact regime allows notes of up to 15,000,000 UVA per series, and the Extended Medium Impact regime up to 100 million UVA.",
        "For non-qualified investors in Medium Impact crowdfunding, the caps are 3,000 UVA per issue and 10,000 UVA in total.",
        "For real-world scale: the first tokenized trust authorized in Argentina (Landtoken, farmland) was an offering of up to USD 20 million; a Picasso tokenized in Switzerland was valued at CHF 4 million; the tokenized sale of a Warhol raised USD 1.7 million for 31.5% of the work."],
        src: [S.rg1069, S.abog, S.rg1137, S.landtoken, S.sygnum, S.maecenas] },
      { h: "Real cases",
        plain: [
        "In Argentina, in 2025 the first sale of this kind was authorized for farmland: not art, but the first case under the local rules. An alliance announced it would keep artworks in a vault to sell shares or use them as loan collateral; we have not yet found an artwork sold that way with official approval in the country.",
        "In Switzerland, a Picasso was sold in co-ownership and, when it was resold in 2023, the holders recovered about 20%. In the United Kingdom, 31.5% of a Warhol sold for USD 1.7 million.",
        "CENAME did none of these, and they do not guarantee the same result for your work."
        ], p: [
        "Argentina · Landtoken: in 2025 the CNV authorized the first issue of tokenized participation certificates of a publicly offered financial trust (farmland; trustee Allaria Fiduciaria). Not art, but the first case under this regime.",
        "Argentina · Ingot and TokenizArt (2025): announced an alliance to keep artworks in a vault and tokenize them for fractional sales or as loan collateral. We have not found yet an artwork tokenized as a CNV-approved security.",
        "Switzerland · Picasso “Fillette au béret” (2021): Sygnum Bank and Artemundi issued 4,000 co-ownership tokens of the work, valued at CHF 4 million. In 2023 it was sold with a total return of about 20% for over 60 holders; proceeds were distributed and the tokens burned.",
        "United Kingdom · Warhol “14 Small Electric Chairs” (2018): Maecenas sold 31.5% of the work in a tokenized auction for USD 1.7 million, at a USD 5.6 million valuation."],
        src: [S.landtoken, S.ingot, S.sygnum, S.sygnumSale, S.maecenas, S.artnews] },
      { h: "How a trust works",
        plain: [
        "It is a contract: you hand the work (or the rights) to a trusted administrator, who looks after it for the people who bought a share, until a set term or condition is met. In a financial trust, that administrator is authorized by the securities regulator, and the buyers hold titles backed by those assets.",
        "CENAME is not that administrator."
        ], p: [
        "In a trust (fideicomiso), the settlor transfers ownership of assets to a trustee, who manages them for the beneficiaries until a term or condition is met (Argentine Civil and Commercial Code, art. 1666).",
        "In a financial trust, the trustee is a financial entity or a company authorized by the CNV, and the beneficiaries are the holders of the securities backed by those assets (art. 1690). Under RG 1069, those securities can also have a digital representation: the tokens."],
        src: [S.ccyc, S.rg1069] },
      { h: "Steps to turn a work into a tradable security",
        plain: [
        "First you document the work: authorship (for example with the National Copyright Office), the certificate of origin, where it comes from, and an appraisal. Then, custody and insurance for the physical piece. With legal counsel you set up the vehicle. You need official authorization to offer that sale to the public. Only then can it be placed and, in the end, the work sold and the proceeds shared.",
        "CENAME covers the certificate of origin. The rest you do with professionals, and it is not included in the app."
        ], p: [
        "1. Document the work: registered authorship (DNDA), certificate of origin, provenance and an appraisal.",
        "2. Custody and insurance for the physical work.",
        "3. Structure the vehicle with legal counsel: for example, a financial trust with a CNV-authorized trustee.",
        "4. Ask the CNV for the public offering and the digital representation authorization, with an issue document detailing the network, smart contracts and the DLT entity.",
        "5. Place and trade the tokens through registered PSAVs; in the end, sell the work and distribute the proceeds among holders."],
        src: [S.rg1069, S.psavReg] },
    ],
    note: "This is not legal or financial advice. It is an informative summary of public sources checked in November 2026; rules change. Before tokenizing a work, talk to professionals and check the CNV's current rules.",
  },
};
