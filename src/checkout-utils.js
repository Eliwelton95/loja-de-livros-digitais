// Máscaras e validação do checkout próprio (Asaas). Lógica pura, testável.
export const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
export function maskCpfCnpj(v) {
  const d = onlyDigits(v).slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  return d.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}
export function maskPhone(v) {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0,2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
  return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
}
export const maskCard = (v) => onlyDigits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
export const maskExpiry = (v) => { const d = onlyDigits(v).slice(0,4); return d.length > 2 ? `${d.slice(0,2)}/${d.slice(2)}` : d; };
export const maskCep = (v) => { const d = onlyDigits(v).slice(0,8); return d.length > 5 ? `${d.slice(0,5)}-${d.slice(5)}` : d; };
function dv(digits, weights) {
  const sum = weights.reduce((a, w, i) => a + Number(digits[i]) * w, 0);
  const r = sum % 11; return r < 2 ? 0 : 11 - r;
}
export function validCpf(v) {
  const d = onlyDigits(v);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  return dv(d, [10,9,8,7,6,5,4,3,2]) === Number(d[9]) && dv(d, [11,10,9,8,7,6,5,4,3,2]) === Number(d[10]);
}
export function validCnpj(v) {
  const d = onlyDigits(v);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  return dv(d, [5,4,3,2,9,8,7,6,5,4,3,2]) === Number(d[12]) && dv(d, [6,5,4,3,2,9,8,7,6,5,4,3,2]) === Number(d[13]);
}
export const validCpfCnpj = (v) => validCpf(v) || validCnpj(v);
