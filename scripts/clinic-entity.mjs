import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

const base = 'https://physioprotijuana.com';
const clinicID = base + '/#clinic';
const maps = 'https://www.google.com/maps/search/?api=1&query=PhysioPro+Rehab+%26+Performance&query_place_id=ChIJGVcHMnRJ2YARQO8Mq7sJ0Zs';
const doctoralia = 'https://www.doctoralia.com.mx/perfil/leonardo-andres-machado-dominguez';
// Exact profiles independently corroborated by official website links; never infer
// a handle-to-channel mapping. Doctoralia identifies the person, not the clinic.
const clinicProfiles = [
  'https://www.instagram.com/physio_pro_recovery',
  'https://www.facebook.com/profile.php?id=61580489080207',
  'https://www.youtube.com/@PhysioProClinic',
  'https://www.tiktok.com/@physiopro0',
  'https://www.threads.com/@physio_pro_recovery',
  maps,
];
const telephone = '+52-663-487-5859';

function catalog(es) {
  const items = [
    ['first-visit', 'Primera visita: valoración y tratamiento', 'First visit: assessment and treatment', '/es/primera-sesion', '/first-session'],
    ['sports-rehab', 'Rehabilitación deportiva', 'Sports rehabilitation', '/es/lesiones-deportivas', '/sports-injuries'],
    ['return-to-sport', 'Rehabilitación para regreso al deporte', 'Return-to-sport rehabilitation', '/es/regreso-al-deporte', '/return-to-sport'],
    ['knee-rehab', 'Rehabilitación de rodilla y ligamento cruzado anterior', 'Knee and ACL rehabilitation', '/es/fisioterapia-rodilla-lca-tijuana', '/en/acl-knee-rehab-tijuana'],
    ['lower-back-rehab', 'Rehabilitación de espalda baja y ciática', 'Low back and sciatica rehabilitation', '/es/tratamiento-ciatica-espalda-baja-tijuana', '/en/sciatica-low-back-pain-tijuana'],
  ];
  return {
    '@type': 'OfferCatalog', '@id': base + '/#services',
    name: es ? 'Servicios de fisioterapia y rehabilitación' : 'Physical therapy and rehabilitation services',
    itemListElement: items.map(([id, mx, en, esRoute, enRoute], i) => ({
      '@type':'Offer',
      ...(i===0 ? {'price':750,'priceCurrency':'MXN'} : {}),
      itemOffered:{
        '@type':'Service','@id':base+'/#'+id,name:es?mx:en,url:base+(es?esRoute:enRoute),
        provider:{'@id':clinicID},
        ...(i===0 ? {description:es?'La valoración y el tratamiento se realizan en la misma primera cita.':'Assessment and treatment are provided at the same first appointment.'} : {}),
      },
    })),
  };
}

export function buildClinicSchema(existing = {}, es = true) {
  // A WhatsApp prefill is an inquiry, not a reservation. Service area is
  // where in-person care is delivered, not where patients travel from.
  const { geo, priceRange, potentialAction, aggregateRating, review, paymentAccepted,
    currenciesAccepted, ...baseFields } = existing;
  return {
    ...baseFields, '@type':'MedicalClinic','@id':clinicID,
    name:'PhysioPro Rehab & Performance',url:base,telephone,
    address:{'@type':'PostalAddress',streetAddress:'José María Velasco 2632, Zona Urbana Río Tijuana',addressLocality:'Tijuana',addressRegion:'Baja California',postalCode:'22010',addressCountry:'MX'},
    openingHoursSpecification:[
      {'@type':'OpeningHoursSpecification',dayOfWeek:['Monday','Tuesday','Wednesday','Thursday','Friday'],opens:'07:00',closes:'19:00'},
      {'@type':'OpeningHoursSpecification',dayOfWeek:'Saturday',opens:'07:00',closes:'15:00'},
    ],
    amenityFeature:[
      {'@type':'LocationFeatureSpecification',name:es?'Estacionamiento gratuito en la clínica':'Free parking at the clinic',value:true},
      {'@type':'LocationFeatureSpecification',name:es?'Estacionamiento en la calle':'Street parking nearby',value:true},
      {'@type':'LocationFeatureSpecification',name:es?'Acceso para silla de ruedas':'Wheelchair access',value:false},
    ],
    medicalSpecialty:'https://schema.org/Physiotherapy',
    currenciesAccepted:'MXN',paymentAccepted:es?'Efectivo en MXN, transferencia SPEI, tarjeta':'Cash in MXN, SPEI transfer, card',
    contactPoint:{'@type':'ContactPoint',telephone,contactType:'customer service',availableLanguage:['Spanish','English']},
    hasMap:maps,
    geo:{'@type':'GeoCoordinates',latitude:32.5212385,longitude:-117.0134551},
    sameAs:[...clinicProfiles],
    areaServed:{'@type':'City',name:'Tijuana'},
    founder:{'@type':'Person','@id':base+'/#leonardo',name:'Leonardo Machado',honorificSuffix:'LFT',
      url:base+(es?'/es/acerca-de-leonardo':'/about-leonardo'),sameAs:[doctoralia]},
    hasOfferCatalog:catalog(es),
  };
}

const protectedDir = /^(?:es\/(?:fuerza-y-acondicionamiento|entrenamiento-personalizado)(?:\/|$)|strength-conditioning(?:\/|$)|static\/night(?:\/|$))/;

export async function enrichClinicGraphs(dist) {
  let amended = 0;
  async function visit(dir, relative = '') {
    for (const item of await readdir(dir,{withFileTypes:true})) {
      const r = relative ? relative+'/'+item.name : item.name;
      if (protectedDir.test(r) || r === 'static') continue;
      const target = path.join(dir,item.name);
      if (item.isDirectory()) { await visit(target,r); continue; }
      if (!item.isFile() || !r.endsWith('.html')) continue;
      const source=await readFile(target,'utf8');
      const es=/(?:^es\/)|<html\b[^>]*\blang=["']es\b/i.test(r+' '+source.slice(0,250));
      function revise(node) {
        if (Array.isArray(node)) return node.map(revise);
        if (!node || typeof node !== 'object') return node;
        if (node['@type']==='MedicalClinic'&&node['@id']===clinicID) {
          amended++;
          return buildClinicSchema(node,es);
        }
        return node['@graph'] ? {...node,'@graph':revise(node['@graph'])} : node;
      }
      const output=source.replace(/(<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,(all,open,data,close)=>{
        if (!data.includes(clinicID) || !data.includes('MedicalClinic')) return all;
        const previous=amended;
        const schema=revise(JSON.parse(data));
        return amended===previous ? all : open+JSON.stringify(schema).replace(/</g,'\\u003c')+close;
      });
      if (source!==output) await writeFile(target,output);
    }
  }
  await visit(dist);
  if (amended<14) throw new Error('Expected clinic entity nodes missing: '+amended);
  return amended;
}
