// countries for the holidays calendar (ISO 3166 codes the holidays api supports)
// names come from the browser (Intl.DisplayNames), so no long list of names in the code
const CODES = [
    'UA', 'PL', 'DE', 'GB', 'US', 'FR', 'IT', 'ES', 'PT', 'NL', 'BE', 'AT', 'CH', 'CZ',
    'SK', 'HU', 'RO', 'MD', 'LT', 'LV', 'EE', 'FI', 'SE', 'NO', 'DK', 'IE', 'CA', 'JP',
];


const names = new Intl.DisplayNames(['en'], { type: 'region' });   // 'UA' -> 'Ukraine'


export const COUNTRIES = CODES
    .map(code => ({ code, name: names.of(code) }))
    .sort((a, b) => a.name.localeCompare(b.name));


// guess from the browser language: "uk-UA" -> "UA", "en-US" -> "US"; default UA
export function guessCountry() {
    const region = navigator.language?.split('-')[1]?.toUpperCase();
    return CODES.includes(region) ? region : 'UA';
}


// the user's timezone from the browser, e.g. "Europe/Kyiv"
export function browserTimezone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}