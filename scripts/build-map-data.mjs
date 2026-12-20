// Builds the shapes of every country and region in the world into data/geo/.
// The site picks the visited ones at runtime from the places in CONTENT_DIR, so this
// only needs to run again when borders or the rules below change: `npm run map:data`.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
const CACHE = process.env.MAP_DATA_CACHE ?? join(tmpdir(), 'natural-earth');
const OUT = 'data/geo';

// Countries whose first-level units are too small to highlight; use their parent region.
const GROUPED = new Set(['FRA', 'ITA', 'ESP', 'GBR', 'SVN', 'LVA', 'MLT', 'MKD', 'PHL']);

// Crimea is drawn as part of Ukraine, matching the UN-recognised border.
const UKRAINIAN_VIEW = new Set(['UKR', 'RUS']);
const REGION_COUNTRY = { 'UA-43': 'UKR', 'UA-40': 'UKR' };

// Corrections to names in the dataset, by ISO code or by the name itself.
const NAMES = {
    'UA-30': 'Kyiv', 'UA-32': 'Kyiv Oblast', 'UA-51': 'Odesa',
    'CZ-PL': 'Plzeň', 'DK-84': 'Capital Region of Denmark',
    Lombardia: 'Lombardy', Toscana: 'Tuscany', Piemonte: 'Piedmont', Sardegna: 'Sardinia',
    Cataluña: 'Catalonia', 'Kosovo and Metohija': 'Kosovo', 'Czech Republic': 'Czechia', Vatican: 'Vatican City',
};

async function load(name) {
    const file = join(CACHE, `${name}.geojson`);
    if (!existsSync(file)) {
        console.log(`Downloading ${name}…`);
        const res = await fetch(`${SOURCE}/${name}.geojson`);
        if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
        mkdirSync(CACHE, { recursive: true });
        writeFileSync(`${file}.part`, Buffer.from(await res.arrayBuffer()));
        renameSync(`${file}.part`, file);
    }
    return JSON.parse(readFileSync(file, 'utf8')).features;
}

const [standard, ukrainian, states] = await Promise.all([
    load('ne_10m_admin_0_countries'),
    load('ne_10m_admin_0_countries_ukr'),
    load('ne_10m_admin_1_states_provinces'),
]);

const cleanName = (name) => NAMES[name] ?? name?.replace(/ Voivodeship$/, '');

const countries = [
    ...standard.filter((f) => !UKRAINIAN_VIEW.has(f.properties.ADM0_A3)),
    ...ukrainian.filter((f) => UKRAINIAN_VIEW.has(f.properties.ADM0_A3)),
].map(({ geometry, properties: p }) => ({
    type: 'Feature',
    geometry,
    properties: { code: p.ADM0_A3, name: cleanName(p.NAME_LONG) },
}));

const regions = states.flatMap(({ geometry, properties: p }) => {
    const country = REGION_COUNTRY[p.iso_3166_2] ?? p.adm0_a3;
    const parent = GROUPED.has(country) && p.region;
    const name = (!parent && NAMES[p.iso_3166_2]) || cleanName(parent || p.name_en || p.name);
    if (!name) return [];
    const code = parent ? `${country}-${parent}` : p.adm1_code;
    return [{ type: 'Feature', geometry, properties: { code, name, country } }];
});

const input = (name, features) => {
    const file = join(CACHE, `${name}.json`);
    writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', features }));
    return file;
};
execFileSync('npx', ['--yes', 'mapshaper@0.6.113',
    '-i', input('countries', countries), input('regions', regions), 'combine-files', 'snap',
    '-dissolve', 'code', 'copy-fields=name,country', 'target=regions',
    '-simplify', '25%', 'keep-shapes', 'target=*',
    // Simplifying can leave self-intersections, which show up as slivers in the fill.
    '-clean', 'target=*',
    '-o', CACHE, 'format=geojson', 'precision=0.001', 'extension=out.json', 'force', 'target=*',
], { stdio: 'inherit' });

const output = (name) => JSON.parse(readFileSync(join(CACHE, `${name}.out.json`), 'utf8')).features
    .filter((f) => f.geometry);
const save = (file, features) =>
    writeFileSync(join(OUT, file), JSON.stringify({ type: 'FeatureCollection', features }));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'regions'), { recursive: true });
const countryShapes = output('countries');
save('countries.json', countryShapes);
// One file per country, so the server only reads the ones it needs.
const byCountry = Map.groupBy(output('regions'), (f) => f.properties.country);
for (const [country, features] of byCountry) save(join('regions', `${country}.json`), features);
console.log(`Wrote ${countryShapes.length} countries and regions for ${byCountry.size} of them to ${OUT}`);
