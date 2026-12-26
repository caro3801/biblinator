/** UUID v7 : 48 bits de date en millisecondes, le reste au hasard. */
export function uuidV7(): string {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  new DataView(octets.buffer).setBigUint64(0, (BigInt(Date.now()) << 16n) | 0x7000n);
  crypto.getRandomValues(octets.subarray(7, 8));
  octets[8] = (octets[8]! & 0x3f) | 0x80;
  const hexa = Array.from(octets, (octet) => octet.toString(16).padStart(2, '0')).join('');
  return hexa.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}
