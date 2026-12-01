// chambers.mjs — the revolver's pure rules: which chambers are loaded, and in what order they fire.
export const SEAT_MIN = 4;

// a chamber stays loaded until it has fired SEAT_MIN shots; after that, more than half misfires unloads it.
export function loaded(rec) {
  if (!rec || !(rec.shots >= SEAT_MIN)) return true;
  return rec.misfires * 2 <= rec.shots;
}

// the order chambers are tried for task i: rotation from chamber i mod C, skipping unloaded ones when seats are on.
export function order(i, chambers, records, seats) {
  const list = Array.isArray(chambers) ? chambers : [];
  const recs = records && typeof records === 'object' ? records : {};
  const n = list.length;
  const start = Number.isInteger(i) && n ? ((i % n) + n) % n : 0;   // any whole number wraps onto a chamber; anything else starts at the first
  const out = [];
  for (let j = 0; j < list.length; j++) {
    const c = list[(start + j) % n];
    if (!seats || loaded(recs[c])) out.push(c);
  }
  return out;
}
